# Motion Design System

A motion design system is a named, written, verifiable set of rules for how things move. It is what agencies sell. Produce it once, reuse it for every clip.

## Contents

1. Extraction procedure (from a reference)
2. Token schema
3. Rule categories every system must cover
4. Verification demo
5. 18 style presets
6. Example system
7. Maintaining the system

## 1. Extraction procedure (reference -> system)

Input: video file, URL, screen recording, or a set of frames.

1. Get frames. If you have a video file and ffmpeg: `ffmpeg -i ref.mp4 -vf fps=8,scale=960:-1 frames/f_%04d.png` (more fps around fast sections). Read frames in order. View contact sheets if there are many.
2. If no video access (URL only, blocked), say so. Ask for frames/screenshots or a description of 3-5 specific moments. Do not fabricate observations.
3. Inventory, per element type (text, shapes, UI cards, images, background, camera):
   - How it enters (translate/scale/mask/wipe/morph/scramble, direction, distance)
   - Speed profile (fast-in slow-out? overshoot? how many frames?)
   - How it exits or transitions
   - Stagger pattern
4. Inventory transitions between scenes: name each type, direction, duration, what moves (whole frame, shapes, masks).
5. Inventory rhythm: beat length (estimate BPM from cuts), hold ratio (time stationary vs moving), cut cadence, where energy peaks.
6. Inventory camera: push-in, orbit, parallax, shake, none.
7. Inventory look: palette (sample hex), type roles and weights, texture (grain, glow, shadow), motif that recurs.
8. Convert observations to **rules** in plain declarative sentences, each with numbers (frames at 30fps, px, spring params). Prefer measured guesses over adjectives. Words like snappy/smooth/premium are banned in the system file. Translate them to curves and durations.
9. Name the system with two evocative words.
10. Write `motion.md` and `tokens.ts`, then run the verification demo.

Reference must be rich. Reject (and ask for another) if it shows only one trick.

## 2. Token schema (`src/motion/tokens.ts`)

```text
fps, sec()                       time helper
duration: micro fast base slow hold
spring: settle snap soft heavy   {damping, stiffness, mass}
ease: outExpo inOutCubic inExpo outBack (bezier)
stagger: letter word item        frames between siblings
transition: cut quick base       frames
distance: nudge shift travel     px for entrances
camera: pushIn (scale from->to), drift (px), shake (amp, freq)
beat: bpm, barsPerScene          rhythm
holdRatio                        0..1 time fully still per scene
palette: bg ink accent accent2 mute
type: display body mono          font family + weights + tracking
motif                            description of recurring element
```

Everything the build uses comes from here.

## 3. Rule categories every system must cover

- Arrival (default entrance per element type) and departure
- Settle behavior (overshoot amount, damping)
- Text (unit: letter, word or line, stagger, masks, emphasis move)
- Group entrances (stagger in frames per sibling, order: reading, center-out or from the focal point, no group enters on one frame)
- Scene transitions (named, typed, with durations and when each is allowed)
- Easing table (which curve for which job)
- Camera (default push-in, parallax)
- Rhythm/pacing (beat length, holds, cut cadence, energy arc: intro -> build -> peak -> release)
- Look (palette, type, texture, motif)
- Sound hooks (what gets a hit, what gets a riser, see move-library Sound)
- Forbidden list (e.g. plain fades, linear easing, centered everything)

Missing pacing rules is the most common reason a system yields average sequences.

## 4. Verification demo

Create `src/motion/SystemDemo.tsx` with one Composition showing each rule in isolation, labeled, 1-2s each: arrival per element type, overshoot-settle, per-letter text, each named transition, camera push, motif. Render stills or watch in Studio. Compare against reference. Edit rules where wrong. Only then generate real scenes.

## 5. Style presets (use when no reference)

Each preset fixes palette feel, four type roles (display/body/mono/accent) and motion feel. Pick, then concretize into tokens.

| Preset              | Motion feel                                          | Look                                           |
| ------------------- | ---------------------------------------------------- | ---------------------------------------------- |
| Technical blueprint | linear-precise draws, line-drawing, tick marks, snap | navy/cyan lines, mono labels, grid             |
| Swiss grid          | tight expo slides on a strict grid, no bounce        | white/black/red, grotesk, hard alignment       |
| Minimal SaaS        | soft springs, gentle stagger, slow push              | off-white, 1 accent, rounded UI cards          |
| Gradient glass      | slow drift, blur-in, parallax glass cards            | mesh gradients, frosted panels                 |
| Neo-brutalist       | hard cuts, offset shadows, jolt                      | flat bright colors, thick outlines, heavy type |
| Editorial           | slow masks, serif/sans contrast, long holds          | cream/ink, big serif italics                   |
| Kinetic bold        | one word per beat, scale slams, flash cuts           | huge type, 2 colors, high contrast             |
| Data journal        | build-up counts, axis draws, highlight pass          | muted palette, annotation callouts             |
| Whiteboard sketch   | stroke-on draws, wobble                              | paper bg, marker lines                         |
| Paper cut-out       | layered parallax, stepped 12fps feel, drop shadows   | textured paper, scissor edges                  |
| Analog VHS          | jitter, scanlines, chroma split, tracking glitches   | desaturated, noise, timecode                   |
| Synthwave           | glow pulses, grid scroll, sun rise                   | magenta/cyan on dark, chrome type              |
| Bauhaus             | geometric morphs, rotate-and-slide                   | primary colors, circles/squares/triangles      |
| Isometric 2.5D      | stack/extrude, rotate in iso                         | pastel solids, depth shadows                   |
| Playful bouncy      | high-overshoot springs, squash and stretch           | saturated, round shapes                        |
| Dark luxury         | slow ease-out, light sweeps, long holds              | black/gold, thin serif                         |
| Corporate clean     | even pacing, sliding panels, fades allowed           | blue/gray, sans, icons                         |
| Coded generative    | flow fields, particles, noise, procedural            | monochrome + 1 accent, mono type               |

If user supplies a logo/brand: pull colors from the logo (read pixels or SVG fills), keep user fonts, then choose the nearest preset for motion feel.

## 6. Example system ("scatter and settle")

Eight rules (illustrative, derive your own from references):

1. Elements never fade in. They enter from 40-120px offset or scale 0.6, fast.
2. Arrivals overshoot 8-12% then settle: `spring.settle` (damping 14, stiffness 140, mass 0.8).
3. Text animates per letter, stagger 2 frames, masked reveal upward.
4. Scene changes use one of: `slide`, `wipe`, shape-wipe. 12-18 frames. Never repeat the same type twice in a row.
5. Arrivals use `outExpo`. Moves use `inOutCubic`. No linear.
6. Every scene has a 4-8 frame push-in (scale 1.00 -> 1.04) regardless of content.
7. Hold ratio 0.35: motion bursts of ~10 frames then still frames.
8. Accent period is the motif. It lands last in every scene.

## 7. Maintaining the system

- Feedback edits one rule in one file, not the prompt. ("Too bouncy" -> reduce `settle` overshoot, rerun.)
- Version it. Keep changelog lines at bottom of `motion.md`.
- Share path in the next prompt: "use the {name} system in `motion.md`".
- If the model writes scenes without reading `tokens.ts`, output goes generic. Confirm it opened the file.
