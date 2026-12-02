// Records a live website frame by frame into a video, smooth at any frame rate, by running the page on virtual time.
// usage: node record.mjs <url> <out.mp4|out.webm|out.gif> [options]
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

// a Fail ends the run with a plain message, after the finally block closes the browser and removes the frames
class Fail extends Error { }

const fail = (msg) => {
  throw new Fail(msg);
};
process.on('uncaughtException', (e) => {
  console.error(e instanceof Fail ? `error: ${e.message}` : e);
  process.exit(1);
});

const [url, out, ...rest] = process.argv.slice(2);

if (!url || !out) {
  console.log(
    readFileSync(new URL(import.meta.url))
      .toString()
      .split('\n')
      .filter((l) => l.startsWith('//'))
      .map((l) => l.slice(3))
      .join('\n'),
  );
  process.exit(2);
}

const FLAGS = ['preload'];
const KNOWN = new Set([
  'mode',
  'viewport',
  'seconds',
  'to',
  'speed',
  'hold',
  'ease',
  'ramp',
  'fps',
  'boomerang',
  'poster',
  'wait-for',
  'click',
  'hide',
  'scroller',
  'still',
  'steps',
  'width',
  'crf',
  ...FLAGS,
]);
const opt = {};

for (let i = 0; i < rest.length; i++) {
  const k = rest[i].replace(/^--/, '');

  if (!rest[i].startsWith('--') || !KNOWN.has(k)) {
    fail(`unknown option ${rest[i]}. Run with no arguments to list options.`);
  }

  if (FLAGS.includes(k)) {
    opt[k] = ['1'];
    continue;
  }

  if (rest[i + 1] === undefined) {
    fail(`${rest[i]} needs a value`);
  }

  (opt[k] ??= []).push(rest[++i]);
}

const get = (k, d) => opt[k]?.[0] ?? d;
const num = (k, d) => {
  const v = Number(get(k, d));

  if (!Number.isFinite(v) || v < 0) {
    fail(`--${k} must be a number, got ${get(k, d)}`);
  }

  return v;
};

const format = path.extname(out).slice(1).toLowerCase();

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

// Playwright from the current project if it has one, else a global install
let chromium;

try {
  ({ chromium } = createRequire(path.resolve('package.json'))('playwright'));
} catch {
  ({ chromium } = await import('playwright').catch(() =>
    fail(
      'Playwright is not installed. Run: npm i -D playwright && npx playwright install chromium',
    ),
  ));
}

const VIEWPORTS = {
  desktop: { w: 1440, h: 900, s: 4 / 3 },
  wide: { w: 1440, h: 810, s: 4 / 3 },
  phone: { w: 390, h: 844, s: 2, mobile: true },
};
const vpArg = get('viewport', 'desktop');
const m = /^(\d+)x(\d+)(?:@([\d.]+)(?:\/([\d.]+))?)?$/.exec(vpArg);
const vp =
  VIEWPORTS[vpArg] ?? (m && { w: +m[1], h: +m[2], s: m[3] ? +m[3] / (m[4] ? +m[4] : 1) : 1 });

if (!vp) {
  fail(`unknown --viewport ${vpArg}. Use desktop, wide, phone or WxH@scale`);
}

const FPS = num('fps', 60);

if (FPS < 1) {
  fail('--fps must be at least 1');
}

const seconds = num('seconds', 6);
// a short clip shrinks its holds, so --seconds stays the real length
const hold = Math.min(num('hold', 1.2), seconds / 5);
const mode = get('mode', 'loop');

if (!['loop', 'down', 'to', 'still', 'steps'].includes(mode)) {
  fail(`unknown --mode ${mode}. Use loop, down, to, still or steps`);
}
// Cruise: speed rises smoothly over the first --ramp of the move, stays steady, and falls over the last --ramp.
// The ramps follow a half sine of speed, so the move never jerks. Total distance is 1.

const ramp = Math.min(0.5, num('ramp', 0.25));
const cruise = (t) => {
  if (ramp === 0) {
    return t;
  }

  const v = 1 / (1 - ramp); // steady speed that covers the whole distance
  const up = (x) => v * (x / 2 - (ramp / (2 * Math.PI)) * Math.sin((Math.PI * x) / ramp));

  if (t < ramp) {
    return up(t);
  }

  if (t > 1 - ramp) {
    return 1 - up(1 - t);
  }

  return v * (ramp / 2 + (t - ramp));
};
// the in-out curves of easings.net, for a move that is slow at both ends with no steady middle
const EASES = {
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
const ease = EASES[get('ease', 'cruise')];

if (!ease) {
  fail(`unknown --ease. Use one of: ${Object.keys(EASES).join(', ')}`);
}
// self-check: every curve starts at 0, ends at 1 and never goes backward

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

let steps;

if (mode === 'steps') {
  steps = get('steps', '')
    .split(',')
    .map((s) => s.split(':').map((v, i) => (i ? Number(v) : v)));

  for (const s of steps) {
    const ok = (s[0] === 'hold' && s.length === 2) || (s[0] === 'scroll' && s.length === 3);

    if (!ok || s.slice(1).some((v) => !Number.isFinite(v))) {
      fail(`bad step "${s.join(':')}". Use hold:<sec> or scroll:<px or fraction>:<sec>`);
    }
  }
}

const stills = (opt.still ?? []).map((s) => {
  const i = s.indexOf(':');

  if (i < 1 || !Number.isFinite(Number(s.slice(0, i)))) {
    fail(`bad --still "${s}". Use sec:file.jpg`);
  }

  return [Number(s.slice(0, i)), s.slice(i + 1)];
});

// Virtual time: a screenshot takes longer than a frame, so the page's own motion would race ahead.
// JS time steps with page.clock, and every CSS animation is paused at the same virtual time before each shot.
const freeze = (t) => {
  const born = (window.siteRecorderBorn ??= new WeakMap());

  for (const a of document.getAnimations()) {
    if (!(a.timeline instanceof DocumentTimeline)) {
      continue;
    } // scroll-driven animations follow the scroll already

    if (!born.has(a)) {
      born.set(a, t - (a.currentTime ?? 0));
    }

    a.pause();
    a.currentTime = t - born.get(a);
  }
};
// the scrolled element: the window, or --scroller
const scroller = get('scroller', null);
const scrollMax = (sel) => {
  const el = sel ? document.querySelector(sel) : document.scrollingElement;

  if (!el) {
    return -1;
  }

  return el.scrollHeight - el.clientHeight;
};
const scrollTop = (sel) => (sel ? (document.querySelector(sel)?.scrollTop ?? 0) : scrollY);
const scrollSet = ([sel, y]) =>
  (sel ? document.querySelector(sel) : window).scrollTo({ top: y, behavior: 'instant' });

const dir = mkdtempSync(path.join(tmpdir(), 'site-recorder-'));
const frame = (i) => `${dir}/${String(i).padStart(5, '0')}.jpg`;
let n = 0;
let browser;

try {
  browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: vp.w, height: vp.h },
    deviceScaleFactor: vp.s,
    isMobile: !!vp.mobile,
    hasTouch: !!vp.mobile,
  });
  let now = 0;
  const shot = async () => {
    await page.clock.runFor(1000 / FPS);
    now += 1000 / FPS;
    await page.evaluate(freeze, now);
    await page.screenshot({ path: frame(n++), type: 'jpeg', quality: 92 });
  };

  // the fake clock runs on real time until pauseAt below, so the page loads as normal
  await page.clock.install();
  const res = await page
    .goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 })
    .catch((e) => fail(`could not open ${url}: ${e.message.split('\n')[0]}`));

  if (res && res.status() >= 400) {
    console.warn(`warning: ${url} answered HTTP ${res.status()}. Check the URL in a browser.`);
  }

  if (opt['wait-for']) {
    await page
      .waitForSelector(get('wait-for'), { timeout: 30000 })
      .catch(() => fail(`--wait-for "${get('wait-for')}" did not appear in 30 s`));
  }

  const hide = (opt.hide ?? []).map((s) => `${s}{display:none!important}`).join('');
  await page.addStyleTag({
    content: `*{scroll-behavior:auto!important}html{scrollbar-width:none}::-webkit-scrollbar{display:none}${hide}`,
  });
  // native lazy images load only near the viewport, so they would pop in during the scroll
  await page.evaluate(() =>
    document.querySelectorAll('img[loading=lazy]').forEach((i) => (i.loading = 'eager')),
  );
  await page.waitForTimeout(5000); // let fonts, images and the intro load on real time

  if (opt.preload) {
    // shortcut: steps by one viewport on real time, a page that keeps growing (infinite feed) gets only what loads in 30 steps
    for (let i = 0; i < 30; i++) {
      const y = await page.evaluate(scrollTop, scroller);

      if (y >= (await page.evaluate(scrollMax, scroller))) {
        break;
      }

      await page.evaluate(scrollSet, [scroller, y + vp.h]);
      await page.waitForTimeout(300);
    }

    await page.evaluate(scrollSet, [scroller, 0]);
    await page.waitForTimeout(1000);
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

  // wait for images still loading, at most 10 s
  await page
    .waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 10000 })
    .catch(() => console.warn('warning: some images did not finish loading'));
  await page.clock.runFor(3000); // let the page's own JS intro finish
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 50);

  const pageH = await page.evaluate(scrollMax, scroller);

  if (pageH < 0) {
    fail(`--scroller "${scroller}" is not on the page`);
  }

  const scrolls =
    mode === 'steps' ? steps.some((s) => s[0] === 'scroll' && s[1] > 0) : mode !== 'still';

  if (scrolls && pageH === 0) {
    fail(
      'the page does not scroll. If the site scrolls inside an element, pass it with --scroller "selector"',
    );
  }

  const at = (v) => Math.min(pageH, v <= 1 ? v * pageH : v);
  const to = at(num('to', vp.h));

  if (mode === 'steps') {
    steps = steps.map(([k, a, b]) => (k === 'scroll' ? [k, at(a), b] : [k, a]));
  } else if (mode === 'still') {
    steps = [['hold', seconds]];
  } else if (mode === 'to') {
    steps = [
      ['hold', hold],
      ['scroll', to, Math.max(0.5, seconds - 2 * hold)],
      ['hold', hold],
    ];
  } else if (mode === 'down') {
    steps = [
      ['hold', hold],
      ['scroll', pageH, pageH / num('speed', 400)],
      ['hold', hold],
    ];
  } else {
    const move = Math.max(0.6, (seconds - 2.5 * hold) / 2);
    steps = [
      ['hold', hold],
      ['scroll', to, move],
      ['hold', hold],
      ['scroll', 0, move],
      ['hold', hold / 2],
    ];
  }

  for (const [kind, a, b] of steps) {
    if (kind === 'hold') {
      for (let i = 0; i < Math.round(a * FPS); i++) {
        await shot();
      }
    } else {
      const y0 = await page.evaluate(scrollTop, scroller);
      const f = Math.round(b * FPS);

      for (let i = 1; i <= f; i++) {
        await page.evaluate(scrollSet, [scroller, y0 + (a - y0) * ease(i / f)]);
        await shot();
      }
    }
  }

  if (n === 0) {
    fail('no frames recorded. Raise --seconds or the step lengths');
  }

  if (opt.boomerang) {
    const keep = Math.min(n, Math.round(num('boomerang') * FPS));

    for (let i = 0; i < keep; i++) {
      copyFileSync(frame(keep - 1 - i), frame(keep + i));
    }

    n = 2 * keep;
  }

  for (const [sec, file] of stills) {
    mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
    copyFileSync(frame(Math.min(n - 1, Math.round(sec * FPS))), file);
  }

  // yuv420p needs even sizes, and a custom viewport can give odd ones
  const width = get('width', format === 'gif' ? '800' : null);
  const scale = width
    ? `scale=${Number(width)}:-2:flags=lanczos`
    : 'scale=trunc(iw/2)*2:trunc(ih/2)*2';
  // browsers play a GIF delay under 2/100 s at 10 fps, so a GIF gets a rate with a whole delay of 2/100 s or more
  const gifFps = 100 / Math.max(2, Math.ceil(100 / FPS));
  const enc = {
    mp4: [
      '-vf',
      scale,
      '-c:v',
      'libx264',
      '-preset',
      'slow',
      '-crf',
      get('crf', '18'),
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
      get('crf', '32'),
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
  }[format];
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
      ...enc,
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
