import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { collisions, filter, hit, misses, mix, put, RATE, spoken, type Stereo } from './sound.ts';

const tone = (seconds: number, hz: number, loud: (t: number) => number): Stereo => {
  const side = Float32Array.from(
    { length: seconds * RATE },
    (_, i) => Math.sin((2 * Math.PI * hz * i) / RATE) * loud(i / RATE),
  );

  return [side, side.slice()];
};
const rms = (a: Stereo, from: number, to: number) => {
  const part = a[0].slice(from * RATE, to * RATE);

  return Math.sqrt(part.reduce((sum, v) => sum + v * v, 0) / part.length);
};
const talk = (t: number) => Number(t < 1 || (t > 1.15 && t < 2) || t > 2.8);
const near = (value: number, target: number, by: number) =>
  assert.ok(Math.abs(value - target) <= by, `${value} is not within ${by} of ${target}`);

test('the loudest moment of a sound lands on its place, not the start of the file', () => {
  const late = tone(1, 500, (t) => Math.exp(-(((t - 0.6) / 0.02) ** 2)));
  const film: Stereo = [new Float32Array(3 * RATE), new Float32Array(3 * RATE)];

  put(film, late, 2 * RATE, hit(late));
  near(hit(film) / RATE, 2, 0.01);
});

test('a sound that starts before the film is cut, not moved', () => {
  const film: Stereo = [new Float32Array(RATE), new Float32Array(RATE)];

  put(
    film,
    tone(1, 500, () => 1),
    0,
    RATE / 2,
  );
  near(rms(film, 0, 0.4), Math.SQRT1_2, 0.01);
  assert.equal(rms(film, 0.6, 1), 0);
});

test('filters keep one side of the spectrum', () => {
  const bright = tone(0.5, 8000, () => 1);

  assert.ok(rms(filter(bright, 'low', 1000), 0.1, 0.5) < 0.02);
  near(rms(filter(bright, 'high', 1000), 0.1, 0.5), Math.SQRT1_2, 0.02);
});

test('a take is split at its pauses, and short gaps stay inside a line', () => {
  const parts = spoken(tone(3.5, 200, talk));

  assert.equal(parts.length, 2);
  near(parts[0]?.[1] ?? 0, 2.13, 0.04);
  near(parts[1]?.[0] ?? 0, 2.75, 0.04);
});

test('lines that run into each other are reported', () => {
  assert.equal(
    collisions([
      [0, 2, 0],
      [3, 4, 2.5],
    ]).length,
    0,
  );
  assert.match(
    collisions([
      [0, 2, 1],
      [3, 4, 2.5],
    ])[0] ?? '',
    /starts at 2.5 s.*ends at 3.00 s/u,
  );
});

test('a mix that misses its loudness or its peak is reported', () => {
  assert.deepEqual(misses({ lufs: -14.4, peak: -1.2 }), []);
  assert.match(misses({ lufs: -16.9, peak: -1.4 })[0] ?? '', /-16.9 LUFS.*-14/u);
  assert.match(misses({ lufs: -14, peak: -0.4 })[0] ?? '', /-0.4 dB.*-1/u);
});

const noFfmpeg = spawnSync('ffmpeg', ['-version']).status !== 0 && 'needs ffmpeg';

test('a film gets its cues, its hush, its voice and its loudness', { skip: noFfmpeg }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'sound-'));
  const make = (name: string, source: string) =>
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', source, join(dir, name)]);

  try {
    make('click.wav', 'sine=1200:d=0.08');
    make('hum.wav', 'sine=110:d=2');
    make('take.wav', "aevalsrc='0.3*sin(2*PI*300*t)*lt(mod(t,2),1)':d=4");

    const film = {
      frames: 240,
      sounds: '.',
      out: 'film.wav',
      cues: [
        { at: 30, sound: 'click', db: 0 },
        { at: 120, sound: 'click', db: 6 },
      ],
      beds: [{ sound: 'hum', db: -10 }],
      hush: [[105, 119]],
      voice: {
        take: 'take.wav',
        lines: [
          [0, 1, 5],
          [2, 3, 6.5],
        ],
      },
    };
    const write = (value: unknown) => writeFileSync(join(dir, 'sound.json'), JSON.stringify(value));

    write(film);

    const { out, lufs, peak, warnings } = mix(join(dir, 'sound.json'));
    const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', out, '-f', 'f32le', '-ac', '1', '-'], {
      maxBuffer: 1 << 26,
    });
    const side = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
    const made: Stereo = [side, side];

    near(side.length / RATE, 8, 0.01);
    near(lufs, -14, 0.5);
    assert.ok(peak <= -1);
    assert.deepEqual(warnings, []);
    assert.ok(rms(made, 3.7, 3.9) < rms(made, 2.5, 3) / 5, 'the hush is not quiet');
    assert.ok(rms(made, 4, 4.08) > rms(made, 2.5, 3), 'the second click is missing');
    assert.ok(rms(made, 5.2, 5.8) > rms(made, 6.15, 6.4) * 2, 'the voice is not over the bed');

    write({ ...film, cues: [{ at: 1, sound: 'boom', db: 0 }] });
    assert.throws(() => mix(join(dir, 'sound.json')), /frame 1: no file for "boom"/u);
  } finally {
    rmSync(dir, { recursive: true });
  }
});
