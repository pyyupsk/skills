// usage: node palette.ts <image> [count=3]
import { execFileSync } from 'node:child_process';

type RGB = [number, number, number];

const L_MIN = 0.45;
const L_MAX = 0.75;
const C_MIN = 0.08;
const MIN_DIST = 0.12; // OKLab distance: below this, two fields read as one blob
const SIZE = 240;

const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const clamp = (v: number) => Math.min(1, Math.max(0, v));

export function oklab([r8, g8, b8]: RGB): RGB {
  const [r, g, b] = [toLin(r8 / 255), toLin(g8 / 255), toLin(b8 / 255)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function fromOklab(L: number, a: number, b: number): RGB {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;

  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

// Clamp lightness and raise chroma, then cut chroma back until the colour fits in sRGB.
export function lift(rgb: RGB): RGB {
  const [L, a, b] = oklab(rgb);
  const h = Math.atan2(b, a);
  const L2 = Math.min(Math.max(L, L_MIN), L_MAX);

  for (let C = Math.max(Math.hypot(a, b), C_MIN); ; C -= 0.005) {
    const lin = fromOklab(L2, C * Math.cos(h), C * Math.sin(h));

    if (lin.every((v) => v >= -1e-4 && v <= 1 + 1e-4) || C < 1e-3) {
      const [r, g, bl] = lin.map((v) => Math.round(clamp(toSrgb(clamp(v))) * 255));

      return [r ?? 0, g ?? 0, bl ?? 0];
    }
  }
}

const hex = (c: RGB) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;

function oklchText(rgb: RGB) {
  const [L, a, b] = oklab(rgb);
  const h = ((((Math.atan2(b, a) * 180) / Math.PI) % 360) + 360) % 360;

  return `oklch(${L.toFixed(2)} ${Math.hypot(a, b).toFixed(3)} ${h.toFixed(0)})`;
}

// HLS lightness and saturation, as Python's colorsys gives them.
function hls([r8, g8, b8]: RGB) {
  const max = Math.max(r8, g8, b8) / 255;
  const min = Math.min(r8, g8, b8) / 255;
  const l = (max + min) / 2;

  if (max === min) {
    return { l, s: 0 };
  }

  return { l, s: (max - min) / (l <= 0.5 ? max + min : 2 - max - min) };
}

type Swatch = { rgb: RGB; count: number };
type Box = { colors: Swatch[]; count: number; left?: Box; right?: Box };

// Pillow's median cut (libImaging/Quant.c), so the picks match the Python version this replaced:
// split the box with the most pixels, across its widest channel weighted by luminance, at the pixel median,
// never between two colours with the same value on that channel.
function split(box: Box): [Box, Box] {
  const range = [0, 1, 2].map((k) => {
    const v = box.colors.map((c) => c.rgb[k] ?? 0);

    return (Math.max(...v) - Math.min(...v)) * ([77, 150, 29][k] ?? 0);
  });
  const axis = range.indexOf(Math.max(...range));
  const value = (c: Swatch) => c.rgb[axis] ?? 0;
  const sorted = box.colors.toSorted((a, b) => value(b) - value(a));
  let cut = 0;

  for (let seen = 0; cut < sorted.length && seen * 2 <= box.count; cut++) {
    seen += sorted[cut]?.count ?? 0;
  }

  const edge = value(sorted[cut - 1] as Swatch);
  const end = sorted.findIndex((c, i) => i >= cut && value(c) !== edge);

  cut = end < 0 ? sorted.length : end;

  if (cut === sorted.length) {
    const low = value(sorted.at(-1) as Swatch);

    cut = sorted.findIndex((c) => value(c) === low);
  }

  const make = (colors: Swatch[]): Box => ({
    colors,
    count: colors.reduce((n, c) => n + c.count, 0),
  });

  return [make(sorted.slice(0, cut)), make(sorted.slice(cut))];
}

export function medianCut(pixels: RGB[], count: number) {
  const seen = new Map<number, Swatch>();

  for (const rgb of pixels) {
    const key = (rgb[0] << 16) | (rgb[1] << 8) | rgb[2];
    const hit = seen.get(key);

    if (hit) {
      hit.count++;
    } else {
      seen.set(key, { rgb, count: 1 });
    }
  }

  const root: Box = { colors: [...seen.values()], count: pixels.length };
  const open = [root];
  const single = (b: Box) => b.colors.length === 1;

  for (let n = 1; n < count; n++) {
    open.sort((a, b) => a.count - b.count);
    let box = open.pop();

    while (box && single(box)) {
      box = open.pop();
    }

    if (!box) {
      break;
    }

    [box.left, box.right] = split(box);
    open.push(box.left, box.right);
  }

  const leaves: Box[] = [];
  const walk = (b: Box): void => {
    if (b.left && b.right) {
      walk(b.left);
      walk(b.right);
    } else {
      leaves.push(b);
    }
  };

  walk(root);

  const palette = leaves.map(
    (b) =>
      [0, 1, 2].map((k) =>
        Math.floor(0.5 + b.colors.reduce((sum, c) => sum + (c.rgb[k] ?? 0) * c.count, 0) / b.count),
      ) as RGB,
  );
  const counts = palette.map(() => 0);
  const dist = (a: RGB, b: RGB) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

  // every pixel maps to its nearest palette colour, its own box first on a tie
  leaves.forEach((box, own) => {
    for (const c of box.colors) {
      let best = own;

      palette.forEach((p, i) => {
        if (dist(p, c.rgb) < dist(palette[best] as RGB, c.rgb)) {
          best = i;
        }
      });

      counts[best] = (counts[best] ?? 0) + c.count;
    }
  });

  return palette
    .map((rgb, i) => ({ rgb, count: counts[i] ?? 0, i }))
    .toSorted((a, b) => b.count - a.count || b.i - a.i);
}

// ffmpeg reads any image format. PAM carries its own size, so no ffprobe.
function readPixels(file: string): RGB[] {
  const fit = `scale='min(${SIZE},iw)':'min(${SIZE},ih)':force_original_aspect_ratio=decrease:flags=area`;
  const out = execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-i',
      file,
      '-frames:v',
      '1',
      '-vf',
      fit,
      '-pix_fmt',
      'rgba',
      '-c:v',
      'pam',
      '-f',
      'image2pipe',
      '-',
    ],
    { maxBuffer: 1 << 28 },
  );
  const px = out.subarray(out.indexOf('ENDHDR\n') + 7);
  const pixels: RGB[] = [];

  for (let i = 0; i + 3 < px.length; i += 4) {
    const [r = 0, g = 0, b = 0, a = 0] = px.subarray(i, i + 4);
    const { l, s } = hls([r, g, b]);

    // skip a transparent logo background, paper, ink and greys
    if (a >= 128 && l > 0.12 && l < 0.9 && s > 0.25) {
      pixels.push([r, g, b]);
    }
  }

  return pixels;
}

export function pick(pixels: RGB[], count: number) {
  const out: { rgb: RGB; raw: RGB }[] = [];

  for (const { rgb: raw } of medianCut(pixels, count * 3)) {
    const rgb = lift(raw);
    const lab = oklab(rgb);

    if (out.every((o) => Math.hypot(...oklab(o.rgb).map((v, k) => v - (lab[k] ?? 0))) > MIN_DIST)) {
      out.push({ rgb, raw });
    }

    if (out.length === count) {
      break;
    }
  }

  return out;
}

if (import.meta.main) {
  const [file, n = '3'] = process.argv.slice(2);

  if (!file) {
    console.error('usage: node palette.ts <image> [count=3]');
    process.exit(1);
  }

  const count = Number(n);
  const pixels = readPixels(file);

  if (!pixels.length) {
    console.error('no saturated colour in the image: pick the colours by hand');
    process.exit(1);
  }

  const out = pick(pixels, count);

  console.log(out.map((o) => hex(o.rgb)).join(' '));

  for (const { rgb, raw } of out) {
    const note = hex(rgb) === hex(raw) ? '' : `  lifted from ${hex(raw)}`;

    console.log(`${hex(rgb)}  ${oklchText(rgb)}${note}`);
  }

  if (out.length < count) {
    console.error(
      `only ${out.length} distinct colours: add the rest by hand, apart in hue or lightness`,
    );
  }
}
