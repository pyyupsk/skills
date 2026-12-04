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

function purpleField(x: number, y: number) {
  return (
    0.76 * glow(x, y, -0.04, 0.04, 0.54, 0.25) +
    0.86 * glow(x, y, 1.02, 0.92, 0.44, 0.38) +
    0.28 * glow(x, y, 0.08, 1.05, 0.34, 0.21)
  );
}

function purpleEdge(x: number, y: number, texture: number): RGB {
  return edgeLight(x, y, texture, purpleField(x, y), purple, [37, 77, 150]);
}

function greenEdge(x: number, y: number, texture: number): RGB {
  const field =
    0.53 * glow(x, y, -0.1, -0.04, 0.52, 0.25) +
    0.46 * glow(x, y, 1.11, 0.12, 0.32, 0.34) +
    0.48 * glow(x, y, 0.63, 1.13, 0.94, 0.22);

  return edgeLight(x, y, texture, field, greenTint, [78, 131, 53]);
}

const raySpecs = [
  [-2.77, 0.34, 0.82, 0.023, 0.84],
  [-2.4, 0.45, 0.82, 0.02, 0.75],
  [-1.88, 0.48, 0.95, 0.03, 1],
  [-1.43, 0.56, 0.91, 0.017, 0.49],
  [-1.19, 0.44, 0.91, 0.02, 0.81],
  [-0.91, 0.56, 0.98, 0.023, 0.89],
  [-0.59, 0.4, 0.73, 0.019, 0.65],
  [0.14, 0.35, 0.72, 0.019, 0.6],
  [0.49, 0.49, 0.84, 0.018, 0.51],
  [1.36, 0.65, 1.16, 0.027, 1],
  [2.13, 0.68, 1.1, 0.023, 0.57],
  [2.72, 0.22, 0.46, 0.019, 0.89],
] as const;

const rays = raySpecs.map(([angle, start, end, thickness, strength]) => ({
  alongX: Math.cos(angle),
  alongY: Math.sin(angle),
  start,
  length: end - start,
  width: thickness,
  strength,
}));

const glints = [
  [0.82, 0.14, 0.004, 0.46],
  [0.93, 0.28, 0.002, 0.24],
  [0.87, 0.34, 0.004, 0.35],
  [0.13, 0.22, 0.003, 0.3],
  [0.09, 0.59, 0.003, 0.26],
  [0.88, 0.67, 0.003, 0.35],
] as const;

function streaks(tint: RGB) {
  const ramp: readonly RGB[] = [
    base,
    tint,
    [tint[0] * 1.26, tint[1] * 1.26, tint[2] * 1.26],
    [132, 170, 64],
    [55, 187, 126],
    [105, 137, 240],
    [183, 239, 246],
  ];

  return (x: number, y: number): RGB => {
    const dx = x - 0.51;
    const dy = (y - 0.43) * 1.74;
    let beam = 0;
    let bloom = 0;
    let fringe = 0;

    for (const ray of rays) {
      const forward = dx * ray.alongX + dy * ray.alongY;
      const t = (forward - ray.start) / ray.length;

      if (t <= 0 || t >= 1) {
        continue;
      }

      const across = -dx * ray.alongY + dy * ray.alongX;
      const strength = Math.sin(Math.PI * t) * ray.strength;
      beam = Math.max(beam, falloff(across / (ray.width * (0.13 + 0.87 * t))) * strength);
      bloom += falloff(across / (ray.width * (1 + 2 * t))) * strength;
      fringe = Math.max(
        fringe,
        falloff((across - ray.width * 0.47 * t) / (ray.width * 0.55)) * strength,
      );
    }

    let sparkle = 0;

    for (const [cx, cy, radius, power] of glints) {
      sparkle +=
        power *
        (glow(x, y, cx, cy, radius, radius * 0.57) +
          0.24 * glow(x, y, cx, cy, radius * 3, radius * 1.5));
    }

    const halo = 0.86 * clamp(purpleField(x, y) + 0.31 * glow(x, y, 1, 0.17, 0.33, 0.38), 1);
    const diffuse = bloom * 0.29 + sparkle;
    const chromatic = fringe * 0.15;
    const [red, green, blue] = colorize(clamp(beam * 1.06, 1), ramp, 0, 0, 0);
    const mix = clamp(beam * 2.25, 1);

    return [
      (base[0] + halo * (tint[0] - base[0]) + diffuse * tint[0] + chromatic * 62) * (1 - mix) +
        red * mix,
      (base[1] + halo * (tint[1] - base[1]) + diffuse * tint[1] + chromatic * 119) * (1 - mix) +
        green * mix,
      (base[2] + halo * (tint[2] - base[2]) + diffuse * tint[2] + chromatic * 147) * (1 - mix) +
        blue * mix,
    ];
  };
}

const presets = {
  rainbow,
  pastel,
  purple: purpleEdge,
  green: greenEdge,
  'streaks-purple': streaks(purple),
  'streaks-coral': streaks([172, 62, 66]),
  'streaks-green': streaks(greenTint),
};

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
