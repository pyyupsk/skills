// Single source of truth for movement. Import from here; no magic numbers in scenes.
// Replace values with the extracted/chosen system, keep the shape.
import { Easing } from 'remotion';

export const FPS = 30;
export const sec = (s: number) => Math.round(s * FPS);

export const duration = {
  micro: sec(0.15),
  fast: sec(0.3),
  base: sec(0.5),
  slow: sec(0.8),
  hold: sec(1.2),
} as const;

export const spring = {
  settle: { damping: 14, stiffness: 140, mass: 0.8 }, // overshoot then settle
  snap: { damping: 20, stiffness: 260, mass: 0.6 }, // quick and tight
  soft: { damping: 200 }, // no bounce
  heavy: { damping: 12, stiffness: 90, mass: 1.4 }, // big objects
} as const;

export const ease = {
  outExpo: Easing.bezier(0.16, 1, 0.3, 1),
  outQuint: Easing.bezier(0.22, 1, 0.36, 1),
  inOutCubic: Easing.bezier(0.65, 0, 0.35, 1),
  inExpo: Easing.bezier(0.7, 0, 0.84, 0),
  outBack: Easing.bezier(0.34, 1.56, 0.64, 1),
} as const;

// frames between siblings
export const stagger = { letter: 2, word: 4, item: 6 } as const;

// scene transition durations in frames
export const transition = { cut: 0, quick: sec(0.4), base: sec(0.6) } as const;

// entrance offsets in px
export const distance = { nudge: 16, shift: 48, travel: 120 } as const;

export const camera = {
  pushIn: { from: 1, to: 1.04 },
  driftPx: 12,
  shake: { amp: 2, freq: 0.05 },
} as const;

export const rhythm = { bpm: 120, barsPerScene: 2, holdRatio: 0.35 } as const;

export const palette = {
  bg: '#0b0b0f',
  ink: '#f5f5f0',
  accent: '#ff6c00',
  accent2: '#00d4ff',
  mute: '#8a8a93',
} as const;

export const type = {
  display: { family: 'Inter', weight: 800, tracking: '-0.03em' },
  body: { family: 'Inter', weight: 400, tracking: '0' },
  mono: { family: 'JetBrains Mono', weight: 500, tracking: '0.08em' },
} as const;

export const motif = 'accent period; lands last in every scene';
