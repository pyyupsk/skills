#!/usr/bin/env node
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

function oklch(l: number, c: number, h: number): RGB {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ];
  // shortcut: clips out-of-gamut colours per channel, browsers reduce chroma instead. Fine for UI tokens.
  return linear.map((x) => {
    const v = Math.min(1, Math.max(0, x));
    return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
  }) as RGB;
}

const num = (s: string | undefined, scale = 1) => (s === undefined ? 1 : s.endsWith('%') ? Number(s.slice(0, -1)) / 100 : Number(s) / scale);

export function parseAlpha(value: string): RGBA {
  const v = value.trim().toLowerCase();
  const fn = v.match(/^(oklch|rgba?)\(\s*([^)]+)\)$/);
  if (fn) {
    const [body, alpha] = fn[2]!.split('/');
    const parts = body!.trim().split(/[\s,]+/);
    const a = num(alpha?.trim() ?? (parts.length === 4 ? parts.pop() : undefined));
    if (fn[1] === 'oklch') {
      const [l, c, h] = parts;
      return [...oklch(num(l), Number(c), Number(h === 'none' ? 0 : h)), a] as RGBA;
    }
    return [...parts.map((p) => num(p, 255)), a] as RGBA;
  }
  let hex = v.replace(/^#/, '');
  if (/^[\da-f]{3,4}$/.test(hex)) hex = [...hex].map((ch) => ch + ch).join('');
  if (/^[\da-f]{6}([\da-f]{2})?$/.test(hex)) return [0, 2, 4, 6].map((i) => parseInt(hex.slice(i, i + 2) || 'ff', 16) / 255) as RGBA;
  throw new Error(`Cannot read color "${value}". Use oklch(l c h [/ a]), rgb(r g b [/ a]) or #rgb / #rrggbb[aa].`);
}

export const fade = (c: RGBA, alpha: number): RGBA => [c[0], c[1], c[2], c[3] * alpha];

// Browsers composite alpha in gamma-encoded sRGB.
export const over = (top: RGBA, under: RGB): RGB => top.slice(0, 3).map((v, i) => v * top[3] + under[i]! * (1 - top[3])) as RGB;

const luminance = (c: RGB) => {
  const [r, g, b] = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
export const ratio = (a: RGB, b: RGB) => {
  const [hi, lo] = [luminance(a), luminance(b)].toSorted((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};
// WCAG does not round: 4.499 fails 4.5. Truncate so the printed number never looks like a pass.
export const fmt = (r: number) => (Math.floor(r * 100) / 100).toFixed(2);

function resolver(tokens: Record<string, Color>, theme: string) {
  const cache = new Map<string, RGBA>();
  const get = (name: string): RGBA => {
    const hit = cache.get(name);
    if (hit) return hit;
    const value = tokens[name] ?? name;
    let rgba: RGBA;
    if (typeof value === 'string') {
      if (name in tokens) rgba = parseAlpha(value);
      else
        try {
          rgba = parseAlpha(value);
        } catch {
          throw new Error(`"${name}" is not a token in theme "${theme}" and not a color.`);
        }
    } else {
      rgba = [...over(fade(get(value.mix), value.alpha), solid(value.over)), 1] as RGBA;
    }
    cache.set(name, rgba);
    return rgba;
  };
  const solid = (name: string): RGB => {
    const c = get(name);
    if (c[3] < 1) throw new Error(`"${name}" in theme "${theme}" is translucent. A surface must be opaque: use a mix token.`);
    return c.slice(0, 3) as RGB;
  };
  return { get, solid };
}

if (import.meta.main) {
  const spec: Spec = JSON.parse(readFileSync(process.argv[2] ?? 'contrast.json', 'utf8'));
  let failed = 0;

  for (const [theme, tokens] of Object.entries(spec.themes)) {
    const { get, solid } = resolver(tokens, theme);
    console.log(`\n## ${theme}`);
    for (const check of spec.checks) {
      const role = roles[check.role];
      if (!role) throw new Error(`"${check.name}": unknown role "${check.role}". Use ${Object.keys(roles).join(', ')}.`);
      const surface = solid(check.surface);
      const color = over(get(check.color), surface);
      const onSurface = ratio(color, surface);
      const neighbors = check.neighbors ?? [];
      const notes: string[] = [];
      let ok = onSurface >= role.min;

      if (role.apart && !neighbors.length) {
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
        } else notes.push(`vs ${neighbor} ${fmt(gap)}`);
      }

      if (!ok) failed += 1;
      console.log(
        `${ok ? 'pass' : 'FAIL'}  ${check.name.padEnd(28)} ${check.role.padEnd(14)} on ${check.surface} ${fmt(onSurface)} (need ${role.min || '-'})  ${notes.join(' · ')}`,
      );
    }
  }

  process.exit(failed > 0 ? 1 : 0);
}
