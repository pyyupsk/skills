import { execFileSync } from 'node:child_process';

import {
  exitWith,
  fade,
  fmt,
  needsNeighbors,
  over,
  parseAlpha,
  ratio,
  roles,
  type RGB,
} from './contrast.ts';

const imageRoles = Object.keys(roles).filter((r) => !needsNeighbors(r));
const defaults = { role: 'large-text', percentile: '95' };
const usage = `usage: node image.ts <ground> --text name=color[@alpha] [--text ...] --box x0,y0,x1,y1 [--box ...]
  [--mask mask.png] [--role ${imageRoles.join('|')} (${defaults.role})] [--percentile ${defaults.percentile}] [--at seconds]`;

type Image = { w: number; h: number; px: Buffer };

// PAM output carries its own width, height and alpha, so no ffprobe and no rotation mismatch.
function read(file: string, at?: string): Image {
  const out = execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      ...(at ? ['-ss', at] : []),
      '-i',
      file,
      '-frames:v',
      '1',
      '-pix_fmt',
      'rgba',
      '-c:v',
      'pam',
      '-f',
      'image2pipe',
      '-',
    ],
    { maxBuffer: 1 << 30 },
  );
  const end = out.indexOf('ENDHDR\n') + 7;
  const head = out.subarray(0, end).toString();
  const w = Number(head.match(/WIDTH (\d+)/)?.[1]);
  const h = Number(head.match(/HEIGHT (\d+)/)?.[1]);

  if (!w || !h || out.length - end < w * h * 4) {
    throw new Error(`could not read a frame from ${file}${at ? ` at ${at}s` : ''}`);
  }

  return { w, h, px: out.subarray(end) };
}

export function boxRegion(img: Image, spec: string, n: number) {
  const box = spec.split(',').map(Number);

  if (box.length !== 4 || box.some(Number.isNaN)) {
    throw new Error(`--box ${spec}: give x0,y0,x1,y1`);
  }

  const fraction = box.every((v) => v <= 1);
  const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] = box.map((v, k) =>
    fraction ? v * (k % 2 ? img.h : img.w) : v,
  );
  const idx: number[] = [];

  for (let y = Math.max(0, Math.floor(y0)); y < Math.min(img.h, Math.ceil(y1)); y++) {
    for (let x = Math.max(0, Math.floor(x0)); x < Math.min(img.w, Math.ceil(x1)); x++) {
      idx.push(y * img.w + x);
    }
  }

  return { name: `box ${n + 1} (${spec})`, idx };
}

function maskRegion(img: Image, file: string) {
  const m = read(file);

  if (m.w !== img.w || m.h !== img.h) {
    throw new Error(`mask is ${m.w}x${m.h}, ground is ${img.w}x${img.h}`);
  }

  const idx: number[] = [];

  for (let i = 0; i < m.w * m.h; i++) {
    const [r = 0, , , a = 0] = m.px.subarray(i * 4, i * 4 + 4);

    if (r > 128 && a > 128) {
      idx.push(i);
    }
  }

  return { name: 'mask', idx };
}

export function parseText(arg: string) {
  const [name = '', value = ''] = arg.includes('=') ? arg.split('=') : [arg, arg];
  const [color = '', alpha = '1'] = value.split('@');
  const a = Number(alpha);

  if (!(a >= 0 && a <= 1)) {
    throw new Error(`--text ${arg}: alpha must be between 0 and 1`);
  }

  return { name, rgba: fade(parseAlpha(color), a) };
}

const hex = (c: RGB) =>
  `#${c
    .map((v) =>
      Math.round(v * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

function run(args: string[]) {
  const all = (flag: string) =>
    args.flatMap((a, i) => {
      const value = args[i + 1];

      return a === flag && value ? [value] : [];
    });
  const one = (flag: string, fallback: string) => all(flag)[0] ?? fallback;
  const role = one('--role', defaults.role);
  const need = roles[role]?.min;

  if (need === undefined || !imageRoles.includes(role)) {
    throw new Error(`--role must be one of ${imageRoles.join(', ')}`);
  }

  const percentile = Number(one('--percentile', defaults.percentile));

  if (!(percentile > 0 && percentile <= 100)) {
    throw new Error('--percentile must be above 0 and at most 100');
  }

  const seek = all('--at')[0];
  const img = read(args[0] ?? '', seek);

  if (img.px.some((v, i) => i % 4 === 3 && v < 255)) {
    throw new Error(
      'ground has transparent pixels. Render it on its real page background, opaque.',
    );
  }

  const maskFile = all('--mask')[0];
  const regions = [
    ...all('--box').map((spec, n) => boxRegion(img, spec, n)),
    ...(maskFile ? [maskRegion(img, maskFile)] : []),
  ];

  if (!regions.length) {
    throw new Error('give at least one --box or a --mask');
  }

  const texts = all('--text').map(parseText);

  if (!texts.length) {
    throw new Error('give at least one --text name=#rrggbb');
  }

  const pixel = (i: number): RGB => {
    const [r = 0, g = 0, b = 0] = img.px.subarray(i * 4, i * 4 + 3);

    return [r / 255, g / 255, b / 255];
  };
  let failed = 0;

  for (const r of regions) {
    console.log(`\n## ${r.name}: ${r.idx.length} px${seek ? ` at ${seek}s` : ''}`);

    for (const t of texts) {
      const scored = r.idx
        .map((i) => {
          const s = pixel(i);

          return { s, r: ratio(over(t.rgba, s), s) };
        })
        .toSorted((a, b) => a.r - b.r);
      const worst =
        scored[Math.min(scored.length - 1, Math.floor(scored.length * (1 - percentile / 100)))];

      if (!worst) {
        throw new Error(`${r.name} has no pixels inside the image`);
      }

      const firstPass = scored.findIndex((p) => p.r >= need);
      const share = firstPass < 0 ? 100 : (firstPass / scored.length) * 100;
      const ok = worst.r >= need;

      if (!ok) {
        failed += 1;
      }

      console.log(
        `${ok ? 'pass' : 'FAIL'}  ${t.name.padEnd(12)} ${role} ${fmt(worst.r)} (need ${need}) on ${hex(worst.s)}, ${share.toFixed(1)}% of px below`,
      );
    }
  }

  return failed;
}

if (import.meta.main) {
  const args = process.argv.slice(2);

  if (!args[0] || args[0].startsWith('--')) {
    console.log(usage);
    process.exit(2);
  }

  exitWith(() => run(args));
}
