// usage: node contrast.ts [contrast.json]
import { readFileSync } from 'node:fs';

export type RGB = [number, number, number];
type RGBA = [number, number, number, number];
type Color = string | { mix: string; over: string; alpha: number };
type Check = { name: string; color: string; surface: string; neighbors?: string[]; role: string };
type Spec = { themes: Record<string, Record<string, Color>>; checks: Check[] };

// min: ratio on the surface. apart: ratio against each neighbor. louder: must beat each neighbor on the surface.
export const roles: Record<string, { min: number; apart?: number; louder?: boolean }> = {
  text: { min: 4.5 }, // WCAG 1.4.3 AA
  'large-text': { min: 3 }, // 1.4.3 AA
  'text-aaa': { min: 7 }, // 1.4.6 AAA
  'large-text-aaa': { min: 4.5 }, // 1.4.6 AAA
  icon: { min: 3 }, // 1.4.11 AA
  link: { min: 4.5, apart: 3 }, // technique G183
  focus: { min: 3, apart: 3 }, // 1.4.11 AA, 2.4.13 AAA
  boundary: { min: 2 }, // house rule
  standout: { min: 3, louder: true }, // house rule
  distinct: { min: 0, apart: 1.3 }, // house rule, 1.4.1
};

// shortcut: clips out-of-gamut colours per channel, browsers reduce chroma instead. Fine for UI tokens.
const encode = (x: number) => {
  const v = Math.min(1, Math.max(0, x));

  return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
};

export const needsNeighbors = (role: string) => Boolean(roles[role]?.apart ?? roles[role]?.louder);

function oklch(l: number, c: number, h: number): RGB {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;

  return [
    encode(4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S),
    encode(-1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S),
    encode(-0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S),
  ];
}

const FORMATS =
  'Use oklch(l c h [/ a]), rgb(r g b [/ a]), rgba(r, g, b, a), #rgb, #rgba, #rrggbb or #rrggbbaa.';

// CSS reads `none` as 0 and an omitted alpha as 1. A percentage is a share of `full` (oklch chroma: 100% = 0.4).
function channel(s: string | undefined, scale = 1, full = 1) {
  if (s === undefined) {
    return 1;
  }

  if (s === 'none') {
    return 0;
  }

  if (s.endsWith('%')) {
    return (Number(s.slice(0, -1)) / 100) * full;
  }

  return Number(s.replace(/deg$/, '')) / scale;
}

function parseFunction(kind: string, inner: string): RGBA | undefined {
  const [body = '', alpha] = inner.split('/');
  const parts = body.trim().split(/[\s,]+/);
  const a = channel(alpha?.trim() ?? (parts.length === 4 ? parts.pop() : undefined));
  const [x, y, z] = parts;

  if (parts.length !== 3) {
    return undefined;
  }

  if (kind === 'oklch') {
    return [...oklch(channel(x), channel(y, 1, 0.4), channel(z)), a];
  }

  return [channel(x, 255), channel(y, 255), channel(z, 255), a];
}

export function parseAlpha(value: string): RGBA {
  const v = value.trim().toLowerCase();
  const [, kind, inner = ''] = v.match(/^(oklch|rgba?)\(\s*([^)]+)\)$/) ?? [];

  if (kind) {
    const rgba = parseFunction(kind, inner);

    if (rgba?.every(Number.isFinite)) {
      return rgba;
    }
  }

  let hex = v.replace(/^#/, '');

  if (/^[\da-f]{3,4}$/.test(hex)) {
    hex = hex.replaceAll(/./g, '$&$&');
  }

  if (/^[\da-f]{6}([\da-f]{2})?$/.test(hex)) {
    const byte = (i: number) => parseInt(hex.slice(i, i + 2) || 'ff', 16) / 255;

    return [byte(0), byte(2), byte(4), byte(6)];
  }

  throw new Error(`Cannot read color "${value}". ${FORMATS}`);
}

export const fade = ([r, g, b, a]: RGBA, alpha: number): RGBA => [r, g, b, a * alpha];

// Browsers composite alpha in gamma-encoded sRGB.
export const over = ([r, g, b, a]: RGBA, under: RGB): RGB => [
  r * a + under[0] * (1 - a),
  g * a + under[1] * (1 - a),
  b * a + under[2] * (1 - a),
];

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const luminance = ([r, g, b]: RGB) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

export const ratio = (a: RGB, b: RGB) => {
  const [la, lb] = [luminance(a), luminance(b)];

  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

// WCAG does not round (4.499 fails 4.5), so truncate.
export const fmt = (r: number) => (Math.floor(r * 100) / 100).toFixed(2);

function resolver(tokens: Record<string, Color>, theme: string) {
  const cache = new Map<string, RGBA>();

  function read(name: string, value: string): RGBA {
    if (name in tokens) {
      return parseAlpha(value);
    }

    try {
      return parseAlpha(value);
    } catch {
      throw new Error(`"${name}" is not a token in theme "${theme}", and not a color. ${FORMATS}`);
    }
  }

  function get(name: string): RGBA {
    const hit = cache.get(name);

    if (hit) {
      return hit;
    }

    const value = tokens[name] ?? name;
    const rgba: RGBA =
      typeof value === 'string'
        ? read(name, value)
        : [...over(fade(get(value.mix), value.alpha), solid(value.over)), 1];

    cache.set(name, rgba);

    return rgba;
  }

  function solid(name: string): RGB {
    const [r, g, b, a] = get(name);

    if (a < 1) {
      throw new Error(
        `"${name}" in theme "${theme}" is translucent. A surface must be opaque: use a mix token.`,
      );
    }

    return [r, g, b];
  }

  return { get, solid };
}

// Exit 1 when a check fails, 2 when the input is wrong.
export function exitWith(body: () => number): never {
  try {
    process.exit(body() > 0 ? 1 : 0);
  } catch (error) {
    console.error(`error: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(2);
  }
}

export function run(spec: Spec) {
  let failed = 0;

  for (const [theme, tokens] of Object.entries(spec.themes)) {
    const { get, solid } = resolver(tokens, theme);

    console.log(`\n## ${theme}`);

    for (const check of spec.checks) {
      const role = roles[check.role];

      if (!role) {
        throw new Error(
          `"${check.name}": unknown role "${check.role}". Use ${Object.keys(roles).join(', ')}.`,
        );
      }

      const surface = solid(check.surface);
      const color = over(get(check.color), surface);
      const onSurface = ratio(color, surface);
      const neighbors = check.neighbors ?? [];
      const notes: string[] = [];
      let ok = onSurface >= role.min;

      if (needsNeighbors(check.role) && !neighbors.length) {
        ok = false;
        notes.push(`role ${check.role} needs neighbors`);
      }

      for (const neighbor of neighbors) {
        const n = over(get(neighbor), surface);
        const gap = ratio(color, n);
        const neighborOnSurface = ratio(n, surface);

        if (role.louder && onSurface < neighborOnSurface) {
          ok = false;
          notes.push(`quieter than ${neighbor} (${fmt(neighborOnSurface)})`);
        }

        if (role.apart && gap < role.apart) {
          ok = false;
          notes.push(`too close to ${neighbor}: ${fmt(gap)} (need ${role.apart})`);
        } else {
          notes.push(`vs ${neighbor} ${fmt(gap)}`);
        }
      }

      if (!ok) {
        failed += 1;
      }

      console.log(
        `${ok ? 'pass' : 'FAIL'}  ${check.name.padEnd(28)} ${check.role.padEnd(14)} on ${check.surface} ${fmt(onSurface)} (need ${role.min || '-'})  ${notes.join(' · ')}`,
      );
    }
  }

  return failed;
}

if (import.meta.main) {
  exitWith(() => run(JSON.parse(readFileSync(process.argv[2] ?? 'contrast.json', 'utf8')) as Spec));
}
