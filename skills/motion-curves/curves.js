// Motion curves: every easings.net curve as a function and as CSS cubic-bezier, plus `cruise`
// (slow start, steady middle, slow end), which no cubic-bezier can draw, and `spring` (real spring physics).
// Each function maps progress 0..1 to position 0..1 (back curves and bouncy springs overshoot on purpose).
// No dependencies. Works in Node and in the browser.
//
//   import { ease, bezier, cssEase, cruise, spring, toCssLinear, speedBars } from './curves.js';
//   ease.easeOutQuart(0.5)             // 0.9375
//   cssEase('easeOutQuart')            // 'cubic-bezier(0.25, 1, 0.5, 1)'
//   toCssLinear(cruise(0.25))          // 'linear(0, 0.0013, ...)' for CSS, Web Animations or Tailwind
//   speedBars(cruise(0.25))            // '▂▅███████▅▂' to show the feel in a question
//   const s = spring({ duration: 0.5, bounce: 0.2 })  // or { stiffness, damping, mass }
//   s.duration, s.stiffness, s.damping // seconds to settle, and the physics to pass to a spring library
//   node curves.js                     // prints the bars of every curve, and runs the self-check

const { sin, cos, PI, sqrt } = Math;
const c1 = 1.70158;
const c2 = c1 * 1.525;
const c3 = c1 + 1;

export const ease = {
  linear: (t) => t,
  easeInSine: (t) => 1 - cos((t * PI) / 2),
  easeOutSine: (t) => sin((t * PI) / 2),
  easeInOutSine: (t) => -(cos(PI * t) - 1) / 2,
  easeInQuad: (t) => t * t,
  easeOutQuad: (t) => 1 - (1 - t) ** 2,
  easeInOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
  easeInCubic: (t) => t ** 3,
  easeOutCubic: (t) => 1 - (1 - t) ** 3,
  easeInOutCubic: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  easeInQuart: (t) => t ** 4,
  easeOutQuart: (t) => 1 - (1 - t) ** 4,
  easeInOutQuart: (t) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2),
  easeInQuint: (t) => t ** 5,
  easeOutQuint: (t) => 1 - (1 - t) ** 5,
  easeInOutQuint: (t) => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2),
  easeInExpo: (t) => (t === 0 ? 0 : 2 ** (10 * t - 10)),
  easeOutExpo: (t) => (t === 1 ? 1 : 1 - 2 ** (-10 * t)),
  easeInOutExpo: (t) => {
    if (t === 0 || t === 1) {
      return t;
    }

    return t < 0.5 ? 2 ** (20 * t - 10) / 2 : (2 - 2 ** (-20 * t + 10)) / 2;
  },
  easeInCirc: (t) => 1 - sqrt(1 - t * t),
  easeOutCirc: (t) => sqrt(1 - (t - 1) ** 2),
  easeInOutCirc: (t) =>
    t < 0.5 ? (1 - sqrt(1 - (2 * t) ** 2)) / 2 : (sqrt(1 - (-2 * t + 2) ** 2) + 1) / 2,
  easeInBack: (t) => c3 * t ** 3 - c1 * t * t,
  easeOutBack: (t) => 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2,
  easeInOutBack: (t) =>
    t < 0.5
      ? ((2 * t) ** 2 * ((c2 + 1) * 2 * t - c2)) / 2
      : ((2 * t - 2) ** 2 * ((c2 + 1) * (t * 2 - 2) + c2) + 2) / 2,
};

// cubic-bezier values from easings.net. Expo and Circ are close approximations there too.
const BEZIER = {
  linear: [0, 0, 1, 1],
  easeInSine: [0.12, 0, 0.39, 0],
  easeOutSine: [0.61, 1, 0.88, 1],
  easeInOutSine: [0.37, 0, 0.63, 1],
  easeInQuad: [0.11, 0, 0.5, 0],
  easeOutQuad: [0.5, 1, 0.89, 1],
  easeInOutQuad: [0.45, 0, 0.55, 1],
  easeInCubic: [0.32, 0, 0.67, 0],
  easeOutCubic: [0.33, 1, 0.68, 1],
  easeInOutCubic: [0.65, 0, 0.35, 1],
  easeInQuart: [0.5, 0, 0.75, 0],
  easeOutQuart: [0.25, 1, 0.5, 1],
  easeInOutQuart: [0.76, 0, 0.24, 1],
  easeInQuint: [0.64, 0, 0.78, 0],
  easeOutQuint: [0.22, 1, 0.36, 1],
  easeInOutQuint: [0.83, 0, 0.17, 1],
  easeInExpo: [0.7, 0, 0.84, 0],
  easeOutExpo: [0.16, 1, 0.3, 1],
  easeInOutExpo: [0.87, 0, 0.13, 1],
  easeInCirc: [0.55, 0, 1, 0.45],
  easeOutCirc: [0, 0.55, 0.45, 1],
  easeInOutCirc: [0.85, 0, 0.15, 1],
  easeInBack: [0.36, 0, 0.66, -0.56],
  easeOutBack: [0.34, 1.56, 0.64, 1],
  easeInOutBack: [0.68, -0.6, 0.32, 1.6],
};
export const bezier = (name) => BEZIER[name];
export const cssEase = (name) => `cubic-bezier(${BEZIER[name].join(', ')})`;

// Speed rises over the first `ramp` of the move as a half sine, stays steady, and falls over the last `ramp`.
// ramp 0 is linear, ramp 0.5 has no steady part (close to easeInOutSine).
export const cruise = (ramp = 0.25) => {
  const r = Math.min(0.5, Math.max(0, ramp));

  if (r === 0) {
    return ease.linear;
  }

  const v = 1 / (1 - r); // the steady speed that covers the whole distance
  const up = (x) => v * (x / 2 - (r / (2 * PI)) * sin((PI * x) / r));

  return (t) => {
    if (t < r) {
      return up(t);
    }

    return t > 1 - r ? 1 - up(1 - t) : v * (r / 2 + (t - r));
  };
};

// A damped spring from rest at 0 to rest at 1, solved exactly (no step integration).
// Give physics { stiffness, damping, mass } (defaults 100, 10, 1, the same as Remotion and Motion),
// or { stiffness, dampingRatio } (Material 3 and Jetpack Compose tokens),
// or { duration, bounce } (SwiftUI Spring(duration:bounce:): duration in seconds, bounce 0 = no overshoot, up to 1).
// `velocity` is the start speed in distances per second.
// The result maps progress 0..1 over `.duration`, the time until it stays within 0.1% of the end.
// SwiftUI: bounce 0 is critical damping, above 0 underdamped, below 0 overdamped.
const dampingFromBounce = (bounce) => (bounce < 0 ? 1 / (1 + bounce) : 1 - bounce);

export const spring = (options = {}) => {
  const { mass = 1, duration, bounce = 0, velocity = 0 } = options;
  const stiffness = duration ? ((2 * PI) / duration) ** 2 * mass : (options.stiffness ?? 100);
  const ratio = duration ? dampingFromBounce(bounce) : options.dampingRatio;
  const damping =
    options.damping ?? (ratio === undefined ? 10 : ratio * 2 * sqrt(stiffness * mass));
  const w = sqrt(stiffness / mass);
  const z = damping / (2 * sqrt(stiffness * mass));
  let gap; // distance still to go at time s (seconds)

  if (z < 1) {
    const wd = w * sqrt(1 - z * z);
    const b = (z * w - velocity) / wd;

    gap = (s) => Math.exp(-z * w * s) * (cos(wd * s) + b * sin(wd * s));
  } else if (z === 1) {
    gap = (s) => Math.exp(-w * s) * (1 + (w - velocity) * s);
  } else {
    const r1 = -w * (z - sqrt(z * z - 1));
    const r2 = -w * (z + sqrt(z * z - 1));
    const k = (velocity + r1) / (r2 - r1);

    gap = (s) => (1 + k) * Math.exp(r1 * s) - k * Math.exp(r2 * s);
  }

  // shortcut: scans 1 ms steps up to 10 s, so a spring with almost no damping is cut at 10 s.
  let settle = 0;

  for (let s = 0; s <= 10; s += 0.001) {
    if (Math.abs(gap(s)) > 0.001) {
      settle = s + 0.001;
    }
  }

  const f = (t) => (t >= 1 ? 1 : 1 - gap(t * settle));

  return Object.assign(f, { duration: settle, stiffness, damping, mass });
};

// Any curve as CSS linear(): works in CSS transitions, animations, the Web Animations API and Tailwind ease-[...].
// Use about 60 steps for a bouncy spring.
export const toCssLinear = (f, steps = 24) =>
  `linear(${Array.from({ length: steps + 1 }, (_, i) => +f(i / steps).toFixed(4)).join(', ')})`;

// Speed over time as bars, so a person can see the feel: tall is fast
export const speedBars = (f, n = 11) => {
  const v = Array.from({ length: n }, (_, i) => Math.abs(f((i + 1) / n) - f(i / n)));
  const max = Math.max(...v);

  return v.map((s) => '▁▂▃▄▅▆▇█'[Math.min(7, Math.round((s / max) * 7))]).join('');
};

// self-check: every curve starts at 0 and ends at 1; all but the back curves never go backward
for (const [name, f] of Object.entries({ ...ease, cruise: cruise() })) {
  if (Math.abs(f(0)) > 1e-9 || Math.abs(f(1) - 1) > 1e-9) {
    throw new Error(`${name} does not run 0 to 1`);
  }

  for (let i = 1; i <= 100 && !name.includes('Back'); i++) {
    if (f(i / 100) < f((i - 1) / 100) - 1e-9) {
      throw new Error(`${name} goes backward`);
    }
  }

  if (name !== 'cruise' && !BEZIER[name]) {
    throw new Error(`${name} has no cubic-bezier`);
  }
}

const near = (a, b, tol, what) => {
  if (Math.abs(a - b) > tol) {
    throw new Error(`spring ${what}: ${a} is not ${b}`);
  }
};

// self-check of spring: ends at rest, overshoot matches the exact formula, the SwiftUI mapping, no overshoot at bounce 0
{
  for (const cfg of [
    {},
    { damping: 20 },
    { damping: 30 },
    { duration: 0.4, bounce: 0.3 },
    { stiffness: 700, dampingRatio: 0.9 },
    { velocity: 5 },
  ]) {
    const f = spring(cfg);

    near(f(0), 0, 1e-9, 'start');
    near(f(0.999), 1, 0.0011, 'end');
  }

  const s = spring(); // z = 0.5, so the first peak overshoots by exp(-pi z / sqrt(1 - z^2))
  let peak = 0;

  for (let i = 0; i <= 2000; i++) {
    peak = Math.max(peak, s(i / 2000));
  }

  near(peak - 1, Math.exp((-PI * 0.5) / sqrt(0.75)), 1e-3, 'overshoot');
  const a = spring({ duration: 0.5, bounce: 0 });
  near(a.stiffness, (4 * PI) ** 2, 1e-9, 'stiffness from duration');
  near(a.damping, 2 * sqrt(a.stiffness), 1e-9, 'damping from bounce');

  for (let i = 1; i <= 100; i++) {
    if (a(i / 100) < a((i - 1) / 100) - 1e-9 || a(i / 100) > 1) {
      throw new Error('spring with bounce 0 overshoots');
    }
  }
}

// shortcut: import.meta.main needs Node 22.18+ or 24.2+; older Node falls back to the path check, which misses symlinks
if (import.meta.main ?? import.meta.url === `file://${globalThis.process?.argv[1]}`) {
  const springs = [
    ['spring()', spring()],
    ['spring(0.5s, b0.2)', spring({ duration: 0.5, bounce: 0.2 })],
    ['spring(0.5s, b0)', spring({ duration: 0.5 })],
  ];

  for (const [name, f] of [
    ['cruise(0.25)', cruise(0.25)],
    ['cruise(0.1)', cruise(0.1)],
    ...springs,
    ...Object.entries(ease),
  ]) {
    console.log(
      `${name.padEnd(18)} ${speedBars(f)}${f.duration ? `  ${f.duration.toFixed(2)} s` : ''}`,
    );
  }
}
