import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const width = 1080;
const height = 1920;
const base = [25, 24, 26] as const;
const palette: ReadonlyArray<readonly [number, number, number]> = [
  base,
  [89, 42, 46],
  [197, 77, 75],
  [122, 151, 57],
  [17, 204, 103],
  [57, 91, 210],
  [92, 161, 242],
  [174, 236, 234],
  [168, 149, 229],
];

const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value));
const falloff = (distance: number) => Math.exp(-(distance ** 2));

function glow(x: number, y: number, cx: number, cy: number, sx: number, sy: number) {
  return falloff((x - cx) / sx) * falloff((y - cy) / sy);
}

function render() {
  const pixels = Buffer.alloc(width * height * 3);
  let seed = 2026;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;

    return (seed + 1) / 4294967297;
  };

  for (let row = 0; row < height; row++) {
    const y = row / height;

    for (let column = 0; column < width; column++) {
      const x = column / width;
      const texture =
        0.55 * Math.sin(x * 31 + y * 13) * Math.sin(y * 26 - x * 7) +
        0.45 * Math.sin(x * 74 - y * 47) * Math.sin(y * 58 + x * 18);
      const fold =
        0.21 + 0.12 * Math.sin(5.1 * x + 0.2) + 0.15 * x + 0.037 * Math.sin(12 * x + 19 * y);
      const main = falloff((y - fold) / (0.083 + 0.037 * Math.cos(x * 4)));
      const pockets = Math.max(
        glow(x, y, 0.47, 0.045, 0.18, 0.068),
        glow(x, y, 0.16, 0.17, 0.1, 0.053),
      );
      const wave = Math.max(main, pockets * 0.97);
      const field = clamp(wave + 0.028 * texture * (wave + 0.22), 1);
      const reflection =
        falloff((y - fold - 0.17 + 0.026 * Math.sin(x * 10)) / 0.025) *
        0.37 *
        glow(x, y, 0.8, 0.42, 0.59, 0.28);
      const line = falloff((field - 0.63) / 0.027) * (0.5 + 0.5 * Math.sin(x * 10 + y * 18));
      const haze = glow(x, y, 0.87, 0.48, 0.47, 0.24);

      const position = Math.max(field, reflection) * (palette.length - 1);
      const index = Math.min(Math.floor(position), palette.length - 2);
      const low = palette[index] ?? base;
      const high = palette[index + 1] ?? low;
      const blend = position - index;
      const red = low[0] * (1 - blend) + high[0] * blend + line * 5 + haze * 14;
      const green = low[1] * (1 - blend) + high[1] * blend + line * 19 + haze * 4;
      const blue = low[2] * (1 - blend) + high[2] * blend + line * 22 + haze * 6;
      const noise = Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random());
      const grain = noise * 4.2 * (1.15 + (0.95 * Math.max(red, green, blue)) / 255);
      const offset = (row * width + column) * 3;

      pixels[offset] = clamp(red + grain, 255);
      pixels[offset + 1] = clamp(green + grain, 255);
      pixels[offset + 2] = clamp(blue + grain, 255);
    }
  }

  return pixels;
}

const output = process.argv[2];

if (!output || !output.toLowerCase().endsWith('.png') || process.argv.length !== 3) {
  console.error('Usage: node render-rainbow.ts output.png');
  process.exit(1);
}

const result = spawnSync(
  'ffmpeg',
  [
    '-v',
    'error',
    '-n',
    '-f',
    'rawvideo',
    '-pixel_format',
    'rgb24',
    '-video_size',
    `${width}x${height}`,
    '-i',
    'pipe:0',
    '-frames:v',
    '1',
    '-c:v',
    'png',
    '-f',
    'image2',
    '-update',
    '1',
    resolve(output),
  ],
  { input: render(), stdio: ['pipe', 'ignore', 'inherit'] },
);

if (result.error || result.status !== 0) {
  console.error(result.error?.message ?? 'Could not encode rainbow PNG.');
  process.exit(1);
}

console.log(`Saved ${width} × ${height} PNG to ${output}`);
