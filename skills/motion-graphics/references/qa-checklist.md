# QA Checklist and Failure Modes

Run before presenting. Check actual output (stills/video), not just code. If you did not render, say QA was code-level only.

## Contents

1. Automated
2. Visual checks at specific frames
3. Timing and pacing
4. Audio
5. Accessibility
6. Delivery
7. Failure modes with fixes

## 1. Automated

```bash
node scripts/lint_determinism.ts src        # forbidden non-deterministic patterns
npx tsc --noEmit                             # types
npx remotion compositions                    # compositions register, durations sane
```

Fix every lint finding, or allow it with `// lint-ok: reason` on the same line (e.g. a CSS transition inside a non-rendered UI chrome).

Layout check, before you look at any still. `assets/LayoutCheck.tsx` measures every visible `[data-check]` element in the browser and fails the render on overlap, overflow (content larger than its box) or a box outside the safe area (6% of the shorter side by default). For vertical video, pass the platform insets in px: `safe={{ top: 269, bottom: 672, left: 65, right: 65 }}` (`platform-specs.md` §2). It runs only when `REMOTION_LAYOUT_CHECK=1` is in an env file, so normal renders and Studio stay unchanged.

```bash
echo REMOTION_LAYOUT_CHECK=1 > layout.env
for f in <hero frame of each beat>; do
  npx remotion still <CompId> out/check-$f.png --frame=$f --env-file=layout.env || echo "FAIL frame $f"
done
```

The failing render prints one line per problem, for example `overlap: div "Hello" and div "World"`. Check hero frames only. A mid-transition frame overlaps on purpose. Mark only elements that must never touch. Text on its own card is fine because a parent and its child are not compared. Elements with opacity under 0.05 are skipped.

## 2. Visual checks at specific frames

Render stills (`npx remotion still <Id> --frame=N`) at:

- first frame and last frame (loop seam, title safe)
- each beat's hero frame (full state of the scene)
- middle of each transition (both scenes visible, no flashes of unstyled content)
- the longest text moment (reading, wrapping, clipping)
- any frame with heavy effects (blur, particles) for artifacts

Look for: text clipped or wrapped unexpectedly, overlaps, off-center from math errors, key content outside the safe zone (`platform-specs.md` §2), app text under its minimum size in a vertical film (`platform-specs.md` §2), low contrast (WCAG AA: 4.5:1 for body text, 3:1 for large display text), logo distortion, blurry upscaled assets, wrong font (fallback showing), flash of black between scenes, elements popping instead of arriving.

## 3. Timing and pacing

- Reading time per text beat: at least 0.3 s + 0.06 s per word, and no faster than 17-20 characters per second. Kinetic one-word beats are exempt but need at least 6-8 frames at 30 fps.
- Reading time in Thai: Thai has no spaces between words, so do not count words. Count the characters without the vowels and tone marks above and below the line, and hold the text for at least 0.3 s + 1 s per 17 characters. For example, "ของลด 11.11 ฿-1,590" has 19 characters and needs 1.4 s. 17 is the limit for adult programs in the Netflix Thai guide, and the 0.3 s to find the text is a rule of this skill. Count with `[...text.replace(/\p{Mn}/gu, '')].length`.
- Start the reading time when the text stops moving and is sharp. In a fast list, compute it for each item. If an item is too fast, show fewer items or make the text shorter. If you keep it on purpose, report it as a missed target.
- Hold ratio roughly matches the system. No scene is wall-to-wall motion unless the tone demands it.
- Energy arc exists: intro -> build -> peak -> release. Peak not at the very start unless it is a hook.
- Transitions: varied within the allowed family, none longer than neighbors, none adjacent.
- Total frames equals `durationInFrames`. No trailing blank frames. Final hold present.
- Cuts land on beats (use beat grid values, not eyeballed frames).

## 4. Audio

- No clipping. Master to -14 LUFS integrated and -1 dBTP true peak for web and social. Measure with `ffmpeg -i out.mp4 -af ebur128=peak=true -f null -`. Broadcast targets are in `platform-specs.md` §3. If you mix without `scripts/sound.ts`, a single gain step before a limiter lands too low, because the limiter takes some of the gain back. Raise the gain and measure again until the value is within 0.5 of the target.
- SFX frames match hit frames in the beat sheet. No SFX stacking into mud.
- Music ducks under voice. Fades in and out.
- Audio length equals video length. No click at the loop point for loops.
- Licensing: only supplied or properly licensed audio.

## 5. Accessibility

- Flashing (WCAG 2.3.1, Level A): no more than 3 flashes in any one second. A flash is a pair of opposite luminance changes of 10% or more where the darker state is below 0.80 relative luminance. Saturated red flashes count separately and are worse. A flash passes when it covers less than 25% of any 10 degree field of view. At 1024x768 that field is 341x256 px, so the limit is about 21,800 square px. Check flash frames, strobes, glitch cuts, `pushCut`, color-burn flashes and beat-synced light pulses. Step through frames in the hottest second.
- Captions for every spoken word, burned in for social. Ship a sidecar `.srt`/`.vtt` where the platform accepts it.
- Key information is never in color alone. Pair color with shape, label or position.
- No important text faster than the reading-time rule above.
- Web pages that animate on load honor `prefers-reduced-motion`. A rendered video file cannot, so keep large-area motion and parallax calm in content that autoplays.

## 6. Delivery

- File plays. Check with `ffprobe out.mp4`: `yuv420p`, BT.709, the expected fps and size, an audio track if the platform needs one.
- Measured values (loudness, true peak, length, size) come from the delivered file. Tell the user each one that misses its target, with the target, the value and the reason.
- Each upload meets its platform limits (`platform-specs.md` §1).
- Each requested aspect ratio rendered. Each from its own composition.
- Alpha deliverables tested on a colored background.
- File size reasonable. Offer a lower-bitrate variant if large.
- Include: project, `motion.md`, tokens, render commands, assumptions, known issues.

## 7. Failure modes with fixes

| Failure                                    | Cause                                                       | Fix                                                                                                                                                         |
| ------------------------------------------ | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Misspelled/garbled text in generated video | model weakness                                              | overlay real text in Remotion. Keep text out of the model prompt                                                                                            |
| Output looks generic, ignores brand        | model never read the system file                            | confirm it opened `motion.md`/`tokens.ts`. Reference by name. Paste key rules in prompt                                                                     |
| "Model has no taste"                       | old design files steering the run                           | say "ignore existing assets, start from scratch" for baselines. Isolate in a clean folder                                                                   |
| Thin system, thin results                  | one-trick reference                                         | pick a richer reference (multiple transitions, text moves, rhythm)                                                                                          |
| Flat pacing despite good elements          | system covers elements only                                 | add rhythm rules: beat length, hold ratio, cut cadence, energy arc                                                                                          |
| Later runs copy earlier runs               | iteration contamination                                     | say "ignore pre-existing iterations" when you want fresh                                                                                                    |
| Text metrics wrong / jumpy layout          | font not loaded when measured                               | `loadFont` from `@remotion/google-fonts` or `@remotion/fonts` at module level, with `weights` and `subsets`                                                 |
| Render times out on frame 0                | `delayRender` never continued, or a font loads every weight | pair every `delayRender` with `continueRender`, narrow `loadFont`, raise `--timeout` only last                                                              |
| Video frames drift or stutter              | old `<Html5Video>`                                          | use `<Video>` from `@remotion/media`                                                                                                                        |
| Three.js scene black or frozen             | default GL or `useFrame`                                    | `--gl=angle`, drive from `useCurrentFrame()`                                                                                                                |
| Seizure risk                               | strobe or flash cuts faster than 3 per second               | spread flashes out, shrink the area, or drop to a dip                                                                                                       |
| Platform UI covers the CTA                 | design ignored the safe zone                                | use the `platform-specs.md` insets in `LayoutCheck`                                                                                                         |
| Flicker/different frames per render        | non-determinism                                             | run lint. Remove `Math.random`, CSS animation, timers                                                                                                       |
| Slow renders / timeouts                    | heavy filters, huge DOM, big images, no GPU                 | reduce blur/shadows, canvas for dense scenes, resize assets, `npx remotion benchmark` for concurrency (`render-safely.md`), `--log=verbose` for slow frames |
| Desktop freezes or render killed           | too many tabs, big video cache, no cap                      | `--concurrency=2`, cache flags and a memory cap per `render-safely.md`                                                                                      |
| Transition error / wrong length            | broke transition rules                                      | shorter transition than neighbors. No adjacent transitions. Recompute total                                                                                 |
| Plain fades everywhere                     | default model habit                                         | forbid fades in system. Use translate/scale/mask arrivals                                                                                                   |
| Group pops in on one frame                 | no stagger on siblings                                      | offset each sibling by `stagger.*`. See taste rules                                                                                                         |
| Text under a card, clipped or off the edge | nobody measured the layout                                  | run the layout check on every hero frame                                                                                                                    |
| Everything centered and symmetric          | default layout                                              | use grid/asymmetry. One dominant element per frame                                                                                                          |
| Robot-sounding, over-bouncy motion         | spring too soft/low damping everywhere                      | restrict overshoot to hero elements. Use `soft` spring for secondary                                                                                        |
| Music and cuts out of sync                 | frames eyeballed                                            | derive from BPM. Verify offset (first downbeat time) and apply it                                                                                           |
| Loop has a visible jump                    | state mismatch at seam                                      | periodic functions with exact period. Compare stills 0 and N-1                                                                                              |
| User cannot open result                    | file not presented or format wrong                          | provide mp4 + project. Confirm codec                                                                                                                        |
| Claimed render but none happened           | sandbox limits                                              | say what was and was not run. Give commands                                                                                                                 |
