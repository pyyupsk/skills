# Move Library

Named moves to put in beat sheets and prompts. Naming a move gives the model an exact thing to animate. Pick few. Consistency beats variety. Hints are for Remotion unless noted.

## Contents

12 principles - Typography - Motion verbs - Easing - Transitions - Editing and rhythm - Patterns and textures - Colour and finishing - Camera and composition - 3D, generative, data - UI and product - Sound - Tone presets

## 12 principles of animation (applied to motion graphics)

From Disney's _The Illusion of Life_ (Thomas and Johnston, 1981). Each one maps to a token or a move.

| Principle                             | In motion graphics                                         | Remotion                                                    |
| ------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------- |
| Squash and stretch                    | shapes and buttons deform on impact, volume stays constant | `scaleX`/`scaleY` from one spring, product = 1              |
| Anticipation                          | small pull back before a big move                          | 4-8 frame reverse offset before the main spring             |
| Staging                               | one focal point per beat, dim the rest                     | opacity/blur on non-focal layers                            |
| Straight ahead vs pose to pose        | procedural motion vs keyframed beats                       | noise/physics vs `interpolate` keyframes                    |
| Follow-through and overlapping action | parts settle at different times                            | same spring, staggered `delay` per child                    |
| Slow in and slow out                  | nothing starts or stops at full speed                      | `ease.*` and springs, never linear for arrivals             |
| Arcs                                  | moves travel on curves, not straight lines                 | drive x and y with different easings, or `getPointAtLength` |
| Secondary action                      | a small move that supports the main one                    | shadow, glow or underline that trails the hero              |
| Timing                                | frame count sets weight and mood                           | `duration.*` tokens                                         |
| Exaggeration                          | push the key moment past real                              | overshoot on hero elements only                             |
| Solid drawing                         | consistent perspective and depth                           | one camera, one light direction, `perspective` on 3D turns  |
| Appeal                                | clear shapes, readable silhouettes, restraint              | palette and type rules in `motion.md`                       |

## Typography

- **kinetic type**: words are the main visual and carry the motion.
- **one word per beat**: single word owns each beat, cut on the downbeat. Sequence per word at `beat(n)`.
- **variable-font axes**: animate `wght`/`wdth` via `font-variation-settings` driven by frame. Needs a variable font.
- **weight morph**: letters go thin -> black and back as a wave passes. Phase offset per letter.
- **width stretch**: condensed <-> extended, over time or per word.
- **per-letter animation**: each glyph its own transform and delay. Split with `[...text]`, `display:inline-block`.
- **fit-to-width**: size word to fill a share of frame (e.g. 77%). Use `fitText` from `@remotion/layout-utils`.
- **outline / stroke text**: hollow letters (`-webkit-text-stroke`), often as background rows.
- **echo rows**: stacked copies above/below a solid word scrolling in alternate directions.
- **marquee / ticker**: continuous horizontal crawl. Linear is correct here. Loop with modulo.
- **sliced text**: letters cut into strips that slide apart and rejoin (clip-path per strip).
- **scramble / decode**: random characters resolve left to right (seeded `random`, never `Math.random`).
- **RGB split**: red/blue copies offset on a hit then converge (`mix-blend-mode: screen` copies).
- **tracking in/out**: letter-spacing animates wider or tighter.
- **baseline wave**: letters ride a sine: `Math.sin(frame*k + i*phase)`.
- **text on a path**: letters follow a curve/circle. SVG `textPath`, per-glyph transforms, or `@remotion/paths`.
- **typewriter cursor**: blinking block after typed text. Blink derived from frame, not CSS.
- **serif italic contrast**: soft serif line against heavy sans changes mood.
- **mono label**: uppercase mono, wide tracking, small. The "system voice".
- **knockout text**: letters cut out of a solid block showing motion behind (`mix-blend-mode`/mask).
- **lockup / wordmark**: fixed arrangement of name + mark.
- **accent period**: brand-coloured full stop that becomes the film's motif. Lands last each scene.

## Motion verbs

slide, pop, drop, rise, whip (fast pan with blur), snap, pulse, breathe (scale 1 <-> 1.02), wobble, swing, orbit, spin, stretch, squash, shuffle (swap positions with stagger), scatter (explode outward then settle), converge, morph (shape A -> B, `interpolatePath`), unfold, reveal-by-mask, wipe, trace (stroke draw, `evolvePath`), count-up, ripple, shake, jitter, drift.
Stagger ordering options: index, reverse, center-out, random-seeded, by distance from a point.

## Easing (define each as a token)

| Name          | Use                         | Remotion                                     |
| ------------- | --------------------------- | -------------------------------------------- |
| outExpo       | main arrivals               | `Easing.bezier(0.16,1,0.3,1)`                |
| outQuint      | arrivals, softer            | `Easing.bezier(0.22,1,0.36,1)`               |
| inOutCubic    | moves between points        | `Easing.bezier(0.65,0,0.35,1)`               |
| inExpo        | exits                       | `Easing.bezier(0.7,0,0.84,0)`                |
| outBack       | overshoot arrival           | `Easing.bezier(0.34,1.56,0.64,1)`            |
| spring.settle | physical overshoot          | `spring.settle` in `assets/motion-tokens.ts` |
| spring.snap   | quick, tight                | `spring.snap` in `assets/motion-tokens.ts`   |
| spring.soft   | no bounce                   | `spring.soft` in `assets/motion-tokens.ts`   |
| spring.heavy  | big objects                 | `spring.heavy` in `assets/motion-tokens.ts`  |
| linear        | marquee, loops, scrubs only | `Easing.linear`                              |

## Transitions

cut, hard cut on beat, match cut (shape/position matches next scene), slide, push, wipe (linear, radial, clock), iris, shape-wipe (circle/star/hex expanding), flip, cube/3D turn, zoom-through (scale into an element), whip-pan (blur + translate), glitch cut, light leak (overlay on the cut: `lightLeak()` from `@remotion/effects/light-leak` inside `TransitionSeries.Overlay`), push cut (hard cut with a brief flash: `pushCut()`), flash frame, luma/mask reveal, morph-through (shape grows to fill next scene), swipe by UI element (card carries next scene).
Rules: one family of 2-3 transitions per film. Vary the direction. Durations are 8-18 frames at 30 fps. Overlays do not shorten the timeline. Transitions do. Flash frames and glitch cuts count toward the 3-flashes-per-second limit.

## Editing and rhythm

cut on beat, cut on downbeat only, double-cut flash (2-3 frame repeated frame), speed ramp, freeze-frame hit, hold, build-then-drop (accelerating cuts into a long hold), montage (4-8 rapid shots), rhythmic repetition (same move 3x escalating), anticipation (small pull back before big move), follow-through.

## Patterns and textures

grid, dot grid, halftone, noise/grain, scanlines, stripes, concentric rings, radial burst, isometric cubes, flow-field lines (`@remotion/noise`), particles, bokeh, grid scroll, topographic lines, paper texture, gradient mesh, glassmorphism, blueprint ticks, film dust.

## Colour and finishing

duotone, limited palette, accent flash, gradient map, glow/bloom, drop shadow stack, offset hard shadow, chromatic aberration, vignette, grain overlay, color burn flash, light sweep, depth of field blur, motion blur (`@remotion/motion-blur`), LUT-style grade. Apply finishing last in the render chain (wrap the whole composition) so it unifies scenes.

## Camera and composition

push-in, pull-out, slow drift, parallax layers, dolly, orbit, whip-pan, tilt, dutch angle, rack focus (blur swap), over-the-shoulder UI zoom, macro zoom to detail, zoom-out reveal, handheld shake (low amp noise), locked-off, rule of thirds, center-stack, asymmetric grid, safe margins (16:9: key content 5-6% inside the edges. 9:16: platform UI covers much more, see `platform-specs.md` §2).
Implement virtual camera: wrap scene in `AbsoluteFill` with `transform: scale() translate()` from tokens.

## 3D, generative and data

extruded text, rotating product, isometric stack, particle field, flow field, metaballs, wave grid, sphere drop with beat-triggered light, orbiting dots, line chart draw-on, bar race, count-up, donut fill, node-link network growth, sankey flow, map route (`remotion-maps`), timeline scrub, leaderboard reorder (animate rank swaps with spring), exponential curve with annotation, heatmap fill.
Data rule: define the one insight first. Animate toward it. Highlight pass. Label last.

## UI and product motion

card spring-in, stack fan-out, cursor path click ripple, typing into field, toggle flip, progress fill, notification slide, skeleton shimmer -> content, device frame tilt, screenshot pan with zoom to feature, callout line draw-on + label, before/after wipe, tab switch crossfade-slide, list item stagger, modal pop with backdrop dim, number ticker, loading dots -> ring morph.
Use real app screenshots/recordings the user provides. Do not fabricate product UI as if real. If mocking UI, label as illustrative.

## Sound

whoosh on fast moves, thud on slams, tick on counters/typing, riser into drops, impact on cut, sub drop on logo hit, UI click on cursor, swell under reveal, silence beat before payoff, ducking music under voice (-8 to -12 dB), sidechain pump. Master to -14 LUFS, -1 dBTP for web (`platform-specs.md` §3). Place SFX by frame from the beat sheet audio column.

## Tone presets

confident, playful, cinematic, technical, minimal, energetic, warm, luxurious, urgent, calm. Each maps to: tempo (BPM), hold ratio, easing family, palette temperature, sound palette. Example: calm = 80-90 BPM, hold 0.6, soft springs, long cross-slides. Urgent = 130-140 BPM, hold 0.2, snap springs, hard cuts.
