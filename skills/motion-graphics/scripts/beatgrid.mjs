#!/usr/bin/env node
// Print beat/bar frame numbers.
// Usage: node beatgrid.mjs --bpm 120 --fps 30 --bars 8 [--beats-per-bar 4] [--offset 0.0]
const args = process.argv.slice(2);
const a = Object.fromEntries(
  args.flatMap((v, i) => (v.startsWith('--') ? [[v.slice(2), args[i + 1]]] : [])),
);
const bpm = Number(a.bpm),
  fps = Number(a.fps ?? 30),
  bars = Number(a.bars ?? 8);
const bpb = Number(a['beats-per-bar'] ?? 4),
  offset = Number(a.offset ?? 0);

if (!Number.isFinite(bpm) || bpm <= 0 || !Number.isFinite(fps) || fps <= 0) {
  console.error(
    'usage: node beatgrid.mjs --bpm 120 --fps 30 --bars 8 [--beats-per-bar 4] [--offset seconds]',
  );
  process.exit(2);
}

const f = (beat) => Math.round(offset * fps + (beat * 60 * fps) / bpm);
const out = {
  bpm,
  fps,
  beatsPerBar: bpb,
  offsetSeconds: offset,
  framesPerBeat: +((60 * fps) / bpm).toFixed(3),
  bars: [],
};

for (let b = 0; b < bars; b++) {
  out.bars.push({
    bar: b,
    downbeat: f(b * bpb),
    beats: Array.from({ length: bpb }, (_, i) => f(b * bpb + i)),
  });
}

out.totalFrames = f(bars * bpb);
console.log(JSON.stringify(out, null, 2));
