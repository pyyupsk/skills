// Mixes the sound effects and the voice-over of a film.
//   node sound.ts pauses take.wav     the spoken parts of a take, in seconds
//   node sound.ts mix sound.json      see references/sound-and-voice.md for the file
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export const RATE = 48_000;
/** Loudest 50 ms of a sound at 0 dB in a cue, so one number means the same for every file. */
const LEVEL = 0.1;

export type Stereo = [Float32Array, Float32Array];
type Cue = {
  at: number;
  sound: string;
  db: number;
  speed?: number;
  pan?: number;
  low?: number;
  high?: number;
  room?: number;
  until?: number;
};
type Bed = { sound: string; db: number; low?: number; on?: [number, number][] };
type Film = {
  fps?: number;
  frames: number;
  sounds: string;
  out: string;
  cues: Cue[];
  beds?: Bed[];
  hush?: [number, number][];
  voice?: {
    take: string;
    lines: [from: number, to: number, at: number][];
    above?: number;
    duck?: number;
  };
};

const usage = 'usage: node sound.ts pauses <take.wav> | node sound.ts mix <sound.json>';
const gain = (db: number) => 10 ** (db / 20);
const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v));
const silence = (n: number): Stereo => [new Float32Array(n), new Float32Array(n)];
const each = (a: Stereo, f: (side: Float32Array, c: number) => Float32Array): Stereo => [
  f(a[0], 0),
  f(a[1], 1),
];

/** Mean square of every window of `size` samples, one per `size / 4`. */
function power(a: Stereo, size: number) {
  const step = Math.max(1, size >> 2);
  const out: number[] = [];

  for (let s = 0; s < Math.max(1, a[0].length - size + step); s += step) {
    let sum = 0;

    for (let i = s; i < Math.min(s + size, a[0].length); i++) {
      sum += (a[0][i] ?? 0) ** 2 + (a[1][i] ?? 0) ** 2;
    }

    out.push(sum / size / 2);
  }

  return { step, out };
}

/** The sample where the sound is loudest. */
export function hit(a: Stereo) {
  const { step, out } = power(a, 480);

  return out.indexOf(Math.max(...out)) * step + 240;
}

/** Loudness of the parts that are not silent. */
function level(a: Stereo) {
  const { out } = power(a, 4800);
  const top = Math.max(...out);
  const loud = out.filter((v) => v > top * 0.01);

  return Math.sqrt(loud.reduce((sum, v) => sum + v, 0) / Math.max(1, loud.length));
}

/** Second-order Butterworth filter. */
export function filter(a: Stereo, kind: 'low' | 'high', hz: number): Stereo {
  const w = (2 * Math.PI * hz) / RATE;
  const alpha = Math.sin(w) / Math.SQRT2;
  const cos = Math.cos(w);
  const edge = kind === 'low' ? 1 - cos : 1 + cos;
  const [b0, b1, a0] = [edge / 2, kind === 'low' ? edge : -edge, 1 + alpha];

  return each(a, (x) => {
    const y = new Float32Array(x.length);
    let [x1, x2, y1, y2] = [0, 0, 0, 0];

    for (let i = 0; i < x.length; i++) {
      const v = x[i] ?? 0;
      const o = (b0 * v + b1 * x1 + b0 * x2 + 2 * cos * y1 - (1 - alpha) * y2) / a0;

      [x2, x1, y2, y1] = [x1, v, y1, o];
      y[i] = o;
    }

    return y;
  });
}

const atSpeed = (a: Stereo, speed: number): Stereo =>
  speed === 1
    ? a
    : each(a, (x) =>
        Float32Array.from({ length: Math.floor((x.length - 1) / speed) }, (_, i) => {
          const p = i * speed;
          const k = Math.floor(p);

          return (x[k] ?? 0) * (1 - p + k) + (x[k + 1] ?? 0) * (p - k);
        }),
      );

/** Adds `a` to `into` so that its sample `mark` lands on sample `at`. */
export function put(
  into: Stereo,
  a: Stereo,
  at: number,
  mark = 0,
  db = 0,
  shape: (sample: number) => number = () => 1,
) {
  const start = Math.round(at - mark);

  a.forEach((x, c) => {
    const side = into[c === 0 ? 0 : 1];

    for (let i = Math.max(0, -start); i < x.length && start + i < side.length; i++) {
      side[start + i] = (side[start + i] ?? 0) + (x[i] ?? 0) * gain(db) * shape(start + i);
    }
  });
}

/** A small, soft room: four combs and two allpasses for each side. */
function room(send: Stereo): Stereo {
  return each(filter(send, 'high', 220), (x, c) => {
    const out = new Float32Array(x.length);

    for (const size of [1557, 1617, 1491, 1422].map((n) => n + c * 23)) {
      const line = new Float32Array(size);
      const back = 10 ** ((-3 * size) / RATE / 0.55);
      let dull = 0;

      for (let i = 0; i < x.length; i++) {
        const v = line[i % size] ?? 0;

        dull += (v - dull) * 0.45;
        line[i % size] = (x[i] ?? 0) + dull * back;
        out[i] = (out[i] ?? 0) + v / 4;
      }
    }

    for (const size of [225, 556]) {
      const line = new Float32Array(size);

      for (let i = 0; i < out.length; i++) {
        const v = line[i % size] ?? 0;
        const o = (out[i] ?? 0) - 0.5 * v;

        line[i % size] = o;
        out[i] = v + 0.5 * o;
      }
    }

    return out;
  });
}

/** Spoken parts of a take, in seconds. A gap shorter than `gap` stays inside its part. */
export function spoken(a: Stereo, gap = 0.3): [number, number][] {
  const { step, out } = power(a, 960);
  const floor = Math.max(...out) * 0.0009;
  const parts: [number, number][] = [];

  out.forEach((v, i) => {
    const t = (i * step) / RATE;
    const last = parts.at(-1);

    if (v <= floor) {
      return;
    }

    if (last && t - last[1] < gap) {
      last[1] = t + 0.02;
    } else {
      parts.push([t, t + 0.02]);
    }
  });

  return parts.map(([from, to]) => [Math.max(0, from - 0.05), to + 0.12]);
}

/** Lines of the voice that start before the line ahead of them ends. */
export const collisions = (lines: [number, number, number][]) =>
  lines.flatMap(([from, , at], i) => {
    const [start, stop, place] = lines[i - 1] ?? [0, 0, 0];

    return i > 0 && place + stop - start > at + 0.01
      ? [
          `the line cut at ${from} s starts at ${at} s, but the line ahead ends at ${(place + stop - start).toFixed(2)} s`,
        ]
      : [];
  });

/** Where a finished mix misses -14 LUFS (by more than 0.5) or its -1 dB true peak. */
export const misses = ({ lufs, peak }: { lufs: number; peak: number }) => [
  ...(Math.abs(lufs + 14) > 0.5 ? [`the mix is ${lufs} LUFS, the target is -14`] : []),
  ...(peak > -1 ? [`the true peak is ${peak} dB, the limit is -1`] : []),
];

function load(path: string): Stereo {
  if (!existsSync(path)) {
    throw new Error(`no such sound: ${path}`);
  }

  const raw = execFileSync(
    'ffmpeg',
    ['-nostdin', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', String(RATE), '-'],
    { maxBuffer: 1 << 30 },
  );
  const both = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));

  return each([both, both], (x, c) =>
    Float32Array.from({ length: x.length >> 1 }, (_, i) => x[i * 2 + c] ?? 0),
  );
}

function bytes(a: Stereo) {
  const both = new Float32Array(a[0].length * 2);

  a[0].forEach((v, i) => both.set([v, a[1][i] ?? 0], i * 2));

  return Buffer.from(both.buffer);
}

const RAW = ['-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', '-'];

/** Integrated loudness and true peak, after an optional filter. Writes `out` when it is given. */
function measure(input: Buffer, chain: string[] = [], out?: string) {
  const analysis = [...chain, 'ebur128=peak=true:framelog=quiet'].join(',');
  const target = out ? ['-c:a', 'pcm_s24le', '-ar', String(RATE), out] : ['-f', 'null', '-'];
  const { stderr, status } = spawnSync(
    'ffmpeg',
    ['-hide_banner', '-nostats', '-y', ...RAW, '-af', analysis, ...target],
    { input, encoding: 'utf8', maxBuffer: 1 << 28 },
  );
  const summary = stderr.slice(stderr.lastIndexOf('Summary:'));
  const lufs = Number(summary.match(/I:\s+(-?[\d.]+)/)?.[1]);

  if (status !== 0 || Number.isNaN(lufs)) {
    throw new Error(`ffmpeg could not measure the sound:\n${stderr.slice(-600)}`);
  }

  return { lufs, peak: Number(summary.match(/Peak:\s+(-?[\d.]+)/)?.[1]) };
}

/** 1 inside the ranges, `rest` outside, with short ramps. In samples. */
const inside = (ranges: [number, number][], per: number, rest: number) => (i: number) => {
  const f = i / per;

  return (
    rest +
    (1 - rest) *
      Math.max(...ranges.map(([a, b]) => clamp(Math.min((f - a + 1) / 3, (b + 3 - f) / 4))))
  );
};

function effects(film: Film, base: string, n: number, per: number) {
  const [dry, wet] = [silence(n), silence(n)];
  const files = readdirSync(resolve(base, film.sounds));
  const loaded = new Map<string, Stereo>();
  const used = new Map<string, number>();
  const get = (name: string) => {
    const a = loaded.get(name) ?? load(resolve(base, film.sounds, name));

    loaded.set(name, a);

    return a;
  };

  for (const cue of film.cues) {
    const takes = files.filter((f) => f.replace(/(-take\d+)?\.\w+$/, '') === cue.sound).toSorted();
    const turn = used.get(cue.sound) ?? 0;
    const name = takes[turn % takes.length];

    if (!name) {
      throw new Error(`cue at frame ${cue.at}: no file for "${cue.sound}" in ${film.sounds}`);
    }

    used.set(cue.sound, turn + 1);

    // A repeated sound differs a little each time, the same way in every mix.
    const vary = turn ? Math.sin(turn * 12.9898) : 0;
    let a = atSpeed(get(name), (cue.speed ?? 1) * (1 + vary * 0.02));

    a = cue.low ? filter(a, 'low', cue.low) : a;
    a = cue.high ? filter(a, 'high', cue.high) : a;

    const top = Math.sqrt(Math.max(...power(a, 2400).out)) || 1;
    const pan = cue.pan ?? 0;
    const sides = each(a, (x, c) =>
      x.map((v) => (v * LEVEL * Math.sqrt(1 + (c ? pan : -pan))) / top),
    );
    const cut = Math.min(
      cue.until ?? Infinity,
      ...(film.hush ?? []).filter(([, to]) => cue.at < to).map(([from]) => from),
    );
    const shape = (i: number) => clamp((cut - i / per) / 2);
    const db = cue.db + vary * 0.8;
    const mark = hit(sides);

    put(dry, sides, cue.at * per, mark, db, shape);
    put(wet, sides, cue.at * per, mark, db + 20 * Math.log10(cue.room ?? 0.18), shape);
  }

  const out = room(wet);

  put(out, dry, 0);

  for (const bed of film.beds ?? []) {
    const file = files.find((f) => f.replace(/\.\w+$/, '') === bed.sound);

    if (!file) {
      throw new Error(`no file for the bed "${bed.sound}" in ${film.sounds}`);
    }

    const a = bed.low ? filter(get(file), 'low', bed.low) : get(file);
    const top = Math.sqrt(Math.max(...power(a, 2400).out)) || 1;
    const length = a[0].length;
    const fade = Math.min(RATE, length >> 2);
    const loop = each(a, (x) =>
      x.map((v, i) => ((v * LEVEL) / top) * clamp(Math.min(i, length - i) / fade)),
    );
    const on = inside(bed.on ?? [[-9, film.frames + 9]], per, 0.12);
    const quiet = film.hush ? inside(film.hush, per, 0) : () => 0;

    for (let s = -fade; s < n; s += length - fade) {
      put(out, loop, s, 0, bed.db, (i) => on(i) * (1 - 0.98 * quiet(i)));
    }
  }

  return out;
}

function speech(voice: NonNullable<Film['voice']>, base: string, n: number) {
  const take = load(resolve(base, voice.take));
  const parts = voice.lines.map(([from, to]) => each(take, (x) => x.slice(from * RATE, to * RATE)));
  const levels = parts.map(level);
  const usual = levels.toSorted((a, b) => a - b)[levels.length >> 1] ?? 1;
  const out = silence(n);

  parts.forEach((part, i) => {
    const length = part[0].length;
    const start = (voice.lines[i]?.[2] ?? 0) * RATE;
    // Most of the difference between the lines goes, a part stays.
    const even = 0.8 * 20 * Math.log10(usual / (levels[i] || usual));

    put(out, part, start, 0, even, (s) =>
      clamp(Math.min((s - start) / 480, (start + length - s) / 960)),
    );
  });

  return filter(out, 'high', 70);
}

export function mix(file: string) {
  const base = dirname(resolve(file));
  const film = JSON.parse(readFileSync(file, 'utf8')) as Film;
  const per = RATE / (film.fps ?? 30);
  const n = Math.round(film.frames * per);
  let all = effects(film, base, n, per);
  const warnings = collisions(film.voice?.lines ?? []);

  if (film.voice) {
    const { lines, above = 4, duck = 4 } = film.voice;
    const voice = speech(film.voice, base, n);
    const lift = measure(bytes(all)).lufs + above - measure(bytes(voice)).lufs;
    const talk = lines.map(([from, to, at]) => [at * RATE, (at + to - from) * RATE] as const);
    const ducked = silence(n);

    put(ducked, all, 0, 0, 0, (i) => {
      const near = Math.max(
        ...talk.map(([a, b]) => clamp(Math.min(1 + (i - a) / 7200, 1 + (b - i) / 19_200))),
      );

      return gain(-duck * near);
    });
    put(ducked, voice, 0, 0, lift);
    all = ducked;
  }

  const out = resolve(base, film.out);
  const input = bytes(all);
  let up = -14 - measure(input).lufs;
  let result = { lufs: 0, peak: 0 };

  mkdirSync(dirname(out), { recursive: true });

  for (let i = 0; i < 6 && Math.abs(result.lufs + 14) > 0.1; i++) {
    result = measure(
      input,
      [
        `volume=${up}dB`,
        'aresample=192000',
        'alimiter=limit=0.76:attack=2:release=60:level=0',
        `aresample=${RATE}`,
      ],
      out,
    );
    up += -14 - result.lufs;
  }

  return { out, ...result, warnings: [...warnings, ...misses(result)] };
}

function main([command, file]: string[]) {
  if (!file || (command !== 'pauses' && command !== 'mix')) {
    throw new Error(usage);
  }

  if (command === 'pauses') {
    return spoken(load(file))
      .map(([from, to]) => `[${from.toFixed(2)}, ${to.toFixed(2)}]`)
      .join('\n');
  }

  const { out, lufs, peak, warnings } = mix(file);

  return [
    ...warnings.map((w) => `warning: ${w}`),
    `${out}: ${lufs} LUFS, true peak ${peak} dB`,
  ].join('\n');
}

if (import.meta.main) {
  try {
    process.stdout.write(`${main(process.argv.slice(2))}\n`);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 2;
  }
}
