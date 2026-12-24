// Usage: node read.ts <url or media file> [--from 1:20 --to 2:00] [--lang th] [--model small] [--out folder]
// Reads one link without any login. Text goes to text files, pictures to image files that the agent opens.
import { execFile } from 'node:child_process';
import {
  existsSync,
  globSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { parseArgs, promisify } from 'node:util';

export type Line = { at: number; text: string };
type Said = Line & { end: number; ratio: number };
type Size = { width?: number; height?: number };
type Picture = Size & { side_data_list?: { rotation?: number }[] };
type Track = { ext?: string };
type Thumbnail = { url: string };
type Media = {
  title?: string;
  uploader?: string;
  channel?: string;
  upload_date?: string;
  description?: string;
  duration?: number;
  language?: string;
  extractor_key?: string;
  comment_count?: number;
  formats?: unknown[];
  thumbnails?: Thumbnail[];
  thumbnail?: string;
  subtitles?: Record<string, Track[]>;
  automatic_captions?: Record<string, Track[]>;
  url?: string;
  entries?: (Media | null)[];
  playlist_count?: number;
};
type Part = { state: 'TEXT' | 'LOOK' | 'NOT READ'; what: string; note: string };

const USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const FRAME_LIMIT_S = 600;
const SPEECH_LIMIT_S = 1800;
const MAX_FRAMES = 40;
const MAX_ITEMS = 20;
const MAX_BYTES = 50_000_000;
const THIN_PAGE_WORDS = 120;
// Measured on Whisper small: real Thai speech reached 4.6, loops started at 8.3.
const LOOP_RATIO = 6;

const WALL =
  /prove your humanity|blocked by network security|just a moment\.\.\.|verify(ing)? (that )?you are (a )?human|performing security verification|attention required! \| cloudflare|unusual traffic from your/i;

const flags = (text: string) => text.split(' ');

async function exec(command: string, args: string[], minutes = 2, input = ''): Promise<string> {
  const running = promisify(execFile)(command, args, {
    timeout: minutes * 60_000,
    maxBuffer: 512 * 1024 * 1024,
  });

  running.child.stdin?.end(input);

  return (await running).stdout;
}

export const words = (text: string) => text.split(/\s+/).filter(Boolean).length;
export const isWall = (text: string) => words(text) < 200 && WALL.test(text);

export function seconds(time: string): number {
  if (!/^\d+(:\d{1,2}){0,2}(\.\d+)?$/.test(time)) {
    throw new Error(`"${time}" is not a time. Use 90, 1:30 or 1:02:03`);
  }

  return time.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
}

const pad = (n: number) => String(n).padStart(2, '0');

export function clock(at: number): string {
  const whole = Math.floor(at);
  const hours = Math.floor(whole / 3600);

  return `${hours > 0 ? `${hours}:` : ''}${pad(Math.floor(whole / 60) % 60)}:${pad(whole % 60)}`;
}

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ' };
const decode = (text: string) =>
  text.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, decimal, name) => {
    if (name) {
      return entities[String(name).toLowerCase()] ?? all;
    }

    const code = hex ? Number.parseInt(hex, 16) : Number(decimal);

    return code <= 0x10_ff_ff ? String.fromCodePoint(code) : all;
  });

// Automatic captions scroll: each cue repeats the line before it.
export function parseVtt(vtt: string): Line[] {
  const lines: Line[] = [];

  for (const block of vtt.replaceAll('\r', '').split(/\n{2,}/)) {
    const rows = block.split('\n');
    const cue = rows.findIndex((row) => row.includes(' --> '));

    if (cue === -1) {
      continue;
    }

    const at = seconds((rows[cue] ?? '').split(' --> ')[0]?.trim() ?? '');

    for (const row of rows.slice(cue + 1)) {
      const text = decode(row.replace(/<[^>]+>/g, '')).trim();

      if (text && text !== lines.at(-1)?.text) {
        lines.push({ at, text });
      }
    }
  }

  return lines;
}

const findCode = (codes: string[], language?: string) =>
  codes.find((code) => code === language) ??
  codes.find((code) => code.split('-')[0] === language?.split('-')[0]);

// A person's captions beat automatic ones, and the spoken language beats a machine translation.
export function pickCaption(media: Media, wanted?: string): { code: string; auto: boolean } | null {
  const manual = Object.keys(media.subtitles ?? {}).filter((code) => code !== 'live_chat');
  const auto = Object.keys(media.automatic_captions ?? {});
  const original = auto.find((code) => code.endsWith('-orig'));
  const language = wanted ?? media.language ?? original?.replace('-orig', '');
  const byPerson = findCode(manual, language);
  const byMachine = (wanted ? undefined : original) ?? findCode(auto, language);

  if (byPerson) {
    return { code: byPerson, auto: false };
  }

  if (byMachine) {
    return { code: byMachine, auto: true };
  }

  const other = wanted ? undefined : (findCode(manual, 'en') ?? manual[0]);

  return other ? { code: other, auto: false } : null;
}

export function visibleText(html: string): string {
  const meta = [...html.matchAll(/<meta\b[^>]*>/gi)]
    .map(([tag]) => tag)
    .find((tag) => /(?:property|name)=["'](?:og:)?description["']/i.test(tag));
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '';
  const body = html
    .replace(/<(head|script|style|svg|noscript|template)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/?(?:p|div|li|h\d|br|tr|article|section|time)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  return [title, /content=(["'])([\s\S]*?)\1/i.exec(meta ?? '')?.[2] ?? '', body]
    .map((part) =>
      decode(part)
        .split('\n')
        .map((row) => row.replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .filter((row, index, rows) => row !== rows[index - 1])
        .join('\n'),
    )
    .filter(Boolean)
    .join('\n\n');
}

export function framePlan(duration: number): { step: number; count: number } {
  const step = Math.max(duration < 15 ? 1.5 : 3, duration / MAX_FRAMES);

  return { step, count: Math.max(1, Math.ceil(duration / step)) };
}

export function stripBand(range: string): { top: number; height: number } {
  const [, top, bottom] = (/^(\d{1,3})-(\d{1,3})$/.exec(range) ?? []).map(Number);

  if (top === undefined || bottom === undefined || top >= bottom || bottom > 100) {
    throw new Error(`"${range}" is not a strip. Use percent from the top, like 76-84`);
  }

  return { top: top / 100, height: (bottom - top) / 100 };
}

// ffprobe gives the stored size, but ffmpeg turns the picture before it crops.
export function upright({ width, height, side_data_list: sides = [] }: Picture): Size {
  const turned = sides.some(({ rotation = 0 }) => Math.abs(rotation) % 180 === 90);

  return turned ? { width: height, height: width } : { width, height };
}

export function stripRows(picture: Size, band: number): number {
  const strip = 640 * ((picture.height ?? 0) / (picture.width ?? 1)) * band + 3;

  // An agent sees a picture scaled down to about 2000 px, so a taller sheet loses small text.
  return Math.min(20, Math.max(1, Math.floor(2000 / strip)));
}

export function splitLoops(said: Said[]): { lines: Said[]; loops: { at: number; end: number }[] } {
  const lines: Said[] = [];
  const loops: { at: number; end: number }[] = [];
  let looping = false;

  for (const line of said) {
    const last = loops.at(-1);

    if (line.ratio <= LOOP_RATIO) {
      lines.push(line);
    } else if (looping && last) {
      last.end = line.end;
    } else {
      loops.push({ at: line.at, end: line.end });
    }

    looping = line.ratio > LOOP_RATIO;
  }

  return { lines, loops };
}

function findBrowser(): string | undefined {
  const names = ['google-chrome-stable', 'google-chrome', 'chromium', 'chromium-browser', 'chrome'];
  const onPath = (process.env.PATH ?? '')
    .split(path.delimiter)
    .flatMap((folder) => names.map((name) => path.join(folder, name)));
  const playwright = ['.cache/ms-playwright', 'Library/Caches/ms-playwright'].flatMap((folder) =>
    globSync(`${folder}/chromium-*/chrome-*/{chrome,*.app/Contents/MacOS/*}`, { cwd: homedir() })
      .toSorted((a, b) => b.localeCompare(a, 'en', { numeric: true }))
      .map((file) => path.join(homedir(), file)),
  );

  return [
    process.env.CHROME_PATH ?? '',
    ...onPath,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ...playwright,
  ].find((file) => file !== '' && existsSync(file));
}

function reason(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const stderr = error instanceof Error && 'stderr' in error ? String(error.stderr).trim() : '';
  const lines = (stderr || message).trim().split('\n');

  return (lines.findLast((line) => line.startsWith('ERROR')) ?? lines.at(-1) ?? '').slice(0, 220);
}

// Sites change often, so this takes the newest yt-dlp instead of a pinned one.
const ytdlp = (args: string[], url: string, minutes?: number) =>
  exec(
    'uvx',
    [
      ...flags('-q --from yt-dlp[default,curl-cffi]@latest yt-dlp'),
      ...flags('--ignore-config --no-warnings --no-playlist --js-runtimes node'),
      ...args,
      '--',
      url,
    ],
    minutes,
  );

type Options = {
  out: string;
  from: number;
  to?: number;
  lang?: string;
  model: string;
  strip?: ReturnType<typeof stripBand>;
};

class Reader {
  parts: Part[] = [];
  readonly source: string;
  readonly options: Options;

  constructor(source: string, options: Options) {
    this.source = source;
    this.options = options;
  }

  add(state: Part['state'], what: string, note: string) {
    this.parts.push({ state, what, note });
  }

  file(name: string) {
    return path.join(this.options.out, name);
  }

  save(name: string, text: string) {
    writeFileSync(this.file(name), `${text.trim()}\n`);

    return this.file(name);
  }

  async sheets(name: string, input: string[], tile: string, note: string) {
    await exec('ffmpeg', [
      '-v',
      'error',
      '-y',
      ...input,
      '-vf',
      tile,
      '-fps_mode',
      'vfr',
      '-q:v',
      '3',
      this.file(`${name}-sheet-%02d.jpg`),
    ]);

    const files = globSync(`${name}-sheet-*.jpg`, { cwd: this.options.out }).toSorted();

    if (files.length === 0) {
      throw new Error('ffmpeg made no picture');
    }

    this.add('LOOK', name, `${note}\n${files.map((file) => `    ${this.file(file)}`).join('\n')}`);
  }

  async speech(name: string, file: string, offset: number) {
    const { model, lang } = this.options;
    const script = path.join(import.meta.dirname, 'transcribe.py');
    const args = ['run', '-q', '--script', script, file, model, ...(lang ? [lang] : [])];

    try {
      const heard: { language: string; sure: number; lines: Said[] } = JSON.parse(
        await exec('uv', args, 20),
      );
      const { lines, loops } = splitLoops(heard.lines);

      for (const { at, end } of loops) {
        this.add(
          'NOT READ',
          `${name} speech ${clock(at + offset)}-${clock(end + offset)}`,
          'Whisper could not follow it and repeated itself. If the picture has subtitles, use --strip',
        );
      }

      // Over music alone, Whisper often invents a word or two.
      if (lines.reduce((sum, line) => sum + words(line.text), 0) < 3) {
        if (loops.length === 0) {
          this.add(
            'NOT READ',
            `${name} speech`,
            'no speech heard, so the pictures carry the content',
          );
        }

        return;
      }

      const text = lines.map(({ at, text: said }) => `[${clock(at + offset)}] ${said}`);

      this.add(
        'TEXT',
        `${name} speech`,
        `Whisper ${model}, heard as ${heard.language} (${Math.round(heard.sure * 100)}%), ${heard.sure < 0.5 ? 'can be made up over music' : 'names can be wrong'}\n    ${this.save(`${name}-speech.txt`, text.join('\n'))}`,
      );
    } catch (error) {
      this.add('NOT READ', `${name} speech`, reason(error));
    }
  }

  async captions(name: string, media: Media, select: string[]): Promise<boolean> {
    const caption = pickCaption(media, this.options.lang);

    if (!caption) {
      return false;
    }

    try {
      await ytdlp(
        [
          ...select,
          '--skip-download',
          caption.auto ? '--write-auto-subs' : '--write-subs',
          '--sub-langs',
          caption.code,
          '--sub-format',
          'vtt/best',
          '--convert-subs',
          'vtt',
          '-o',
          this.file(`${name}-captions`),
        ],
        this.source,
      );

      const [file] = globSync(`${name}-captions*.vtt`, { cwd: this.options.out });

      if (!file) {
        return false;
      }

      const lines = parseVtt(readFileSync(this.file(file), 'utf8'));

      rmSync(this.file(file));

      if (lines.length === 0) {
        return false;
      }

      const saved = this.save(
        `${name}-captions.txt`,
        lines.map(({ at, text }) => `[${clock(at)}] ${text}`).join('\n'),
      );

      this.add(
        'TEXT',
        `${name} captions`,
        `${caption.code}, ${caption.auto ? 'automatic, names can be wrong' : 'from the author'}\n    ${saved}`,
      );

      return true;
    } catch {
      return false;
    }
  }

  async video(name: string, media: Media | null, index?: number) {
    const { from, to, strip } = this.options;
    const select = index ? ['--playlist-items', String(index)] : [];
    const section = to !== undefined;
    const hasCaptions = media !== null && !strip && (await this.captions(name, media, select));
    const known = section ? to - from : media?.duration;
    let file = this.source;

    if (known !== undefined && known > FRAME_LIMIT_S && (hasCaptions || known > SPEECH_LIMIT_S)) {
      const hint = `${clock(known)} long. Run again with --from and --to`;

      this.add('NOT READ', `${name} pictures`, hint);

      if (!hasCaptions) {
        this.add('NOT READ', `${name} speech`, `no captions, and ${hint}`);
      }

      return;
    }

    if (media) {
      try {
        // Without the forced cut the clip starts at an earlier keyframe and every time is wrong.
        const clip = section
          ? ['--download-sections', `*${from}-${to}`, '--force-keyframes-at-cuts']
          : [];

        await ytdlp(
          [
            ...select,
            ...clip,
            '-q',
            '-S',
            'res:720,vcodec:h264',
            '-o',
            this.file(`${name}.%(ext)s`),
          ],
          this.source,
          15,
        );
      } catch (error) {
        this.add('NOT READ', `${name} pictures and sound`, reason(error));

        return;
      }

      const [saved] = globSync(`${name}.*`, { cwd: this.options.out });

      if (!saved) {
        this.add('NOT READ', `${name} pictures and sound`, 'the download left no file');

        return;
      }

      file = this.file(saved);
    } else if (section) {
      file = this.file(`${name}.mkv`);
      await exec('ffmpeg', [
        '-v',
        'error',
        '-y',
        '-ss',
        String(from),
        '-to',
        String(to),
        '-i',
        this.source,
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        file,
      ]);
    }

    const probe: {
      format: { duration?: string };
      streams: (Picture & { codec_type: string })[];
    } = JSON.parse(
      await exec('ffprobe', [
        ...flags('-v error -of json'),
        '-show_entries',
        'format=duration:stream=codec_type,width,height:stream_side_data=rotation',
        file,
      ]),
    );
    const duration = Number(probe.format.duration ?? 0);
    const video = probe.streams.find(({ codec_type: type }) => type === 'video');
    const picture = video && upright(video);

    if (!picture) {
      this.add('NOT READ', `${name} pictures`, 'sound only');
    } else if (duration > FRAME_LIMIT_S) {
      this.add(
        'NOT READ',
        `${name} pictures`,
        `${clock(duration)} long. Run again with --from and --to`,
      );
    } else if (strip) {
      const rows = stripRows(picture, strip.height);

      try {
        await this.sheets(
          `${name}-strip`,
          ['-i', file],
          `fps=1:start_time=0,crop=iw:ih*${strip.height}:0:ih*${strip.top},scale=640:-2,tile=3x${rows}:padding=3`,
          `one strip each second, 3 in a row and ${rows * 3} seconds on a sheet, the first at ${clock(from)}`,
        );
      } catch (error) {
        this.add('NOT READ', `${name} strip`, reason(error));
      }
    } else {
      const { step, count } = framePlan(duration);
      const tall = (picture.height ?? 0) > (picture.width ?? 0);
      const tile = tall ? 'scale=400:-2,tile=5x2' : 'scale=640:-2,tile=3x3';

      try {
        await this.sheets(
          name,
          ['-i', file],
          `fps=1/${step.toFixed(3)}:start_time=0,${tile}`,
          `about ${count} frames, one each ${step.toFixed(1)}s, the first at ${clock(from + step / 2)}, left to right`,
        );
      } catch (error) {
        this.add('NOT READ', `${name} pictures`, reason(error));
      }
    }

    if (hasCaptions || strip) {
      return;
    }

    if (!probe.streams.some(({ codec_type: type }) => type === 'audio')) {
      this.add('NOT READ', `${name} speech`, 'the file has no sound');
    } else if (duration > SPEECH_LIMIT_S) {
      this.add('NOT READ', `${name} speech`, `${clock(duration)} long. Use --from and --to`);
    } else {
      await this.speech(name, file, from);
    }
  }

  async images(urls: string[], total: number) {
    let saved = 0;

    for (const url of urls) {
      try {
        const response = await fetch(url, {
          headers: { 'user-agent': USER_AGENT },
          signal: AbortSignal.timeout(30_000),
        });

        if (response.ok) {
          saved += 1;
          writeFileSync(
            this.file(`image-${String(saved).padStart(2, '0')}.jpg`),
            Buffer.from(await response.arrayBuffer()),
          );
        }
      } catch {
        // The count below reports it.
      }
    }

    if (saved < total) {
      this.add('NOT READ', 'images', `${total - saved} of ${total} did not load`);
    }

    if (saved === 0) {
      return;
    }

    const box = 'scale=640:800:force_original_aspect_ratio=decrease,pad=640:800:-1:-1';

    await this.sheets(
      'images',
      ['-i', this.file('image-%02d.jpg')],
      `${box},tile=${saved < 4 ? `${saved}x1` : '3x2'}`,
      `${saved} images, left to right. Full size: ${this.file('image-NN.jpg')}`,
    );
  }

  async browse(): Promise<string | null> {
    const browser = findBrowser();

    if (!browser) {
      this.add('NOT READ', 'page in a browser', 'no Chrome or Chromium found. Set CHROME_PATH');

      return null;
    }

    const profile = mkdtempSync(path.join(tmpdir(), 'read-link-profile-'));

    try {
      return await exec(
        browser,
        [
          '--headless=new',
          `--user-data-dir=${profile}`,
          '--no-first-run',
          '--lang=en-US',
          `--user-agent=${USER_AGENT}`,
          '--virtual-time-budget=12000',
          '--window-size=1200,1800',
          `--screenshot=${this.file('page.png')}`,
          '--dump-dom',
          this.source,
        ],
        1,
      );
    } catch (error) {
      this.add('NOT READ', 'page in a browser', reason(error));

      return null;
    } finally {
      rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    }
  }

  async page() {
    let html = '';
    let refused = '';

    try {
      const response = await fetch(this.source, {
        headers: { 'user-agent': USER_AGENT },
        signal: AbortSignal.timeout(30_000),
      });
      const type = response.headers.get('content-type') ?? '';

      if (response.status === 404 || response.status === 410) {
        this.add('NOT READ', 'page', `the site answered ${response.status}, the page is gone`);

        return;
      }

      if (response.ok && type && !type.includes('html')) {
        if (Number(response.headers.get('content-length') ?? 0) > MAX_BYTES) {
          this.add('NOT READ', 'file', `${type}, larger than 50 MB`);

          return;
        }

        const extension = /^[\w/]+\/([\w]+)/.exec(type)?.[1] ?? 'bin';
        const file = this.file(`file.${extension === 'plain' ? 'txt' : extension}`);

        writeFileSync(file, Buffer.from(await response.arrayBuffer()));
        this.add('LOOK', 'file', `${type}\n    ${file}`);

        return;
      }

      html = await response.text();
      refused = response.ok ? '' : `the site answered ${response.status}`;
    } catch (error) {
      refused = reason(error);
    }

    if (html && !refused && !isWall(visibleText(html))) {
      const article = await exec(
        'uvx',
        flags('-q trafilatura@2.4.0 --output-format markdown --links'),
        1,
        html,
      ).catch(() => '');

      if (words(article) >= THIN_PAGE_WORDS) {
        const images = html.match(/<img\b/gi)?.length ?? 0;

        this.add(
          'TEXT',
          'article',
          `${words(article)} words\n    ${this.save('article.md', article)}`,
        );

        if (images > 0) {
          this.add('NOT READ', 'images in the article', `${images} on the page`);
        }

        return;
      }
    }

    const shown = visibleText((await this.browse()) ?? '');

    if (isWall(shown)) {
      this.add('NOT READ', 'page', 'the site asks for proof of a human. Do not try to get past it');

      return;
    }

    if (words(shown) === 0) {
      this.add('NOT READ', 'page', refused || 'the page shows no text');

      return;
    }

    this.add(
      'TEXT',
      'page',
      `${words(shown)} words with menus and buttons. Without a login a site can show only a part\n    ${this.save('page.txt', shown)}`,
    );
    this.add('LOOK', 'page', `first screen\n    ${this.file('page.png')}`);
  }

  async link() {
    let media: Media | null = null;
    let problem = '';

    try {
      media = JSON.parse(
        await ytdlp(
          [
            '--flat-playlist',
            '--playlist-items',
            `1:${MAX_ITEMS}`,
            ...flags('--ignore-no-formats-error --skip-download -J'),
          ],
          this.source,
        ),
      );
    } catch (error) {
      problem = reason(error);
    }

    const items = (media?.entries ?? [media]).filter((item) => item !== null);
    const videos = items.filter((item) => (item.formats?.length ?? 0) > 0);
    // yt-dlp sorts from worst to best. An earlier one can be a square crop.
    const images = items
      .filter((item) => !item.formats?.length && !item.url)
      .map((item) => item.thumbnails?.at(-1)?.url ?? item.thumbnail)
      .filter((url) => url !== undefined);
    const listed = items.filter((item) => !item.formats?.length && item.url);

    if (!media || (videos.length === 0 && images.length === 0 && listed.length === 0)) {
      await this.page();

      if (this.parts.every(({ state }) => state === 'NOT READ') && problem) {
        this.add('NOT READ', 'media', problem);
      }

      return;
    }

    const head = [
      ['Title', media.title],
      ['By', media.uploader ?? media.channel],
      ['Date', media.upload_date],
      ['Length', media.duration && clock(media.duration)],
      ['Link', this.source],
    ].flatMap(([label, value]) => (value ? [`${label}: ${value}`] : []));
    const text = [head.join('\n'), media.description ?? ''].join('\n\n');

    if (media.extractor_key === 'Generic') {
      await this.page();
    } else {
      this.add(
        'TEXT',
        'post',
        `${words(media.description ?? '')} words by the author\n    ${this.save('post.txt', text)}`,
      );
    }

    if (listed.length > 0) {
      const list = listed.map(({ title, url }) => `${title ?? ''} ${url}`).join('\n');

      this.add(
        'TEXT',
        'list',
        `${listed.length} titles and links, nothing in them was opened\n    ${this.save('list.txt', list)}`,
      );
    }

    if ((media.playlist_count ?? 0) > MAX_ITEMS) {
      this.add('NOT READ', 'more items', `only the first ${MAX_ITEMS} of ${media.playlist_count}`);
    }

    if (images.length > 0) {
      await this.images(images, images.length);
    }

    for (const item of videos) {
      const name = videos.length === 1 ? 'video' : `video-${videos.indexOf(item) + 1}`;

      await this.video(name, item, media.entries ? media.entries.indexOf(item) + 1 : undefined);
    }

    if (media.comment_count) {
      this.add('NOT READ', 'comments', `${media.comment_count} on the post`);
    }
  }
}

export function report(parts: Part[]): string {
  return parts.map(({ state, what, note }) => `${state.padEnd(8)}  ${what}: ${note}`).join('\n');
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      from: { type: 'string' },
      to: { type: 'string' },
      lang: { type: 'string' },
      model: { type: 'string', default: 'small' },
      out: { type: 'string' },
      strip: { type: 'string' },
    },
  });
  const [source] = positionals;
  const isLink = /^https?:\/\//.test(source ?? '');

  if (!source || positionals.length > 1 || (!isLink && !existsSync(source))) {
    console.error('Give one http(s) link or one media file that exists.');
    process.exit(2);
  }

  const from = seconds(values.from ?? '0');
  const to = values.to === undefined ? undefined : seconds(values.to);

  if ((values.from !== undefined && to === undefined) || (to !== undefined && to <= from)) {
    console.error('Give both --from and --to, and make --to the later one.');
    process.exit(2);
  }

  const strip = values.strip === undefined ? undefined : stripBand(values.strip);
  const out = path.resolve(values.out ?? mkdtempSync(path.join(tmpdir(), 'read-link-')));

  mkdirSync(out, { recursive: true });

  const reader = new Reader(isLink ? source : path.resolve(source), {
    out,
    from,
    to,
    lang: values.lang,
    model: values.model,
    strip,
  });

  await (isLink ? reader.link() : reader.video('video', null));
  console.log(report(reader.parts));
  process.exitCode = reader.parts.some(({ state }) => state !== 'NOT READ') ? 0 : 1;
}

if (import.meta.main) {
  await main();
}
