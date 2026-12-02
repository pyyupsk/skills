#!/usr/bin/env node
import { execFileSync } from 'node:child_process';

import { fade, fmt, over, parseAlpha, ratio, roles, type RGB } from './contrast.ts';

// Roles that need neighbors cannot be measured on an image.
const imageRoles = Object.entries(roles)
  .filter(([, r]) => !r.apart && !r.louder)
  .map(([name]) => name);
const defaults = { role: 'large-text', percentile: '95' };
const usage = `usage: node image.ts <ground> --text name=color[@alpha] [--text ...] --box x0,y0,x1,y1 [--box ...]
  [--mask mask.png] [--role ${imageRoles.join('|')} (${defaults.role})] [--percentile ${defaults.percentile}] [--at seconds]`;

const args = process.argv.slice(2);
const ground = args[0];

if (!ground || ground.startsWith('--')) {
  console.log(usage);
  process.exit(2);
}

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

const percentile = Number(one('--percentile', defaults.percentile)) / 100;
const seek = all('--at')[0];

// PAM output carries its own width, height and alpha, so no ffprobe and no rotation mismatch.
function read(file: string, at?: string) {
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

const img = read(ground, seek);

if (img.px.some((v, i) => i % 4 === 3 && v < 255)) {
  throw new Error('ground has transparent pixels. Render it on its real page background, opaque.');
}

const pixel = (i: number): RGB => {
  const [r = 0, g = 0, b = 0] = img.px.subarray(i * 4, i * 4 + 3);

  return [r / 255, g / 255, b / 255];
};

const regions: { name: string; idx: number[] }[] = [];

for (const [n, b] of all('--box').entries()) {
  const box = b.split(',').map(Number);

  if (box.length !== 4 || box.some(Number.isNaN)) {
    throw new Error(`--box ${b}: give x0,y0,x1,y1`);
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

  regions.push({ name: `box ${n + 1} (${b})`, idx });
}

const maskFile = all('--mask')[0];

if (maskFile) {
  const m = read(maskFile);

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

  regions.push({ name: 'mask', idx });
}

if (!regions.length) {
  throw new Error('give at least one --box or a --mask');
}

const texts = all('--text').map((t) => {
  const [name = '', value = ''] = t.includes('=') ? t.split('=') : [t, t];
  const [color = '', alpha] = value.split('@');

  return { name, rgba: fade(parseAlpha(color), alpha ? Number(alpha) : 1) };
});

if (!texts.length) {
  throw new Error('give at least one --text name=#rrggbb');
}

const hex = (c: RGB) =>
  `#${c
    .map((v) =>
      Math.round(v * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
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
    const worst = scored[Math.min(scored.length - 1, Math.floor(scored.length * (1 - percentile)))];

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

process.exit(failed > 0 ? 1 : 0);
