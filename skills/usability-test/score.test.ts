import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  adjustedWald,
  compareRates,
  diffCI,
  fisher,
  geoMeanCI,
  meanCI,
  median,
  report,
  sus,
  susGrade,
  t95,
} from './score.ts';

const s = (user: string, group: string, success: boolean, susAns: number[]) => ({
  user,
  group,
  results: [{ task: 0, success, seconds: 30 }],
  sus: susAns,
});

const close = (actual: number, expected: number, digits: number) =>
  assert.ok(
    Math.abs(actual - expected) < 10 ** -digits / 2,
    `${actual} is not ${expected} to ${digits} digits`,
  );

test('adjusted wald matches MeasuringU 4 of 5 example (36%-98%)', () => {
  const [lo, hi] = adjustedWald(4, 5);

  assert.equal(Math.round(lo * 100), 36);
  assert.equal(Math.round(hi * 100), 98);
});

test('sus scoring', () => {
  assert.equal(sus([3, 3, 3, 3, 3, 3, 3, 3, 3, 3]), 50);
  assert.equal(sus([5, 1, 5, 1, 5, 1, 5, 1, 5, 1]), 100);
  assert.throws(() => sus([5, 1]));
});

test('median', () => {
  assert.equal(median([30, 10, 20]), 20);
  assert.equal(median([10, 20]), 15);
  assert.equal(median([]), null);
});

test('report flags low SEQ and failed-but-easy', () => {
  const text = report({
    tasks: ['Find tonight episode'],
    sessions: [
      { user: 'p1', results: [{ task: 0, success: true, seconds: 20, seq: 4 }] },
      { user: 'p2', results: [{ task: 0, success: false, seq: 6, stuck: 'missed day tabs' }] },
    ],
  });

  assert.ok(text.includes('success 1/2'));
  assert.ok(text.includes('ask why: p1'));
  assert.ok(text.includes('failed but rated easy: p2'));
  assert.ok(text.includes('stuck: p2: missed day tabs'));
});

test('sus grade uses the Sauro-Lewis curved scale', () => {
  assert.equal(susGrade(68), 'C');
  assert.equal(susGrade(84.1), 'A+');
  assert.equal(susGrade(51.7), 'D');
  assert.equal(susGrade(51.6), 'F');
});

test('t critical values', () => {
  assert.equal(t95(1), 12.706);
  assert.equal(t95(9), 2.262);
  close(t95(40), 2.021, 3);
  close(t95(120), 1.98, 3);
});

test('mean CI uses t', () => {
  const m = meanCI([50, 70, 90]);

  assert.equal(m.mean, 70);
  close(m.hi - m.mean, (4.303 * 20) / Math.sqrt(3), 6);
  assert.ok(Number.isNaN(meanCI([60]).lo));
});

test('geometric mean of task times', () => {
  const g = geoMeanCI([10, 100]);

  close(g.mean, Math.sqrt(1000), 6);
  assert.ok(g.lo < g.mean);
  assert.ok(g.hi > g.mean);
});

test('N-1 two-proportion matches MeasuringU example (100/5000 vs 70/4800, p about .04)', () => {
  const r = compareRates(100, 5000, 70, 4800);

  assert.equal(r.test, 'N-1 two-proportion');
  close(r.p, 0.04, 2);
});

test('Fisher exact for tiny samples', () => {
  close(fisher(3, 4, 1, 4), 0.4857, 4); // tea tasting table
  assert.equal(compareRates(5, 5, 0, 5).test, 'N-1 two-proportion');
  assert.equal(compareRates(1, 2, 0, 2).test, 'Fisher exact');
  assert.equal(compareRates(5, 5, 5, 5).p, 1);
});

test('welch difference CI', () => {
  const [lo, hi] = diffCI([80, 85, 90], [50, 55, 60]);

  assert.ok(lo > 0);
  close((lo + hi) / 2, 30, 6);
});

test('report compares two groups', () => {
  const good = [5, 1, 5, 1, 5, 1, 5, 1, 5, 1];
  const bad = [2, 4, 2, 4, 2, 4, 2, 4, 2, 4];
  const text = report({
    tasks: ['Pay a bill'],
    sessions: [
      s('p1', 'A', true, good),
      s('p2', 'A', true, good),
      s('p3', 'A', true, [4, 2, 4, 2, 4, 2, 4, 2, 4, 2]),
      s('p4', 'B', false, bad),
      s('p5', 'B', false, bad),
      s('p6', 'B', true, [3, 3, 3, 3, 3, 3, 3, 3, 3, 3]),
    ],
  });

  assert.ok(text.includes('A 3/3 vs B 1/3'));
  assert.ok(text.includes('geometric mean 30s'));
  assert.ok(text.includes('SUS A '));
  assert.match(text, /grade [A-F]/);
});
