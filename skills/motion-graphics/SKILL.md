---
name: motion-graphics
description: Build motion graphics and animated videos with code, Remotion-first (React, TypeScript, frame-deterministic render to MP4/WebM/still). Runs a gated pipeline - brief, motion design system, beat-sheet/storyboard, build, audio sync, QA, render. Use whenever the user wants a promo, launch film, explainer, kinetic typography, logo reveal, lower thirds, data/chart animation, YouTube intro, captioned reel, product UI animation, loop/GIF, or any "make a video/animation/motion piece" request, even if they never say "motion graphics" or "Remotion". Also use to extract a reusable motion design system from a reference video, to write a timestamped prompt for a video model (Seedance, Higgsfield, Veo, Kling), or to turn an existing page, article, transcript or README into an animated video. Pair with the official Remotion agent skills for API details.
license: MIT
compatibility: Built for Remotion 4.0.400 or later and React. The scripts need Node.js 24.3 or later (it runs .ts files directly), or Bun. The sound mixer also needs ffmpeg.
---

# Motion Graphics (Remotion-first)

## Core thesis

The **motion design system** is the durable asset. The render is disposable. Do not prompt for a clip. Write the rules that produce clips to a file, then generate through that file. This gives short prompts, one-line feedback edits and a consistent family of outputs.

Second thesis: **cheap text artifacts gate expensive renders.** Brief card -> motion system -> beat sheet -> (storyboard stills) -> build. Each gate gets user approval before the next. A beat sheet takes a minute to read. A wrong render costs an afternoon.

## Step 0: Route the tool

| Need                                                                                                                                    | Use                                                                                    |
| --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Text, UI, charts, diagrams, logos, shapes, captions, data-driven, batch/parameterized, anything that must be deterministic and editable | **Remotion** (default). Read `references/remotion-recipes.md`                          |
| Single-file shareable animation, no render pipeline                                                                                     | HTML/CSS/JS page. `references/other-tools.md` §1                                       |
| 3D scene, product spin, camera fly                                                                                                      | `@remotion/three` (Three.js) or Blender. `references/other-tools.md` §2                |
| UI micro-interaction (loader, like button, icon)                                                                                        | Lottie or SVG. `references/other-tools.md` §3                                          |
| Cinematic texture, real-world footage look, characters, physical realism                                                                | Video model. Claude writes the timestamped prompt only. `references/other-tools.md` §5 |
| Map route or geo explainer                                                                                                              | Remotion + the official `remotion-maps` skill                                          |

If a Remotion project exists (`remotion.config.ts`, `src/Root.tsx`, or `remotion` in package.json), work inside it and follow its conventions. Check the installed version (`npx remotion versions`). Many APIs below need v4.0.400 or later.

Official Remotion agent skills hold the API detail: `remotion-best-practices` (umbrella), `remotion-markup`, `remotion-render`, `remotion-captions`, `remotion-docs`, `remotion-maps`, `remotion-upgrade`. If they are installed, use them for API specifics and use this skill for direction, structure and QA. If not, suggest `npx remotion skills add` (inside a project) or `npx skills add remotion-dev/skills` once, then continue.

## Workflow

**Promo, launch or product film? Read `references/product-film.md` before the brief.** It sets the story, the material, the voice-over and the approval gate for that type. Where it differs from the steps below, it wins. Text beats about features with placeholder UI are not an acceptable draft.

### 1. Brief card (max 3 short question rounds)

Ask only what is missing. Infer the rest and state assumptions. Fields and defaults are in `references/brief-and-storyboard.md`. End with a brief card. The user replies "go" or edits any line. If the user already gave a detailed prompt, skip the questions, restate assumptions in one line and proceed.

### 2. Motion system (choose a level)

- **L1 bare**: no reference, no system. Use it only to explore taste. To baseline, say "ignore existing assets, start from scratch" so old files do not steer the result.
- **L2 reference**: the user supplies a reference video, URL or screenshots. Extract a named system with the procedure in `references/motion-system.md`. A good reference shows several element types, multiple transitions, text animation and a clear rhythm. A one-trick reference gives a one-trick system. Ask for a better one if it is thin.
- **L2b preset**: no reference. Pick one of the 18 style presets in `references/motion-system.md` (or start from the user's brand colors and logo) and build the system from it.
- **L3**: the system also briefs a video model (`references/other-tools.md`).

Output: `motion.md` (human-readable rules, named system) and `src/motion/tokens.ts` (typed constants: springs, easings, durations, stagger, transitions, palette, type). Start from `assets/motion.md.template` and `assets/motion-tokens.ts`. **Name the system** (for example "scatter and settle") so later prompts reference it in three words.

Verify before you generate. Build a small demo composition that exercises every rule (arrival, overshoot-settle, per-letter text, each named transition). Watch it or render stills. Written rules can look right while the motion feels wrong. Fix rules now, while it is cheap.

### 3. Beat sheet (approval gate)

Fill the per-second table from `assets/beat-sheet.template.md`: time range, what is on screen, motion move (named from `references/move-library.md`), camera, audio event. Pick a structure from `references/video-types.md`. For more than 3 beats, or when a client or other third party approves, also produce a storyboard (stills or a contact sheet of key frames) and a motion sheet (palette, type, move list, camera). Do not build until the user approves. Notes come by scene number. Change only that scene.

### 4. Build

- One `<Composition>` per deliverable and aspect ratio. Scenes are components. Timing comes from a beat grid (`scripts/beatgrid.ts`), never from magic frame numbers.
- Every move comes from `tokens.ts`. No inline springs or durations.
- Copy `assets/LayoutCheck.tsx` to `src/motion/`, wrap each composition in `<LayoutCheck>`, and put `data-check` on text, logos and cards. For vertical video, pass the platform safe zone (`references/platform-specs.md`).
- Define props with a zod schema so copy, colors and logos are parameters. This enables batch variants and editing in Studio.
- Critical text is real DOM text. Never bake it into generated imagery.
- Obey the determinism rules below.

### 5. Audio

Sound design is half the perceived quality. Cut on downbeats, hit SFX on impacts, duck music under voice. The beat grid workflow and the audio-reactive recipe are in `references/remotion-recipes.md` §8. If no audio is supplied, say so. Then use user-supplied or licensed tracks, or deliver silent with a cue sheet (timestamps for hits). Do not make claims about music licensing. For sound effects and a voice-over, follow `references/sound-and-voice.md` and mix with `scripts/sound.ts`.

### 6. QA (always before presenting)

1. `node scripts/lint_determinism.ts src`
2. The layout check at each hero frame (`references/qa-checklist.md` §1).
3. The rest of `references/qa-checklist.md`: stills at every beat boundary and mid-transition, safe zones, reading time, flashing limits, loop seam, audio sync and loudness.

Fix, then render.

### 7. Render and deliver

`npx remotion render <CompId> out/<name>.mp4`. Add `--props`, `--codec`, `--scale` or `--concurrency` as needed. On a laptop or any machine with 16 GB of RAM or less, follow `references/render-safely.md`: one render at a time, Studio stopped, `--concurrency=2` and a memory cap. Stills: `npx remotion still`. Transparent overlays, codecs, per-platform settings and batch rendering are in `references/remotion-recipes.md` §12 and `references/platform-specs.md`. If the sandbox cannot render (no Chrome Headless Shell, no ffmpeg or no network), deliver the project and the exact commands, and say clearly that nothing was rendered. Never imply a render happened when it did not.

Deliver: project files, `motion.md`, tokens, render commands, assumptions, and what to tweak. One paragraph of notes at most.

**Report every missed target.** Measure the delivered file, not an earlier one. If a number is still off after you tried to fix it, say so in the message that delivers the film: the target, the measured value and the reason. For example: "Loudness is -16.9 LUFS, the target is -14, so it plays quieter than other clips." Do the same for a check that you skipped. A note in a log or a file is not enough.

## Determinism rules (hard)

Remotion renders each frame on its own, often in parallel tabs. The output must be a pure function of `frame`.

1. All animation derives from `useCurrentFrame()` and `useVideoConfig()`. Use `interpolate`, `spring`, `Easing` and `interpolateColors`.
2. **Forbidden**: CSS `transition`, CSS `@keyframes`/`animation`, Tailwind `animate-*`/`transition-*`, `setTimeout`/`setInterval`, `requestAnimationFrame`, `Date.now()`, `performance.now()`, `Math.random()`, and `useFrame()` from React Three Fiber. Use `random('seed')` from `remotion` for pseudo-random values. `scripts/lint_determinism.ts` finds these.
3. Use `<Sequence>`, `<Series>` and `<TransitionSeries>` for time. The frame resets to 0 inside a Sequence.
4. Load fonts, images and media through Remotion: `@remotion/google-fonts` or `@remotion/fonts`, `staticFile`, `<Img>`, and `useDelayRender()` for any other async work. Unloaded fonts are the top cause of wrong text metrics.
5. Clamp interpolations (`extrapolateLeft/Right: 'clamp'`) unless you want extrapolation.
6. Keep per-frame work cheap. Memoize generated geometry, cap particles, and avoid large blur and shadow stacks (`references/remotion-recipes.md` §13).
7. Obey the transition rules. A transition is never longer than its neighbor sequences. Two transitions or overlays are never adjacent. Each transition shortens the total by its duration.

## Taste rules (what separates pro from default AI motion)

- Elements **arrive**: translate, scale, mask or wipe, overshoot, then settle. Plain fades are the unbriefed default and read flat. Use a fade only as a deliberate choice.
- Stagger every group entrance. When two or more siblings enter together (words, list items, cards, icons), offset each by `stagger.*` from `tokens.ts`, in reading order or from the focal point. A group that arrives on one frame reads as a slide, not as motion.
- One idea per beat. One word per beat for kinetic type. Cut on the downbeat.
- Easing carries more professionalism than artwork. Use expo or quint out for arrivals, in-out cubic for moves, springs for physical feel. Use linear only for continuous loops and marquees.
- Build hierarchy with scale contrast and rhythm: fast-fast-hold, not constant speed. Hold text long enough to read (`references/qa-checklist.md` §3).
- Restrain the palette: 1 background, 1 ink, 1-2 accents, and one motif that recurs (an accent period, a shape, a line). Motif repetition makes a film, not a slideshow.
- Add depth cheaply: parallax layers, a slow virtual camera push-in per scene, motion blur on fast moves, grain or vignette at the end of the chain.
- Pacing is its own rule class. A system that covers only element behavior yields average pacing. Add rhythm rules (beat lengths, hold ratios, transition variety) to `motion.md`.
- The 12 principles of animation apply to UI and type too. The list with Remotion implementations is in `references/move-library.md`.
- No more than 3 flashes in any one second (WCAG 2.3.1). This limits flash frames, strobes, glitch cuts and fast color flips.

## When the user wants only a prompt (video model or another AI)

Do not render. Read the system file, then write a timestamped prompt per `references/other-tools.md` §5. Keep real text for a Remotion overlay. Video models misspell words.

## Video from the user's own material

Transcript, article, README, thread or slides to video: summarize into 5-9 beats with one claim each. Keep source wording on screen only where the user wants it verbatim. Structures are in `references/video-types.md` §4. Data or CSV to an animated chart: define the one insight first, then animate toward it.

## Reference index (read on demand)

- `references/motion-system.md`: extraction procedure, token schema, 18 style presets, example system
- `references/move-library.md`: 12 principles, named moves by category, with Remotion hints
- `references/product-film.md`: story, real material, style frames, voice-over or no voice, motion blur and checks for promo and launch films
- `references/sound-and-voice.md`: sound sources and licenses, which sound for which event, the mix file, voice-over script, direction and recording, Thai voices and their licenses
- `references/video-types.md`: 8 families, about 54 types, beat skeletons and durations
- `references/platform-specs.md`: sizes, fps, bitrates, safe zones, text size of app screens, loudness and captions per platform
- `references/brief-and-storyboard.md`: brief card, beat sheet, approval gates, client motion sheet, character sheet
- `references/remotion-recipes.md`: TypeScript patterns, beat grid, media, audio, transitions, captions, render commands, performance
- `references/render-safely.md`: concurrency, cache sizes, memory cap per OS and cleanup for local renders
- `references/other-tools.md`: HTML, Three.js, Lottie, Blender, video-model prompting
- `references/qa-checklist.md`: checks, accessibility limits and failure modes
- `scripts/sound.ts` (mixes effects and voice-over), `scripts/lint_determinism.ts`, `scripts/beatgrid.ts`, `assets/*` templates, `assets/LayoutCheck.tsx` (overlap, overflow, safe-area check)
