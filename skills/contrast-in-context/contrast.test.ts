import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { fmt, over, parseAlpha, ratio, run, type RGB } from './contrast.ts';
import { boxRegion, parseText } from './image.ts';

const rgb = (color: string): RGB => over(parseAlpha(color), [1, 1, 1]);

test('WCAG ratio matches published values', () => {
  assert.equal(fmt(ratio([1, 1, 1], [0, 0, 0])), '21.00');
  assert.equal(fmt(ratio(rgb('#767676'), [1, 1, 1])), '4.54');
});

test('the printed ratio is truncated, so it never rounds up to a pass', () => {
  assert.equal(fmt(4.4999), '4.49');
});

test('alpha composites over the surface', () => {
  assert.deepEqual(over(parseAlpha('rgb(0 0 0 / 50%)'), [1, 1, 1]), [0.5, 0.5, 0.5]);
  assert.deepEqual(over(parseAlpha('#0000'), [1, 1, 1]), [1, 1, 1]);
});

test('every color format reads the same color', () => {
  assert.deepEqual(parseAlpha('#abc'), parseAlpha('#aabbcc'));
  assert.deepEqual(parseAlpha('rgb(255 0 0)'), parseAlpha('#f00'));
  assert.deepEqual(parseAlpha('rgba(255, 0, 0, 0.5)'), parseAlpha('rgb(255 0 0 / 50%)'));
  assert.deepEqual(parseAlpha('oklch(0.6 none 120)'), parseAlpha('oklch(0.6 0 120)'));
  assert.deepEqual(parseAlpha('oklch(0.6 0.1 120deg)'), parseAlpha('oklch(60% 25% 120)'));
});

test('an unreadable color throws instead of measuring NaN', () => {
  assert.throws(() => parseAlpha('oklch(0.5 0.1)'), /Cannot read color/);
  assert.throws(() => parseAlpha('rgb(1 2 x)'), /Cannot read color/);
  assert.throws(() => parseAlpha('blue'), /Cannot read color/);
});

test('a role that needs neighbors fails without them', () => {
  const spec = {
    themes: { light: { bg: '#ffffff', ink: '#000000' } },
    checks: [{ name: 'Badge', color: 'ink', surface: 'bg', role: 'standout' }],
  };

  assert.equal(run(spec), 1);
});

test('bad input exits 2, not 1 like a failed check', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'contrast-'));
  const file = path.join(dir, 'spec.json');

  writeFileSync(
    file,
    JSON.stringify({
      themes: { t: { bg: '#fff' } },
      checks: [{ name: 'x', color: 'nope', surface: 'bg', role: 'text' }],
    }),
  );

  const result = spawnSync(
    process.execPath,
    [fileURLToPath(new URL('contrast.ts', import.meta.url)), file],
    { encoding: 'utf8' },
  );

  rmSync(dir, { recursive: true });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /"nope" is not a token/);
});

test('a box with every number at 1 or less is a fraction of the image', () => {
  const img = { w: 100, h: 50, px: Buffer.alloc(0) };

  assert.equal(boxRegion(img, '0,0,0.5,1', 0).idx.length, 50 * 50);
  assert.equal(boxRegion(img, '0,0,10,2', 0).idx.length, 20);
  assert.throws(() => boxRegion(img, '0,0,1', 0), /give x0,y0,x1,y1/);
});

test('text alpha must be between 0 and 1', () => {
  assert.equal(parseText('note=#ffffff@0.5').rgba[3], 0.5);
  assert.throws(() => parseText('note=#ffffff@2'), /alpha must be between 0 and 1/);
});
