import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const USAGE = `node board.ts --mark mark.svg --out board.png [options]

  --mark <svg>           the mark, on a light surface (required)
  --out <png>            where to write the board (required)
  --small <svg>          a simpler cut for 32 px and below (default: --mark)
  --dark <svg>           the mark for a dark surface (default: --mark)
  --small-dark <svg>     the small cut for a dark surface (default: --dark, or --small)
  --mono <svg>           the one-color mark (default: --mark)
  --wordmark <svg>       the name, for the header row
  --wordmark-dark <svg>  the name for a dark header (default: --wordmark)
  --shelf <folder>       SVG files of competitors and nearby tools
  --light-bg, --dark-bg  surface colors (default #ffffff and #0d1117)`;

const WIDTH = 1200;
const SHELF_COLUMNS = 12;

export type Board = {
  mark: string;
  small: string;
  dark: string;
  smallDark: string;
  mono: string;
  wordmark?: string;
  wordmarkDark?: string;
  shelf: string[];
  lightBg: string;
  darkBg: string;
};

/** Puts the mark in the middle of its neighbors, so the eye has to find it. */
export function placeOnShelf(neighbors: string[], mark: string): string[] {
  const middle = Math.floor(neighbors.length / 2);

  return [...neighbors.slice(0, middle), mark, ...neighbors.slice(middle)];
}

export function escape(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
}

function toUri(data: string | Buffer, type: string): string {
  return `data:${type};base64,${Buffer.from(data).toString('base64')}`;
}

function image(svg: string, x: number, y: number, width: number, height = width): string {
  return `<image href="${toUri(svg, 'image/svg+xml')}" x="${x}" y="${y}" width="${width}" height="${height}"/>`;
}

function render(svg: string, args: string[]): Buffer {
  const result = spawnSync('rsvg-convert', args, { input: svg, maxBuffer: 1 << 28 });

  if (result.error) {
    throw new Error('rsvg-convert is not on the PATH. Install librsvg.');
  }

  if (result.status !== 0) {
    throw new Error(result.stderr.toString());
  }

  return result.stdout;
}

/** The real pixels of the mark at a small size, enlarged without smoothing. */
function pixels(svg: string, size: number, x: number, y: number, shown: number): string {
  const png = render(svg, ['-w', String(size), '-h', String(size)]);

  return `<image href="${toUri(png, 'image/png')}" x="${x}" y="${y}" width="${shown}" height="${shown}" style="image-rendering:pixelated"/>`;
}

function text(value: string, x: number, y: number, color: string, size = 15): string {
  return `<text x="${x}" y="${y}" fill="${color}" font-family="sans-serif" font-size="${size}">${escape(value)}</text>`;
}

function rect(x: number, y: number, width: number, height: number, fill: string, rx = 0): string {
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${rx}" fill="${fill}"/>`;
}

export function drawBoard(board: Board): string {
  const parts: string[] = [];
  const themes = [
    {
      bg: board.lightBg,
      ink: '#1f2328',
      mark: board.mark,
      small: board.small,
      name: board.wordmark,
    },
    {
      bg: board.darkBg,
      ink: '#e6edf3',
      mark: board.dark,
      small: board.smallDark,
      name: board.wordmarkDark,
    },
  ];

  for (const [index, theme] of themes.entries()) {
    const x = (index * WIDTH) / 2;
    parts.push(rect(x, 0, WIDTH / 2, 470, theme.bg));
    parts.push(image(theme.mark, x + 30, 30, 200));
    let left = x + 260;

    for (const size of [48, 32, 24, 16]) {
      parts.push(image(size > 32 ? theme.mark : theme.small, left, 40, size));
      parts.push(text(String(size), left, 115, theme.ink, 12));
      left += size + 26;
    }

    parts.push(
      pixels(theme.small, 16, x + 260, 135, 96),
      pixels(theme.small, 24, x + 376, 135, 96),
    );
    parts.push(text('16 and 24 px, enlarged', x + 260, 252, theme.ink, 12));

    // A site header, then a browser tab. Both are the sizes that people really see.
    parts.push(rect(x + 30, 290, 540, 56, `${theme.ink}14`, 8));

    if (theme.name) {
      parts.push(
        `<svg x="${x + 46}" y="304" width="150" height="28">${fit(theme.name, 150, 28)}</svg>`,
      );
    } else {
      parts.push(image(theme.small, x + 46, 304, 28));
    }

    for (const [i, item] of ['Docs', 'Examples', 'GitHub'].entries()) {
      parts.push(text(item, x + 330 + i * 80, 323, theme.ink, 14));
    }

    parts.push(
      rect(x + 30, 370, 220, 36, `${theme.ink}14`, 8),
      image(theme.small, x + 42, 380, 16),
    );
    parts.push(text('Getting started', x + 68, 393, theme.ink, 13));
    parts.push(`<circle cx="${x + 310}" cy="395" r="30" fill="${theme.ink}14"/>`);
    parts.push(image(theme.mark, x + 290, 375, 40));
  }

  const shelf = placeOnShelf(board.shelf, board.mono);
  const rows = board.shelf.length ? Math.ceil(shelf.length / SHELF_COLUMNS) : 0;
  const height = 470 + (rows ? 50 + rows * 92 : 0);

  if (rows) {
    parts.push(rect(0, 470, WIDTH, height - 470, '#ffffff'));
    parts.push(
      text(
        'Shelf, one color. Find the mark in two seconds, then ask which neighbor it looks like.',
        30,
        502,
        '#1f2328',
      ),
    );

    for (const [i, svg] of shelf.entries()) {
      parts.push(
        image(svg, 38 + (i % SHELF_COLUMNS) * 96, 524 + Math.floor(i / SHELF_COLUMNS) * 92, 60),
      );
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${height}">${parts.join('')}</svg>`;
}

function fit(svg: string, width: number, height: number): string {
  return `<image href="${toUri(svg, 'image/svg+xml')}" width="${width}" height="${height}" preserveAspectRatio="xMinYMid meet"/>`;
}

function read(file: string): string {
  return readFileSync(file, 'utf8');
}

function optional(file?: string): string | undefined {
  return file ? read(file) : undefined;
}

function main(): void {
  const { values } = parseArgs({
    options: {
      mark: { type: 'string' },
      out: { type: 'string' },
      small: { type: 'string' },
      dark: { type: 'string' },
      'small-dark': { type: 'string' },
      mono: { type: 'string' },
      wordmark: { type: 'string' },
      'wordmark-dark': { type: 'string' },
      shelf: { type: 'string' },
      'light-bg': { type: 'string', default: '#ffffff' },
      'dark-bg': { type: 'string', default: '#0d1117' },
    },
  });

  if (!values.mark || !values.out) {
    throw new Error(USAGE);
  }

  const mark = read(values.mark);
  const small = optional(values.small) ?? mark;
  const dark = optional(values.dark) ?? mark;
  const wordmark = optional(values.wordmark);
  const folder = values.shelf;
  const shelf = folder
    ? readdirSync(folder)
        .filter((file) => file.endsWith('.svg'))
        .toSorted()
        .map((file) => read(path.join(folder, file)))
    : [];
  const board = drawBoard({
    mark,
    small,
    dark,
    smallDark: optional(values['small-dark']) ?? (values.dark ? dark : small),
    mono: optional(values.mono) ?? mark,
    wordmark,
    wordmarkDark: optional(values['wordmark-dark']) ?? wordmark,
    shelf,
    lightBg: values['light-bg'],
    darkBg: values['dark-bg'],
  });
  writeFileSync(values.out, render(board, ['-w', String(WIDTH)]));
  console.log(values.out);
}

if (import.meta.main) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 2;
  }
}
