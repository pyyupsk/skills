# Video Types and Beat Skeletons

Pick the type, take its skeleton, then fill beats in the beat sheet. Durations are defaults at 30fps. Adjust to brief. Always end with a lockup/CTA hold of 1.5-2.5s unless a loop.

## Contents

1. Product and marketing (11)
2. Explainer and education (6)
3. Data and information (7)
4. Repurposing (7)
5. Brand and identity (7)
6. YouTube and creator (9)
7. Live streaming (4)
8. Interface and presentation (3)
9. Aspect ratios and platform notes

## 1. Product and marketing

Types: SaaS promo, screenshots-to-video, feature highlight, website hero loop, animated ad, testimonial, comparison, product showcase, app store preview, launch teaser, integrations.

For a promo or launch film, start from `product-film.md`. Use this skeleton only when the user asks for a plain feature overview.

Skeleton (SaaS promo, 30-45s):

1. 0-3s Hook: pain or bold claim, one word per beat
2. 3-8s Problem: messy state, chaos motion (scatter)
3. 8-12s Turn: product name lockup lands, accent flash
4. 12-30s Proof: 3 feature beats, each = headline + real UI screenshot + one callout (zoom-to-feature)
5. 30-38s Result: metric count-up or before/after wipe
6. 38-42s CTA: lockup, URL, accent period

Variants: feature highlight = skip 1-3, one feature in 3 beats, 10-15s. Website hero loop = 6-10s seamless loop, no text change at seam. Launch teaser = 10-15s, withhold the product name until last 2s. Integrations = hub-and-spoke: logo orbit converging on the hub. Only use logos the user provides. Testimonial = quote (type) + attribution + subtle motion, 8-12s. Comparison = split screen, wipe-reveal winner, 15-25s.
Rule: use real screenshots/recordings. Do not invent product UI as real.

## 2. Explainer and education

Types: explainer, how it works, tutorial, whiteboard, concept lesson, course opener.

Skeleton (explainer, 60-90s):

1. Question hook (what are we answering)
2. Mental model in one visual (diagram or metaphor)
3. Walk through 3-5 steps, each: label, diagram change, highlight, one sentence
4. Edge/gotcha beat
5. Recap in one frame
   Rules: one new idea per scene. Build diagrams incrementally (draw-on). Keep a persistent anchor object so viewers keep orientation. Narration/captions timing drives scene length (use `calculateMetadata` from audio length).
   Whiteboard: stroke-on draws, wobble, paper bg. Course opener: 8-12s title + instructor/topic lockup.

## 3. Data and information

Types: infographic, data story, leaderboard, timeline, year in review, top-N countdown, map/route.

Skeleton (data story, 30-60s): headline insight -> context (axes draw) -> series animates toward the insight -> highlight pass + annotation -> takeaway number -> source line.
Countdown: N..1 with escalating energy and scale. #1 gets the longest hold. Leaderboard: rank swaps via spring on `translateY`. Timeline: scrubbing marker with eras as chapters. Map route: see `remotion-maps` skill. Camera follows route.
Rules: source and date on screen. Axes labeled. Never truncate axes silently. Animate to reveal, not to decorate. Use user-provided data only. Do not invent figures.

## 4. Repurposing

Types: transcript-to-video, podcast audiogram, quote card, article-to-video, thread-to-video, slides-to-motion, README demo loop.

Procedure: extract 5-9 claims -> one beat per claim (headline <= 8 words) -> choose visual per beat (diagram, quote, number, code) -> captions/VO sync.

- Audiogram: waveform/spectrum (`visualizeAudio`), captions, speaker avatar, 15-60s.
- Quote card: 6-10s, kinetic reveal of the quote, attribution last.
- Slides-to-motion: keep each slide's content, replace cuts with transitions from the system, add one animated element per slide.
- README demo loop: terminal typing + output, 8-15s loop, real commands only.
- Transcript-to-video with captions: use `@remotion/captions` (see `remotion-captions` skill). Word-level highlight.

## 5. Brand and identity

Types: showreel, logo reveal, kinetic typography, lower thirds, event promo, loop/GIF, transition pack.

- Logo reveal (3-6s): build-up (shape/line draws) -> hit (impact + sound) -> settle -> hold 1s. Use user's SVG. Never redraw a logo from memory. Provide transparent variant.
- Lower thirds (4-6s, transparent): in 10-12 frames, hold, out 8-10 frames. Name + title. Export alpha.
- Kinetic typography (15-30s): one word per beat on the beat grid, scale contrast, color flips on accents.
- Showreel (15-60s): 6-12 shots, escalating tempo, strongest shot last, outro lockup.
- Transition pack: 6-10 named transitions, each 12-20 frames, delivered as reusable components/alpha clips.
- Loop/GIF: first frame == last frame state. Test the seam.

## 6. YouTube and creator

Types: YouTube intro, YouTube outro, subscribe reminder, chapter cards, hook title card, sponsor bumper, code demo, short-form reel, announcement.

- Intro (3-6s): channel lockup, fastest possible, sound sting.
- Outro (10-20s): end-screen safe areas (leave space for video suggestion boxes), CTA.
- Hook title card (1-3s): the promise, huge type, cut on beat.
- Chapter cards (2-3s each): number + title, consistent move.
- Sponsor bumper (3-5s): "sponsored by" + logo, calm, no tricks.
- Code demo: typing animation with syntax highlight, line highlight pass, zoom to relevant lines. Use real code.
- Short-form reel (9:16, 15-45s): hook in first 1s, caption word highlight, cut every 1-2s, safe zones.
- Announcement: date/time + what + where, countdown option.

## 7. Live streaming

Types: starting soon, be right back, stream ending, stream alert.
Loopable (starting soon/BRB: 10-30s loops, seamless, low CPU), stream alert (3-5s, transparent, on-trigger, distinct sound), ending (end card + socials). Deliver as alpha WebM where overlay is needed.

## 8. Interface and presentation

Types: UI micro-interaction, onboarding loop, animated slides.

- Micro-interaction (0.4-1.2s): anticipation -> action -> settle. Export Lottie/SVG if for product (`other-tools.md`).
- Onboarding loop (6-12s): the 3-step flow as a looping demo.
- Animated slides: 16:9, per-slide arrival of key element only. Do not animate everything.

## 9. Aspect ratios and platform notes

| Format                                                                                                    | Size      | Use                                                                                      |
| --------------------------------------------------------------------------------------------------------- | --------- | ---------------------------------------------------------------------------------------- |
| 16:9                                                                                                      | 1920x1080 | YouTube, web, decks                                                                      |
| 9:16                                                                                                      | 1080x1920 | Reels, Shorts, TikTok. Platform UI covers the top and bottom, see `platform-specs.md` §2 |
| 1:1                                                                                                       | 1080x1080 | feed posts                                                                               |
| 4:5                                                                                                       | 1080x1350 | Instagram and Facebook feed portrait                                                     |
| 4K                                                                                                        | 3840x2160 | only if requested. Render with `--scale=2` from a 1080 design                            |
| Bitrates, fps limits, loudness and caption rules per platform are in `platform-specs.md`.                 |
| Default fps 30. Use 60 for UI-smooth or kinetic type if requested (token times scale by fps via `sec()`). |
| Define one composition per aspect. Reflow layout from `useVideoConfig()` rather than duplicating scenes.  |
