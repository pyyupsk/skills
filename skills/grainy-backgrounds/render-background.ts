import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const width = 1080;
const height = 1920;
const base = [25, 24, 26] as const;
type RGB = readonly [number, number, number];

const rainbowPalette: readonly RGB[] = [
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

const pastelPalette: readonly RGB[] = [
  base,
  [50, 39, 100],
  [93, 67, 168],
  [120, 150, 227],
  [167, 223, 230],
  [115, 153, 84],
  [211, 229, 185],
  [248, 216, 152],
];

function colorize(
  field: number,
  palette: readonly RGB[],
  red: number,
  green: number,
  blue: number,
): RGB {
  const position = field * (palette.length - 1);
  const index = Math.min(Math.floor(position), palette.length - 2);
  const low = palette[index] ?? base;
  const high = palette[index + 1] ?? low;
  const blend = position - index;

  return [
    low[0] * (1 - blend) + high[0] * blend + red,
    low[1] * (1 - blend) + high[1] * blend + green,
    low[2] * (1 - blend) + high[2] * blend + blue,
  ];
}

function rainbow(x: number, y: number, texture: number): RGB {
  const fold = 0.21 + 0.12 * Math.sin(5.1 * x + 0.2) + 0.15 * x + 0.037 * Math.sin(12 * x + 19 * y);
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

  return colorize(
    Math.max(field, reflection),
    rainbowPalette,
    line * 5 + haze * 14,
    line * 19 + haze * 4,
    line * 22 + haze * 6,
  );
}

function pastel(x: number, y: number, texture: number): RGB {
  const radius = Math.hypot(
    (x - 0.5 + 0.16 * Math.sin(y * 8)) * 0.72,
    (y - 0.22 + x * 0.18) * 1.43,
  );
  const phase = radius * 31 + 1.5 * Math.sin(x * 4 + y * 6) + 0.25 * texture;
  const bands = 0.52 + 0.48 * Math.cos(phase);
  const fade = Math.exp(-((Math.max(y - 0.31, 0) / 0.23) ** 3));
  const sheen = (0.5 + 0.5 * Math.cos(2 * phase + 0.9)) ** 8;
  const field = bands * fade * (0.78 + 0.22 * glow(x, y, 0.36, 0.19, 0.64, 0.38));
  const highlight = sheen * fade * glow(x, y, 0.53, 0.17, 0.62, 0.35);
  const haze = glow(x, y, 0.22, 0.53, 0.66, 0.21);

  return colorize(
    field,
    pastelPalette,
    17 * highlight + 11 * haze,
    27 * highlight + 8 * haze,
    33 * highlight + 28 * haze,
  );
}

const purple: RGB = [74, 51, 180];
const greenTint: RGB = [69, 121, 41];

function edgeLight(
  x: number,
  y: number,
  texture: number,
  field: number,
  tint: RGB,
  reflection: RGB,
): RGB {
  const haze = field * (1 + 0.16 * texture);
  const rim =
    glow(x, y, -0.08, 0.1 + 0.18 * x, 0.23, 0.23) + glow(x, y, 1.08, 0.89 - 0.16 * x, 0.24, 0.28);
  const bounce = glow(x, y, 0.3, 0.33, 0.34, 0.39) * (0.78 + 0.22 * Math.sin(15 * x - 7 * y));
  const light = 0.25 * rim + 0.12 * bounce;

  return [
    base[0] + haze * (tint[0] - base[0]) + light * reflection[0],
    base[1] + haze * (tint[1] - base[1]) + light * reflection[1],
    base[2] + haze * (tint[2] - base[2]) + light * reflection[2],
  ];
}

function purpleEdge(x: number, y: number, texture: number): RGB {
  const field =
    0.76 * glow(x, y, -0.04, 0.04, 0.54, 0.25) +
    0.86 * glow(x, y, 1.02, 0.92, 0.44, 0.38) +
    0.28 * glow(x, y, 0.08, 1.05, 0.34, 0.21);

  return edgeLight(x, y, texture, field, purple, [37, 77, 150]);
}

function greenEdge(x: number, y: number, texture: number): RGB {
  const field =
    0.53 * glow(x, y, -0.1, -0.04, 0.52, 0.25) +
    0.46 * glow(x, y, 1.11, 0.12, 0.32, 0.34) +
    0.48 * glow(x, y, 0.63, 1.13, 0.94, 0.22);

  return edgeLight(x, y, texture, field, greenTint, [78, 131, 53]);
}

const presets = { rainbow, pastel, purple: purpleEdge, green: greenEdge };

function render(sample: typeof rainbow) {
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
      const [red, green, blue] = sample(x, y, texture);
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

export function renderBackground(
  preset: keyof typeof presets,
  args = process.argv.slice(2),
  usage = `node render-${preset}.ts output.png`,
) {
  const [output] = args;

  if (!output || !output.toLowerCase().endsWith('.png') || args.length !== 1) {
    console.error(`Usage: ${usage}`);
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
    {
      input: render(presets[preset]),
      stdio: ['pipe', 'ignore', 'inherit'],
    },
  );

  if (result.error || result.status !== 0) {
    console.error(result.error?.message ?? 'Could not encode PNG.');
    process.exit(1);
  }

  console.log(`Saved ${width} × ${height} PNG to ${output}`);
}
