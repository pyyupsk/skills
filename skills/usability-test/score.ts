import { readFileSync } from 'node:fs';

type Result = { task: number; success: boolean; seconds?: number; seq?: number; stuck?: string };
type Session = { user: string; group?: string; results: Result[]; sus?: number[] };
type Spec = { tasks: string[]; sessions: Session[] };

const Z = 1.96;

// MeasuringU averages: task completion 78%, SEQ 5.5 (measuringu.com/seq10), SUS 68 (measuringu.com/sus).
const BENCHMARK = { success: 0.78, seq: 5.5, sus: 68 };
const ALPHA = 0.05;
const SMALL_SAMPLE = 5;

// Adjusted Wald 95% interval, the one MeasuringU and NN/g use for small samples.
export function adjustedWald(x: number, n: number): [number, number] {
  const nAdj = n + Z * Z;
  const p = (x + (Z * Z) / 2) / nAdj;
  const half = Z * Math.sqrt((p * (1 - p)) / nAdj);

  return [Math.max(0, p - half), Math.min(1, p + half)];
}

// Brooke 1996: odd items score r - 1, even items 5 - r, sum times 2.5.
export function sus(r: number[]): number {
  if (r.length !== 10 || r.some((v) => !Number.isInteger(v) || v < 1 || v > 5)) {
    throw new Error(`SUS needs 10 answers from 1 to 5, got ${JSON.stringify(r)}`);
  }

  return 2.5 * r.reduce((sum, v, i) => sum + (i % 2 === 0 ? v - 1 : 5 - v), 0);
}

// Sauro-Lewis curved grading scale, lower bound of each grade. 68 is the 50th percentile.
const GRADES: [number, string][] = [
  [84.1, 'A+'],
  [80.8, 'A'],
  [78.9, 'A-'],
  [77.2, 'B+'],
  [74.1, 'B'],
  [72.6, 'B-'],
  [71.1, 'C+'],
  [65, 'C'],
  [62.7, 'C-'],
  [51.7, 'D'],
  [0, 'F'],
];
export const susGrade = (score: number): string => GRADES.find(([min]) => score >= min)?.[1] ?? 'F';

export function median(xs: number[]): number | null {
  if (!xs.length) {
    return null;
  }

  const s = xs.toSorted((a, b) => a - b);
  const m = Math.floor(s.length / 2);

  return s.length % 2 ? (s[m] ?? null) : ((s[m - 1] ?? 0) + (s[m] ?? 0)) / 2;
}

// Two-sided 95% t critical values for df 1 to 30.
const T95 = [
  12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145,
  2.131, 2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048,
  2.045, 2.042,
];

export function t95(df: number): number {
  const d = Math.floor(df);

  if (d < 1) {
    return Infinity;
  }

  if (d <= 30) {
    return T95[d - 1] ?? Infinity;
  }

  // Cornish-Fisher expansion, accurate to 3 decimals above df 30.
  return Z + (Z ** 3 + Z) / (4 * d) + (5 * Z ** 5 + 16 * Z ** 3 + 3 * Z) / (96 * d * d);
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const variance = (xs: number[]) => {
  const m = mean(xs);

  return xs.reduce((a, v) => a + (v - m) ** 2, 0) / (xs.length - 1);
};

export function meanCI(xs: number[]): { mean: number; lo: number; hi: number } {
  const m = mean(xs);

  if (xs.length < 2) {
    return { mean: m, lo: NaN, hi: NaN };
  }

  const half = t95(xs.length - 1) * Math.sqrt(variance(xs) / xs.length);

  return { mean: m, lo: m - half, hi: m + half };
}

// Task times are skewed. Below about 25 users the geometric mean is the least biased average (MeasuringU).
export function geoMeanCI(xs: number[]): { mean: number; lo: number; hi: number } {
  const { mean: m, lo, hi } = meanCI(xs.map(Math.log));

  return { mean: Math.exp(m), lo: Math.exp(lo), hi: Math.exp(hi) };
}

// Standard normal CDF, Abramowitz-Stegun 7.1.26 erf (error below 1.5e-7).
function normCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-x * x);

  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

const logFact = (n: number) => {
  let s = 0;

  for (let i = 2; i <= n; i++) {
    s += Math.log(i);
  }

  return s;
};

// Two-sided.
export function fisher(x1: number, n1: number, x2: number, n2: number): number {
  const k = x1 + x2;
  const n = n1 + n2;
  const prob = (a: number) =>
    Math.exp(
      logFact(k) +
        logFact(n - k) +
        logFact(n1) +
        logFact(n2) -
        logFact(n) -
        logFact(a) -
        logFact(k - a) -
        logFact(n1 - a) -
        logFact(n2 - k + a),
    );
  const observed = prob(x1);
  let p = 0;

  for (let a = Math.max(0, k - n2); a <= Math.min(k, n1); a++) {
    const pa = prob(a);

    if (pa <= observed * (1 + 1e-7)) {
      p += pa;
    }
  }

  return Math.min(1, p);
}

// Compare two completion rates from different users. MeasuringU: N-1 two-proportion test,
// Fisher exact when any expected cell count is below 1.
export function compareRates(
  x1: number,
  n1: number,
  x2: number,
  n2: number,
): { p: number; test: string } {
  const n = n1 + n2;
  const k = x1 + x2;

  if (k === 0 || k === n) {
    return { p: 1, test: 'no difference possible' };
  }

  const minExpected = (Math.min(n1, n2) * Math.min(k, n - k)) / n;

  if (minExpected < 1) {
    return { p: fisher(x1, n1, x2, n2), test: 'Fisher exact' };
  }

  const P = k / n;
  const z =
    ((x1 / n1 - x2 / n2) * Math.sqrt((n - 1) / n)) / Math.sqrt(P * (1 - P) * (1 / n1 + 1 / n2));

  return { p: 2 * (1 - normCdf(Math.abs(z))), test: 'N-1 two-proportion' };
}

// Welch 95% interval for the difference of two means (a minus b).
export function diffCI(a: number[], b: number[]): [number, number] {
  const va = variance(a) / a.length;
  const vb = variance(b) / b.length;
  const d = mean(a) - mean(b);

  if (va + vb === 0) {
    return [d, d];
  }

  const df = (va + vb) ** 2 / (va ** 2 / (a.length - 1) + vb ** 2 / (b.length - 1));
  const half = t95(df) * Math.sqrt(va + vb);

  return [d - half, d + half];
}

const secs = (v: number) => `${Math.round(v).toString()}s`;
const susOf = (ss: Session[]) => ss.flatMap((s) => (s.sus ? [sus(s.sus)] : []));
const pct = (v: number) => `${Math.round(v * 100).toString()}%`;
const ci = (lo: number, hi: number, f: (v: number) => string) =>
  Number.isNaN(lo) ? '' : `, 95% CI ${f(lo)}-${f(hi)}`;

type Row = Result & { user: string; group?: string };

function taskReport(name: string, t: number, rows: Row[]): string[] {
  const out: string[] = [];
  const ok = rows.filter((r) => r.success);
  const [lo, hi] = adjustedWald(ok.length, rows.length);
  out.push(`Task ${(t + 1).toString()}: ${name}`);
  out.push(
    `  success ${ok.length.toString()}/${rows.length.toString()} (${pct(rows.length ? ok.length / rows.length : 0)}), 95% CI ${pct(lo)}-${pct(hi)} (benchmark ${pct(BENCHMARK.success)})`,
  );
  const times = ok.flatMap((r) => (r.seconds === undefined ? [] : [r.seconds]));

  if (times.length) {
    const g = geoMeanCI(times);
    out.push(
      `  time (successful only, n=${times.length.toString()}) geometric mean ${secs(g.mean)}${ci(g.lo, g.hi, secs)}, median ${secs(median(times) ?? 0)}`,
    );
  }

  const seqs = rows.flatMap((r) => (r.seq === undefined ? [] : [r.seq]));

  if (seqs.length) {
    const m = meanCI(seqs);
    out.push(
      `  SEQ mean ${m.mean.toFixed(1)}${ci(Math.max(1, m.lo), Math.min(7, m.hi), (v) => v.toFixed(1))} (benchmark about ${BENCHMARK.seq.toString()})`,
    );
  }

  for (const r of rows) {
    if (r.seq !== undefined && r.seq < 5) {
      out.push(`  ask why: ${r.user} rated SEQ ${r.seq.toString()}`);
    }

    if (!r.success && r.seq !== undefined && r.seq >= 5) {
      out.push(`  failed but rated easy: ${r.user} (trust the failure, not the rating)`);
    }

    if (r.stuck) {
      out.push(`  stuck: ${r.user}: ${r.stuck}`);
    }
  }

  return out;
}

function compareTask(rows: Row[], [ga, gb]: [string, string]): string[] {
  const a = rows.filter((r) => r.group === ga);
  const b = rows.filter((r) => r.group === gb);

  if (!a.length || !b.length) {
    return [];
  }

  const xa = a.filter((r) => r.success).length;
  const xb = b.filter((r) => r.success).length;
  const { p, test } = compareRates(xa, a.length, xb, b.length);

  return [
    `  ${ga} ${xa.toString()}/${a.length.toString()} vs ${gb} ${xb.toString()}/${b.length.toString()}: p=${p.toFixed(3)} (${test})${p < ALPHA ? '' : ', no reliable difference'}`,
  ];
}

// Throws with every problem at once, so the user can fix the file in one pass.
export function checkSpec(spec: Spec): Spec {
  const errors: string[] = [];
  const grouped = spec.sessions.filter((s) => s.group !== undefined).length;

  if (grouped && grouped !== spec.sessions.length) {
    errors.push('give every session a group, or none');
  }

  for (const s of spec.sessions) {
    for (const r of s.results) {
      const at = `${s.user}, task ${String(r.task)}`;

      if (!Number.isInteger(r.task) || r.task < 0 || r.task >= spec.tasks.length) {
        errors.push(`${at}: task does not exist`);
      }

      if (typeof r.success !== 'boolean') {
        errors.push(`${at}: success must be true or false`);
      }

      if (r.seq !== undefined && !(Number.isInteger(r.seq) && r.seq >= 1 && r.seq <= 7)) {
        errors.push(`${at}: seq must be a whole number from 1 to 7`);
      }

      if (r.seconds !== undefined && !(r.seconds > 0)) {
        errors.push(`${at}: seconds must be above 0`);
      }
    }
  }

  if (errors.length) {
    throw new Error(errors.join('\n'));
  }

  return spec;
}

export function report(spec: Spec): string {
  const rows: Row[] = spec.sessions.flatMap((s) =>
    s.results.map((r) => ({ ...r, user: s.user, group: s.group })),
  );
  const groups = [
    ...new Set(spec.sessions.flatMap((s) => (s.group === undefined ? [] : [s.group]))),
  ];
  const [ga, gb] = groups;
  const pair: [string, string] | undefined =
    groups.length === 2 && ga !== undefined && gb !== undefined ? [ga, gb] : undefined;
  const out: string[] = [];

  spec.tasks.forEach((name, t) => {
    const taskRows = rows.filter((r) => r.task === t);

    out.push(...taskReport(name, t, taskRows), ...(pair ? compareTask(taskRows, pair) : []));
  });

  const scores = susOf(spec.sessions);

  if (scores.length) {
    const m = meanCI(scores);
    out.push(
      `SUS mean ${m.mean.toFixed(1)} grade ${susGrade(m.mean)}${ci(Math.max(0, m.lo), Math.min(100, m.hi), (v) => v.toFixed(1))} from ${scores.length.toString()} users, ${m.mean >= BENCHMARK.sus ? 'above' : 'below'} the average of ${BENCHMARK.sus.toString()} (a score, not a percent)`,
    );
  }

  if (pair) {
    const [a, b] = pair.map((g) => susOf(spec.sessions.filter((s) => s.group === g)));

    if (a && b && a.length >= 2 && b.length >= 2) {
      const [lo, hi] = diffCI(a, b);
      const real = lo > 0 || hi < 0;

      out.push(
        `SUS ${pair[0]} ${mean(a).toFixed(1)} vs ${pair[1]} ${mean(b).toFixed(1)}: difference 95% CI ${lo.toFixed(1)} to ${hi.toFixed(1)}${real ? '' : ', includes 0, no reliable difference'}`,
      );
    }
  }

  if (groups.length > 2) {
    out.push(`Note: ${groups.length.toString()} groups. Comparisons need exactly 2.`);
  }

  const sizes = groups.length
    ? groups.map(
        (g) => [` in group ${g}`, spec.sessions.filter((s) => s.group === g).length] as const,
      )
    : [['', spec.sessions.length] as const];

  for (const [where, n] of sizes) {
    if (n < SMALL_SAMPLE) {
      out.push(`Note: ${n.toString()} users${where}. Treat numbers as signals, not proof.`);
    }
  }

  return out.join('\n');
}

if (import.meta.main) {
  const path = process.argv[2];

  if (!path) {
    console.error('usage: node score.ts results.json');
    process.exit(1);
  }

  try {
    console.log(report(checkSpec(JSON.parse(readFileSync(path, 'utf8')) as Spec)));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
