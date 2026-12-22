// Records a live website frame by frame into a video, smooth at any frame rate, by running the page on virtual time.
// usage: node record.ts <url> <out.mp4|out.webm|out.gif> [options]
//
// Scroll (--mode):
//   loop        hold, scroll down to --to, hold, scroll back to the top, hold. Last frame = first frame. (default)
//   down        hold, scroll to the bottom of the page at --speed px/s, hold at the end
//   to          hold, scroll to --to, hold there
//   still       no scroll: the page as it is, for its own motion (a hero animation, a ticker)
//   steps       your own: --steps "hold:1.4,scroll:600:1.6,hold:1,scroll:0:1.6"
//
// Options:
//   --viewport  desktop (1440x900 @4/3) | wide (1440x810 @4/3, 1920x1080 out) | phone (390x844 @2) | WxH@scale
//   --seconds   total length for loop, to and still (default 6). down works it out from --speed
//   --to        target scroll y in px, or a fraction of the page height like 0.4 (default: one viewport)
//   --speed     px per second for down (default 400)
//   --hold      seconds to hold at the start and at a stop (default 1.2)
//   --ease      cruise (default: slow start, steady middle, slow end) | linear | easeInOutSine | easeInOutQuad |
//               easeInOutCubic | easeInOutQuart | easeInOutQuint | easeInOutExpo | easeInOutCirc  (curves from easings.net)
//   --ramp      for cruise: the share of each move spent speeding up, and again slowing down (default 0.25, max 0.5)
//   --fps       frames per second (default 60)
//   --boomerang N  keep the first N seconds, then play them backward: a seamless loop for pages that change on a timer
//   --poster file  replace every <video> with this image (virtual time freezes video, so it records black)
//   --wait-for "selector"  wait until this element is on the page before recording
//   --click "selector"  click this before recording (close a cookie banner). Repeat for more
//   --hide "selector"   hide this with display:none (a chat bubble, a sticky banner). Repeat for more
//   --preload   scroll the whole page once on real time first, so lazy images and sections are loaded
//   --scroller "selector"  scroll this element, for pages where the window does not scroll
//   --still sec:file.jpg  also save the frame at that second as an image. Repeat for more
//   --width     scale the output to this width in px (default: full size, 800 for .gif)
//   --crf       quality, lower is bigger and sharper (default 18 for .mp4, 32 for .webm)
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';

import type * as Playwright from 'playwright';

// a Fail prints a plain message instead of a stack
class Fail extends Error {}

const fail = (msg: string): never => {
  throw new Fail(msg);
};

process.on('uncaughtException', (e) => {
  console.error(e instanceof Fail ? `error: ${e.message}` : e);
  process.exit(1);
});

// The header comment above is the usage text and the list of options.
const usage = readFileSync(new URL(import.meta.url))
  .toString()
  .split('\n')
  .filter((l) => l.startsWith('//'))
  .map((l) => l.slice(3))
  .join('\n');
const KNOWN = new Set((usage.match(/--[a-z-]+/g) ?? []).map((o) => o.slice(2)));
const FLAGS = new Set(['preload']);
const [url, out, ...rest] = process.argv.slice(2);

if (!url || !out) {
  console.log(usage);
  process.exit(2);
}

const opt: Record<string, string[]> = {};

for (let i = 0; i < rest.length; i++) {
  const arg = rest[i] ?? '';
  const k = arg.replace(/^--/, '');

  if (!arg.startsWith('--') || !KNOWN.has(k)) {
    fail(`unknown option ${arg}. Run with no arguments to list options.`);
  }

  if (FLAGS.has(k)) {
    opt[k] = ['1'];
    continue;
  }

  const value = rest[++i] ?? fail(`${arg} needs a value`);

  (opt[k] ??= []).push(value);
}

const get = (k: string, d = '') => opt[k]?.[0] ?? d;
const num = (k: string, d?: number) => {
  const raw = opt[k]?.[0];
  const v = raw === undefined ? d : Number(raw);

  if (v === undefined || !Number.isFinite(v) || v < 0) {
    return fail(`--${k} must be a number, got ${raw}`);
  }

  return v;
};

const format = path.extname(out).slice(1).toLowerCase();
const CRF: Record<string, number> = { mp4: 18, webm: 32 };
const GIF_WIDTH = 800;

if (!['mp4', 'webm', 'gif'].includes(format)) {
  fail(`output must end in .mp4, .webm or .gif, got ${out}`);
}

try {
  execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
} catch {
  fail('ffmpeg is not installed or not on PATH');
}

if (opt.poster && !existsSync(get('poster'))) {
  fail(`--poster file not found: ${get('poster')}`);
}

let chromium: typeof Playwright.chromium;

try {
  ({ chromium } = createRequire(path.resolve('package.json'))('playwright') as typeof Playwright);
} catch {
  ({ chromium } = await import('playwright').catch(() =>
    fail(
      'Playwright is not installed. Run: npm i -D playwright && npx playwright install chromium',
    ),
  ));
}

type Viewport = { w: number; h: number; s: number; mobile?: boolean };
const VIEWPORTS: Record<string, Viewport> = {
  desktop: { w: 1440, h: 900, s: 4 / 3 },
  wide: { w: 1440, h: 810, s: 4 / 3 },
  phone: { w: 390, h: 844, s: 2, mobile: true },
};
const vpArg = get('viewport', 'desktop');
const m = /^(\d+)x(\d+)(?:@([\d.]+)(?:\/([\d.]+))?)?$/.exec(vpArg);
const vp: Viewport =
  VIEWPORTS[vpArg] ??
  (m
    ? { w: Number(m[1]), h: Number(m[2]), s: m[3] ? Number(m[3]) / (m[4] ? Number(m[4]) : 1) : 1 }
    : fail(`unknown --viewport ${vpArg}. Use ${Object.keys(VIEWPORTS).join(', ')} or WxH@scale`));

const FPS = num('fps', 60);

if (FPS < 1) {
  fail('--fps must be at least 1');
}

// Cruise: speed rises as a half sine over the first --ramp, holds, and falls over the last --ramp.
const ramp = Math.min(0.5, num('ramp', 0.25));
const cruise = (t: number) => {
  const v = 1 / (1 - ramp); // steady speed that covers the whole distance
  const up = (x: number) => v * (x / 2 - (ramp / (2 * Math.PI)) * Math.sin((Math.PI * x) / ramp));

  if (t < ramp) {
    return up(t);
  }

  if (t > 1 - ramp) {
    return 1 - up(1 - t);
  }

  return v * (ramp / 2 + (t - ramp));
};
// the in-out curves of easings.net, for a move that is slow at both ends with no steady middle
const EASES: Record<string, (t: number) => number> = {
  cruise,
  linear: (t) => t,
  easeInOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  easeInOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
  easeInOutCubic: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  easeInOutQuart: (t) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2),
  easeInOutQuint: (t) => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2),
  easeInOutExpo: (t) => {
    if (t === 0 || t === 1) {
      return t;
    }

    return t < 0.5 ? 2 ** (20 * t - 10) / 2 : (2 - 2 ** (-20 * t + 10)) / 2;
  },
  easeInOutCirc: (t) =>
    t < 0.5 ? (1 - Math.sqrt(1 - (2 * t) ** 2)) / 2 : (Math.sqrt(1 - (-2 * t + 2) ** 2) + 1) / 2,
};
const ease =
  EASES[get('ease', 'cruise')] ??
  fail(`unknown --ease. Use one of: ${Object.keys(EASES).join(', ')}`);

for (const [name, f] of Object.entries(EASES)) {
  let prev = 0;

  for (let i = 0; i <= 100; i++) {
    const y = f(i / 100);

    if (
      y < prev - 1e-9 ||
      (i === 100 && Math.abs(y - 1) > 1e-9) ||
      (i === 0 && Math.abs(y) > 1e-9)
    ) {
      throw new Error(`ease ${name} is broken at ${i / 100}`);
    }

    prev = y;
  }
}

// A boomerang plays frames 0..n-1, then n-2 down to 1, so the loop turns at both ends without showing a frame twice.
const mirror = (n: number) => Array.from({ length: Math.max(0, n - 2) }, (_, i) => n - 2 - i);

// the fake clock rounds a fractional step up, and that adds up to 2% drift at 60 fps
const frameTime = (i: number) => Math.round((i * 1000) / FPS);

if (frameTime(FPS * 7) !== 7000) {
  throw new Error('frame times drift from real time');
}

if (mirror(4).join() !== '2,1' || mirror(2).length) {
  throw new Error('boomerang mirror is broken');
}

type Step = ['hold', number] | ['scroll', number, number | undefined];

function parseSteps(text: string): Step[] {
  return text.split(',').map((s): Step => {
    const [kind, ...nums] = s.split(':');
    const [a, b] = nums.map(Number);

    if (nums.every((v) => Number.isFinite(Number(v))) && a !== undefined) {
      if (kind === 'hold' && nums.length === 1) {
        return ['hold', a];
      }

      if (kind === 'scroll' && nums.length === 2) {
        return ['scroll', a, b];
      }
    }

    return fail(`bad step "${s}". Use hold:<sec> or scroll:<px or fraction>:<sec>`);
  });
}

// Every mode is a list of steps: ['hold', sec] or ['scroll', px or fraction, sec or undefined for --speed].
// Holds shrink in a clip with a set length, so --seconds stays the real length.
const seconds = num('seconds', 6);
const hold = num('hold', 1.2);
const short = Math.min(hold, seconds / 5);
const to = num('to', vp.h);
const MODES: Record<string, () => Step[]> = {
  loop: () => {
    const move = (seconds - 2.5 * short) / 2;

    return [
      ['hold', short],
      ['scroll', to, move],
      ['hold', short],
      ['scroll', 0, move],
      ['hold', short / 2],
    ];
  },
  down: () => [
    ['hold', hold],
    ['scroll', 1, undefined],
    ['hold', hold],
  ],
  to: () => [
    ['hold', short],
    ['scroll', to, seconds - 2 * short],
    ['hold', short],
  ],
  still: () => [['hold', seconds]],
  steps: () => parseSteps(get('steps', '')),
};
const mode = get('mode', 'loop');
const steps = (
  MODES[mode] ?? fail(`unknown --mode ${mode}. Use ${Object.keys(MODES).join(', ')}`)
)();
const speed = num('speed', 400);
const boomerang = opt.boomerang ? Math.round(num('boomerang') * FPS) : Infinity;
const width = num('width', format === 'gif' ? GIF_WIDTH : 0); // 0: full size
const crf = num('crf', CRF[format] ?? 0); // a GIF has no crf
const stills = (opt.still ?? []).map((s): [number, string] => {
  const i = s.indexOf(':');

  if (i < 1 || !Number.isFinite(Number(s.slice(0, i)))) {
    return fail(`bad --still "${s}". Use sec:file.jpg`);
  }

  return [Number(s.slice(0, i)), s.slice(i + 1)];
});

// Virtual time: a screenshot takes longer than a frame, so the page's own motion would race ahead.
// JS time steps with page.clock, and every CSS animation is paused at the same virtual time before each shot.
const freeze = ([born, t]: readonly [WeakMap<Animation, number>, number]) => {
  for (const a of document.getAnimations()) {
    // scroll-driven animations follow the scroll already
    if (!(a.timeline instanceof DocumentTimeline)) {
      continue;
    }

    if (!born.has(a)) {
      born.set(a, t - Number(a.currentTime ?? 0));
    }

    a.pause();
    a.currentTime = t - (born.get(a) ?? 0);
  }
};

// Real-time waits while the page loads, before the clock pauses.
const LOAD_MS = 5000; // fonts, images and late banners
const PRELOAD_STEP_MS = 300; // lazy loaders fire from IntersectionObserver, a little after each scroll
const PRELOAD_SETTLE_MS = 1000;
const IMAGES_MS = 10000;
const INTRO_MS = 3000; // virtual time for the page's own JS intro

const dir = mkdtempSync(path.join(tmpdir(), 'site-recorder-'));
const frame = (i: number) => `${dir}/${String(i).padStart(5, '0')}.jpg`;
let n = 0;
let browser: Playwright.Browser | undefined;

try {
  browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: vp.w, height: vp.h },
    deviceScaleFactor: vp.s,
    isMobile: !!vp.mobile,
    hasTouch: !!vp.mobile,
  });

  // the fake clock runs on real time until pauseAt below, so the page loads as normal
  await page.clock.install();
  const res = await page
    .goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 })
    .catch((e: Error) => fail(`could not open ${url}: ${e.message.split('\n')[0]}`));

  if (res && res.status() >= 400) {
    console.warn(`warning: ${url} answered HTTP ${res.status()}. Check the URL in a browser.`);
  }

  if (opt['wait-for']) {
    await page
      .waitForSelector(get('wait-for'), { timeout: 30000 })
      .catch(() => fail(`--wait-for "${get('wait-for')}" did not appear in 30 s`));
  }

  const scroller = opt.scroller?.[0];
  // Look the element up on every call: a click or a re-render can replace it.
  const scrollMax = () =>
    page.evaluate((sel) => {
      const e = sel ? document.querySelector(sel) : document.scrollingElement;

      return e ? e.scrollHeight - e.clientHeight : -1;
    }, scroller);
  const scrollTop = () =>
    page.evaluate(
      (sel) => (sel ? document.querySelector(sel) : document.scrollingElement)?.scrollTop ?? 0,
      scroller,
    );
  const scrollTo = (y: number) =>
    page.evaluate(
      ([sel, top]) =>
        (sel ? document.querySelector(sel) : document.scrollingElement)?.scrollTo({
          top,
          behavior: 'instant',
        }),
      [scroller, y] as const,
    );

  if ((await scrollMax()) < 0) {
    fail(`--scroller "${scroller}" is not on the page`);
  }

  const hide = (opt.hide ?? []).map((s) => `${s}{display:none!important}`).join('');

  await page.addStyleTag({
    content: `*{scroll-behavior:auto!important}html{scrollbar-width:none}::-webkit-scrollbar{display:none}${hide}`,
  });
  // native lazy images load only near the viewport, so they would pop in during the scroll
  await page.evaluate(() =>
    document
      .querySelectorAll<HTMLImageElement>('img[loading=lazy]')
      .forEach((i) => (i.loading = 'eager')),
  );
  await page.waitForTimeout(LOAD_MS);

  if (opt.preload) {
    // shortcut: 30 screens at most, an infinite feed gets only what loads by then
    for (let i = 0; i < 30; i++) {
      const y = await scrollTop();

      if (y >= (await scrollMax())) {
        break;
      }

      await scrollTo(y + vp.h);
      await page.waitForTimeout(PRELOAD_STEP_MS);
    }

    await scrollTo(0);
    await page.waitForTimeout(PRELOAD_SETTLE_MS);
  }

  for (const sel of opt.click ?? []) {
    await page
      .click(sel, { timeout: 10000 })
      .catch(() => console.warn(`warning: could not click ${sel}`));
  }

  if (opt.poster) {
    const src = `data:image/jpeg;base64,${readFileSync(get('poster')).toString('base64')}`;

    await page.evaluate(
      (dataUrl) =>
        document.querySelectorAll('video').forEach((v) => {
          const i = document.createElement('img');
          i.src = dataUrl;
          i.className = v.className;
          i.style.cssText = `${v.style.cssText};object-fit:cover`;
          v.replaceWith(i);
        }),
      src,
    );
  }

  await page
    .waitForFunction(() => [...document.images].every((i) => i.complete), null, {
      timeout: IMAGES_MS,
    })
    .catch(() => console.warn('warning: some images did not finish loading'));
  await page.clock.runFor(INTRO_MS);
  // pauseAt needs a time still ahead of the clock
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 50);

  const pageH = await scrollMax();

  if (steps.some(([kind, target]) => kind === 'scroll' && target > 0) && pageH === 0) {
    fail(
      'the page does not scroll. If the site scrolls inside an element, pass it with --scroller "selector"',
    );
  }

  const at = (v: number) => Math.min(pageH, v <= 1 ? v * pageH : v);
  const born = await page.evaluateHandle(() => new WeakMap<Animation, number>());
  const shot = async () => {
    const now = frameTime(n + 1);

    await page.clock.runFor(now - frameTime(n));
    await page.evaluate(freeze, [born, now] as const);
    await page.screenshot({ path: frame(n++), type: 'jpeg', quality: 92 });
  };

  for (const [kind, a, b] of steps) {
    if (kind === 'hold') {
      for (let i = 0; i < Math.round(a * FPS); i++) {
        if (n >= boomerang) {
          break;
        }

        await shot();
      }
    } else {
      const y0 = await scrollTop();
      const y1 = at(a);
      const f = Math.max(1, Math.round((b ?? Math.abs(y1 - y0) / speed) * FPS));

      for (let i = 1; i <= f; i++) {
        if (n >= boomerang) {
          break;
        }

        await scrollTo(y0 + (y1 - y0) * ease(i / f));
        await shot();
      }
    }
  }

  if (n === 0) {
    fail('no frames recorded. Raise --seconds or the step lengths');
  }

  if (opt.boomerang) {
    const back = mirror(n);

    back.forEach((src, k) => copyFileSync(frame(src), frame(n + k)));
    n += back.length;
  }

  for (const [sec, file] of stills) {
    mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
    copyFileSync(frame(Math.min(n - 1, Math.round(sec * FPS))), file);
  }

  // yuv420p needs even sizes, and a custom viewport can give odd ones
  const scale = width ? `scale=${width}:-2:flags=lanczos` : 'scale=trunc(iw/2)*2:trunc(ih/2)*2';
  // browsers play a GIF delay under 2/100 s at 10 fps
  const gifFps = 100 / Math.max(2, Math.ceil(100 / FPS));
  const enc: Record<string, string[]> = {
    mp4: [
      '-vf',
      scale,
      '-c:v',
      'libx264',
      '-preset',
      'slow',
      '-crf',
      String(crf),
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
    ],
    webm: [
      '-vf',
      scale,
      '-c:v',
      'libvpx-vp9',
      '-crf',
      String(crf),
      '-b:v',
      '0',
      '-row-mt',
      '1',
      '-pix_fmt',
      'yuv420p',
    ],
    gif: [
      '-vf',
      `fps=${gifFps},${scale},split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5`,
      '-loop',
      '0',
    ],
  };

  mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-loglevel',
      'error',
      '-framerate',
      String(FPS),
      '-i',
      `${dir}/%05d.jpg`,
      '-frames:v',
      String(n),
      ...(enc[format] ?? []),
      out,
    ],
    { stdio: 'inherit' },
  );
  console.log(
    `ok ${out} ${n} frames ${(n / FPS).toFixed(1)}s ${Math.round(vp.w * vp.s)}x${Math.round(vp.h * vp.s)}`,
  );
} finally {
  await browser?.close();
  rmSync(dir, { recursive: true, force: true });
}
