import { spawnSync } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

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

function rainbowVariation(random: () => number) {
  const slope = (random() - 0.5) * 0.8;
  const level = 0.22 + random() * 0.29;
  const amplitude = 0.07 + random() * 0.14;
  const frequency = 2.6 + random() * 6.6;
  const phase = random() * 2 * Math.PI;
  const width = 0.036 + random() * 0.095;
  const reflectionGap = 0.06 + random() * 0.1;
  const pockets = Array.from({ length: Math.floor(random() * 4) }, () => ({
    x: random(),
    y: 0.02 + random() * 0.27,
    width: 0.06 + random() * 0.19,
    height: 0.025 + random() * 0.065,
  }));

  return (x: number, y: number, texture: number): RGB => {
    const angle = frequency * x + phase;
    const fold = level + slope * (x - 0.5) + amplitude * Math.sin(angle);
    const ribbonWidth = width * (0.74 + 0.26 * Math.cos(angle * 0.83));
    const distance = y - fold - 0.022 * Math.sin(12 * x + 19 * y);
    const main = falloff(distance / ribbonWidth);
    let wave = main;

    for (const pocket of pockets) {
      wave = Math.max(wave, 0.96 * glow(x, y, pocket.x, pocket.y, pocket.width, pocket.height));
    }

    const echo = 0.52 * falloff((distance - reflectionGap) / (ribbonWidth * 0.35));
    const field = clamp(Math.max(wave, echo) + 0.033 * texture * wave, 1);
    const highlight = falloff((field - 0.68) / 0.031) * (0.6 + 0.4 * Math.cos(angle));

    return colorize(field, rainbowPalette, 6 * highlight, 18 * highlight, 26 * highlight);
  };
}

function pastelVariation(random: () => number) {
  const centerX = -0.3 + random() * 1.6;
  const centerY = -0.22 + random() * 0.68;
  const angle = (random() - 0.5) * 2.5;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const aspect = 0.36 + random() * 0.67;
  const spacing = 10 + random() * 16;
  const depth = 0.28 + random() * 0.32;
  const phaseOffset = random() * Math.PI * 2;
  const warp = random() * 0.15;
  const lightX = 0.15 + random() * 0.7;

  return (x: number, y: number, texture: number): RGB => {
    const dx = x - centerX + warp * Math.sin(y * 7);
    const dy = y - centerY;
    const radius = Math.hypot((dx * cosine + dy * sine) * aspect, dy * cosine - dx * sine);
    const phase = spacing * radius + phaseOffset + 0.18 * texture;
    const bands = 0.57 + 0.43 * Math.cos(phase);
    const fade = Math.exp(-((Math.max(0, y - depth) / 0.24) ** 3));
    const highlight = (0.5 + 0.5 * Math.cos(2 * phase + 0.9)) ** 8 * fade;
    const haze = glow(x, y, lightX, depth, 0.62, 0.26);
    const field = bands * fade * (0.79 + 0.21 * haze);

    return colorize(
      field,
      pastelPalette,
      19 * highlight + 13 * haze,
      24 * highlight + 14 * haze,
      32 * highlight + 28 * haze,
    );
  };
}

const lightColors: readonly RGB[] = [
  [92, 61, 205],
  [59, 149, 76],
  [201, 71, 81],
  [39, 125, 189],
];

function edgeGlow(tint: RGB, random: () => number) {
  const sides = Array.from({ length: 4 }, (_, side) => ({ side, order: random() }))
    .toSorted((a, b) => a.order - b.order)
    .slice(0, 1 + Math.floor(random() * 3));
  const lights = sides.map(({ side }) => {
    const vertical = side < 2;
    const along = 0.08 + random() * 0.84;
    const edge = side % 2 === 0 ? -0.03 : 1.03;
    const depth = 0.12 + random() * 0.19;
    const spread = 0.26 + random() * 0.36;

    return {
      x: vertical ? edge : along,
      y: vertical ? along : edge,
      sx: vertical ? depth : spread,
      sy: vertical ? spread : depth,
      power: 0.55 + random() * 0.4,
    };
  });

  return (x: number, y: number, texture: number): RGB => {
    let field = 0;
    let reflection = 0;

    for (const light of lights) {
      field += light.power * glow(x, y, light.x, light.y, light.sx, light.sy);
      reflection += 0.2 * glow(x, y, light.x, light.y, light.sx * 0.47, light.sy * 0.76);
    }

    const amount = clamp(field * (1 + 0.2 * texture) + reflection, 1.2);

    return [
      base[0] + (tint[0] - base[0]) * amount + 34 * reflection,
      base[1] + (tint[1] - base[1]) * amount + 42 * reflection,
      base[2] + (tint[2] - base[2]) * amount + 52 * reflection,
    ];
  };
}

function streaks(tint: RGB, random: () => number) {
  const originX = 0.35 + random() * 0.3;
  const originY = 0.32 + random() * 0.28;
  const rotation = random() * 2 * Math.PI;
  const count = 6 + Math.floor(random() * 10);
  const rays = Array.from({ length: count }, (_, index) => {
    const angle = rotation + ((index + random() * 0.82) * 2 * Math.PI) / count;

    return {
      alongX: Math.cos(angle),
      alongY: Math.sin(angle),
      start: 0.18 + random() * 0.48,
      length: 0.18 + random() * 0.52,
      width: 0.009 + random() * 0.038,
      strength: 0.4 + random() * 0.6,
    };
  });
  const glints = Array.from({ length: 4 + Math.floor(random() * 8) }, () => ({
    x: random(),
    y: random(),
    radius: 0.002 + random() * 0.004,
    power: 0.22 + random() * 0.4,
  }));
  const ambient = edgeGlow(tint, random);

  const ramp: readonly RGB[] = [
    base,
    tint,
    [tint[0] * 1.26, tint[1] * 1.26, tint[2] * 1.26],
    [132, 170, 64],
    [55, 187, 126],
    [105, 137, 240],
    [183, 239, 246],
  ];

  return (x: number, y: number, texture: number): RGB => {
    const dx = x - originX;
    const dy = (y - originY) * 1.74;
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

    for (const { x: cx, y: cy, radius, power } of glints) {
      sparkle +=
        power *
        (glow(x, y, cx, cy, radius, radius * 0.57) +
          0.24 * glow(x, y, cx, cy, radius * 3, radius * 1.5));
    }

    const [ambientRed, ambientGreen, ambientBlue] = ambient(x, y, texture);
    const diffuse = bloom * 0.29 + sparkle;
    const chromatic = fringe * 0.15;
    const [red, green, blue] = colorize(clamp(beam * 1.06, 1), ramp, 0, 0, 0);
    const mix = clamp(beam * 2.25, 1);

    return [
      (ambientRed + diffuse * tint[0] + chromatic * 62) * (1 - mix) + red * mix,
      (ambientGreen + diffuse * tint[1] + chromatic * 119) * (1 - mix) + green * mix,
      (ambientBlue + diffuse * tint[2] + chromatic * 147) * (1 - mix) + blue * mix,
    ];
  };
}

type Preset = 'rainbow' | 'pastel' | 'edge' | 'streaks';

interface RenderOptions {
  width: number;
  height: number;
  seed: number;
  intensity: number;
  color: RGB | undefined;
}

function render(preset: Preset, { width, height, seed, intensity, color }: RenderOptions) {
  const pixels = Buffer.alloc(width * height * 3);
  let state = seed;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;

    return (state + 1) / 4294967297;
  };

  const structured = preset === 'edge' || preset === 'streaks';
  const colorIndex = structured ? Math.floor(random() * lightColors.length) : 0;
  const lightColor = color ?? lightColors[colorIndex] ?? [92, 61, 205];
  const sample = {
    rainbow: () => (seed === 2026 ? rainbow : rainbowVariation(random)),
    pastel: () => (seed === 2026 ? pastel : pastelVariation(random)),
    edge: () => edgeGlow(lightColor, random),
    streaks: () => streaks(lightColor, random),
  };
  const samplePixel = sample[preset]();
  const tint = structured ? undefined : color;
  const originalPalette = tint ? 0.35 : 1;
  const [tintRed, tintGreen, tintBlue] = (tint ?? [0, 0, 0]).map((value) => (value * 0.65) / 255);

  for (let row = 0; row < height; row++) {
    const y = row / height;

    for (let column = 0; column < width; column++) {
      const x = column / width;
      const texture =
        0.55 * Math.sin(x * 31 + y * 13) * Math.sin(y * 26 - x * 7) +
        0.45 * Math.sin(x * 74 - y * 47) * Math.sin(y * 58 + x * 18);
      const [red, green, blue] = samplePixel(x, y, texture);
      const noise = Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random());
      const grain = noise * 4.2 * (1.15 + (0.95 * Math.max(red, green, blue)) / 255);
      const offset = (row * width + column) * 3;
      const light = Math.max(0, red - base[0], green - base[1], blue - base[2]);

      pixels[offset] = clamp(
        base[0] + intensity * (originalPalette * (red - base[0]) + light * (tintRed ?? 0)) + grain,
        255,
      );
      pixels[offset + 1] = clamp(
        base[1] +
          intensity * (originalPalette * (green - base[1]) + light * (tintGreen ?? 0)) +
          grain,
        255,
      );
      pixels[offset + 2] = clamp(
        base[2] +
          intensity * (originalPalette * (blue - base[2]) + light * (tintBlue ?? 0)) +
          grain,
        255,
      );
    }
  }

  return pixels;
}

function readOptions(args: string[]) {
  const { positionals, values } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      seed: { type: 'string' },
      color: { type: 'string' },
      size: { type: 'string', default: '1080x1920' },
      intensity: { type: 'string', default: '1' },
    },
  });
  const [output] = positionals;
  const dimensions = /^([1-9]\d*)x([1-9]\d*)$/i.exec(values.size);
  const width = Number(dimensions?.[1]);
  const height = Number(dimensions?.[2]);
  const seed = values.seed === undefined ? randomInt(0x100000000) : Number(values.seed);
  const intensity = Number(values.intensity);
  const color = values.color?.replace(/^#/, '');

  if (!output || !output.toLowerCase().endsWith('.png') || positionals.length !== 1) {
    throw new Error('Give one PNG output path.');
  }

  if (!dimensions || width * height > 16_777_216) {
    throw new Error('--size must be WIDTHxHEIGHT with at most 16,777,216 pixels.');
  }

  if (
    (values.seed !== undefined && !/^\d+$/.test(values.seed)) ||
    !Number.isInteger(seed) ||
    seed < 0 ||
    seed > 0xffffffff
  ) {
    throw new Error('--seed must be an integer from 0 to 4294967295.');
  }

  if (!values.intensity.trim() || !Number.isFinite(intensity) || intensity < 0 || intensity > 2) {
    throw new Error('--intensity must be a number from 0 to 2.');
  }

  if (color !== undefined && !/^[0-9a-f]{6}$/i.test(color)) {
    throw new Error('--color must be a six-digit hex colour.');
  }

  let rgb: RGB | undefined;

  if (color !== undefined) {
    const channel = (index: number) => Number.parseInt(color.slice(index, index + 2), 16);
    rgb = [channel(0), channel(2), channel(4)];
  }

  return { output, width, height, seed, intensity, color: rgb };
}

export function renderBackground(
  preset: Preset,
  args = process.argv.slice(2),
  usage = `node render-${preset}.ts output.png`,
) {
  let options: ReturnType<typeof readOptions>;

  try {
    options = readOptions(args);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    console.error(
      `Usage: ${usage} [--seed INTEGER] [--color HEX] [--size WIDTHxHEIGHT] [--intensity NUMBER]`,
    );
    process.exit(1);
  }

  const { width, height, output, seed } = options;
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
      input: render(preset, options),
      stdio: ['pipe', 'ignore', 'inherit'],
    },
  );

  if (result.error || result.status !== 0) {
    console.error(result.error?.message ?? 'Could not encode PNG.');
    process.exit(1);
  }

  console.log(`Saved ${width} × ${height} PNG to ${output} (seed ${seed})`);
}
