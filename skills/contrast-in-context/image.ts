#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { fade, fmt, over, parseAlpha, ratio, roles, type RGB } from './contrast.ts';

// Roles that need neighbors cannot be measured on an image.
const imageRoles = Object.keys(roles).filter((r) => !roles[r]!.apart && !roles[r]!.louder);
const defaults = { role: 'large-text', percentile: '95' };
const usage = `usage: node image.ts <ground> --text name=color[@alpha] [--text ...] --box x0,y0,x1,y1 [--box ...]
  [--mask mask.png] [--role ${imageRoles.join('|')} (${defaults.role})] [--percentile ${defaults.percentile}] [--at seconds]`;

const args = process.argv.slice(2);
const ground = args[0];
if (!ground || ground.startsWith('--')) {
  console.log(usage);
  process.exit(2);
}
const all = (flag: string) => args.flatMap((a, i) => (a === flag && args[i + 1] ? [args[i + 1]!] : []));
const one = (flag: string, fallback: string) => all(flag)[0] ?? fallback;

const role = one('--role', defaults.role);
if (!imageRoles.includes(role)) throw new Error(`--role must be one of ${imageRoles.join(', ')}`);
const need = roles[role]!.min;
const percentile = Number(one('--percentile', defaults.percentile)) / 100;
const seek = all('--at')[0];

// PAM output carries its own width, height and alpha, so no ffprobe and no rotation mismatch.
function read(file: string, seek?: string) {
  const out = execFileSync(
    'ffmpeg',
    ['-v', 'error', ...(seek ? ['-ss', seek] : []), '-i', file, '-frames:v', '1', '-pix_fmt', 'rgba', '-c:v', 'pam', '-f', 'image2pipe', '-'],
    { maxBuffer: 1 << 30 },
  );
  const end = out.indexOf('ENDHDR\n') + 7;
  const head = out.subarray(0, end).toString();
  const w = Number(head.match(/WIDTH (\d+)/)![1]);
  const h = Number(head.match(/HEIGHT (\d+)/)![1]);
  if (out.length - end < w * h * 4) throw new Error(`could not read a frame from ${file}${seek ? ` at ${seek}s` : ''}`);
  return { w, h, px: out.subarray(end) };
}

const img = read(ground, seek);
for (let i = 3; i < img.px.length; i += 4)
  if (img.px[i]! < 255) throw new Error('ground has transparent pixels. Render it on its real page background, opaque.');
const pixel = (i: number): RGB => [img.px[i * 4]! / 255, img.px[i * 4 + 1]! / 255, img.px[i * 4 + 2]! / 255];

const regions: { name: string; idx: number[] }[] = [];
for (const [n, b] of all('--box').entries()) {
  let [x0, y0, x1, y1] = b.split(',').map(Number) as number[];
  if ([x0, y0, x1, y1].every((v) => v! <= 1)) [x0, y0, x1, y1] = [x0! * img.w, y0! * img.h, x1! * img.w, y1! * img.h];
  const idx: number[] = [];
  for (let y = Math.max(0, Math.floor(y0!)); y < Math.min(img.h, Math.ceil(y1!)); y++)
    for (let x = Math.max(0, Math.floor(x0!)); x < Math.min(img.w, Math.ceil(x1!)); x++) idx.push(y * img.w + x);
  regions.push({ name: `box ${n + 1} (${b})`, idx });
}
const maskFile = all('--mask')[0];
if (maskFile) {
  const m = read(maskFile);
  if (m.w !== img.w || m.h !== img.h) throw new Error(`mask is ${m.w}x${m.h}, ground is ${img.w}x${img.h}`);
  const idx: number[] = [];
  for (let i = 0; i < m.w * m.h; i++) if (m.px[i * 4]! > 128 && m.px[i * 4 + 3]! > 128) idx.push(i);
  regions.push({ name: 'mask', idx });
}
if (!regions.length) throw new Error('give at least one --box or a --mask');

const texts = all('--text').map((t) => {
  const [name, value] = t.includes('=') ? t.split('=') : [t, t];
  const [c, a] = value!.split('@');
  return { name: name!, rgba: fade(parseAlpha(c!), a ? Number(a) : 1) };
});
if (!texts.length) throw new Error('give at least one --text name=#rrggbb');

let failed = 0;
for (const r of regions) {
  if (!r.idx.length) throw new Error(`${r.name} has no pixels inside the image`);
  console.log(`\n## ${r.name}: ${r.idx.length} px${seek ? ` at ${seek}s` : ''}`);
  for (const t of texts) {
    const scored = r.idx.map((i) => {
      const s = pixel(i);
      return { s, r: ratio(over(t.rgba, s), s) };
    });
    scored.sort((a, b) => a.r - b.r);
    const worst = scored[Math.min(scored.length - 1, Math.floor(scored.length * (1 - percentile)))]!;
    const firstPass = scored.findIndex((p) => p.r >= need);
    const share = firstPass < 0 ? 100 : (firstPass / scored.length) * 100;
    const ok = worst.r >= need;
    if (!ok) failed += 1;
    const hex = '#' + worst.s.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
    console.log(`${ok ? 'pass' : 'FAIL'}  ${t.name.padEnd(12)} ${role} ${fmt(worst.r)} (need ${need}) on ${hex}, ${share.toFixed(1)}% of px below`);
  }
}
process.exit(failed > 0 ? 1 : 0);
