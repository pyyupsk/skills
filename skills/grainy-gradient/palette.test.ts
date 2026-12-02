import assert from 'node:assert/strict';
import { test } from 'node:test';

import { lift, medianCut, oklab, pick } from './palette.ts';

test('OKLab matches the reference values', () => {
  const [L, a, b] = oklab([255, 255, 255]);

  assert.ok(Math.abs(L - 1) < 1e-4 && Math.abs(a) < 1e-4 && Math.abs(b) < 1e-4);
  assert.ok(Math.abs(oklab([255, 0, 0])[0] - 0.628) < 1e-3);
});

test('lift raises a muddy colour into the readable range and keeps a good one', () => {
  const [L, a, b] = oklab(lift([40, 30, 20]));

  assert.ok(L >= 0.44 && L <= 0.76, `lightness ${L}`);
  assert.ok(Math.hypot(a, b) >= 0.07, `chroma ${Math.hypot(a, b)}`);
  assert.deepEqual(lift([60, 143, 211]), [60, 143, 211]);
});

test('median cut ranks colours by how many pixels they cover', () => {
  const pixels = [
    ...Array.from({ length: 60 }, () => [200, 40, 40] as [number, number, number]),
    ...Array.from({ length: 30 }, () => [40, 40, 200] as [number, number, number]),
    ...Array.from({ length: 10 }, () => [40, 200, 40] as [number, number, number]),
  ];

  assert.deepEqual(
    medianCut(pixels, 3).map((c) => [c.rgb, c.count]),
    [
      [[200, 40, 40], 60],
      [[40, 40, 200], 30],
      [[40, 200, 40], 10],
    ],
  );
});

test('pick drops a colour too close to one already picked', () => {
  const pixels = [
    ...Array.from({ length: 50 }, () => [60, 143, 211] as [number, number, number]),
    ...Array.from({ length: 40 }, () => [62, 145, 213] as [number, number, number]),
    ...Array.from({ length: 30 }, () => [224, 176, 122] as [number, number, number]),
  ];

  assert.equal(pick(pixels, 3).length, 2);
});
