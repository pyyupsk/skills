---
name: site-recorder
description: Record a live website into a smooth mp4, webm or gif (and stills), frame by frame on virtual time, with a chosen scroll - down and back for a seamless loop, all the way to the bottom, to one point, no scroll, or custom steps. Use when a promo, a portfolio post, a store listing, a demo, a README gif or a Remotion composition needs real footage of a site, when the user says "อัดเว็บ", "record the site", "screen recording of the website", "scroll video", or when a normal screen recording stutters or races ahead of the page.
license: MIT
compatibility: Requires Node.js 24.3 or later (it runs .ts files directly) or Bun, Playwright with Chromium installed in the project you run it from, and ffmpeg on the PATH.
---

# Site recorder

`record.ts` in this folder opens the site in Playwright and takes one screenshot per frame. JS time (`Date`, timers, `requestAnimationFrame`, `performance`) runs on Playwright's fake clock, and every CSS and Web Animation is paused at the same virtual time before each shot. The page moves exactly one frame between shots, so the clip is smooth at 60 fps even when a screenshot takes half a second. A screen recording or Playwright's `recordVideo` cannot do this: they capture real time, so slow frames drop or stutter.

```sh
node <skill folder>/record.ts https://example.com out/site.mp4 --mode loop
```

`<skill folder>` is the folder this file is in, for example `~/.claude/skills/site-recorder`. Run the command from a project that has Playwright (`npm i -D playwright && npx playwright install chromium`), or with Playwright installed globally. It needs ffmpeg on `PATH`. Run it with no arguments to print every option.

## Pick the scroll

Ask the user which motion they want if they did not say. Then pick the mode:

| Mode    | What happens                                                 | Use for                                        |
| ------- | ------------------------------------------------------------ | ---------------------------------------------- |
| `loop`  | Hold, down to `--to`, hold, back to the top, hold            | A video that loops with no jump. Default       |
| `down`  | Hold, down to the bottom at `--speed` px/s, hold at the end  | A full tour of a long page                     |
| `to`    | Hold, down to `--to`, hold there                             | Reveal one section and stop on it              |
| `still` | No scroll                                                    | A page whose hero moves on its own             |
| `steps` | Your own list: `hold:1.4,scroll:600:1.6,hold:1,scroll:0:1.6` | Anything else: several stops, a pause mid-page |

- `--to` and a `scroll:` step take pixels (`600`) or a fraction of the page height (`0.4`). A target past the bottom stops at the bottom. The default `--to` is one screen down.
- `--seconds` sets the length of `loop`, `to` and `still` (default 6). `--hold` sets each pause (default 1.2 s), and short clips shrink the holds to fit. `down` takes its length from `--speed` (default 400 px/s).

## Pick the speed curve

Every scroll move uses `--ease`. If the user did not name a curve, pick it with them (the `motion-curves` skill helps if it is installed). The default, `cruise`, speeds up gently, keeps a steady speed through the middle, and slows down gently before it stops. It reads like a person scrolling, and a stop never looks like a jolt.

```text
cruise, ramp 0.25:  speed  ▁▅▇█████▇▅▁
easeInOutCubic:     speed  ▁▂▅▇██▇▅▂▁   (no steady middle)
```

- `--ramp` sets how much of each move is spent speeding up, and the same again slowing down. `0.25` (default) is a quarter each way. `0.1` is quick to reach speed. `0.5` has no steady part.
- For a curve from [easings.net](https://easings.net/), pass its in-out name: `easeInOutSine`, `easeInOutQuad`, `easeInOutCubic`, `easeInOutQuart`, `easeInOutQuint`, `easeInOutExpo` or `easeInOutCirc`. `linear` keeps one speed from start to stop.
- Ease-in or ease-out only curves are left out on purpose: a scroll that starts or stops at full speed looks like a cut.

## Pick the size

| `--viewport` | Page size       | Output            | Use for                                              |
| ------------ | --------------- | ----------------- | ---------------------------------------------------- |
| `desktop`    | 1440 x 900 @4/3 | 1920 x 1200       | Default                                              |
| `wide`       | 1440 x 810 @4/3 | 1920 x 1080       | 16:9 video                                           |
| `phone`      | 390 x 844 @2    | 780 x 1688        | Mobile layout, touch on                              |
| `WxH@scale`  | your own        | W*scale x H*scale | For example `1440x1200@4/3` for a tall desktop panel |

The scale is the device pixel ratio: the page lays out at `WxH` and renders sharper. Record bigger than it will be shown: a clip shown at 1000 px wide wants about 2000 px of source. `--width` scales the output down after recording.

## Pick the format

The output file's extension picks the format.

| Extension | Codec                       | Notes                                                                                        |
| --------- | --------------------------- | -------------------------------------------------------------------------------------------- |
| `.mp4`    | H.264, yuv420p, faststart   | Plays everywhere. `--crf` default 18 (0 to 51, lower is bigger)                              |
| `.webm`   | VP9, constant quality       | Smaller than mp4 for the same look. `--crf` default 32 (0 to 63)                             |
| `.gif`    | 256-colour palette per clip | For a README. Scaled to 800 px wide unless you set `--width`. Frame rate drops to 50 or less |

A GIF stores each frame delay in hundredths of a second, and browsers play a delay under 2/100 s at 10 fps. The script picks the nearest safe rate (60 becomes 50, 30 becomes 25). A GIF gets big fast: keep it short and narrow.

## Get the page ready

The page loads on real time first (a few seconds), then the clock pauses and recording starts. These options act in that window, in this order:

- `--wait-for "selector"`: wait until this element exists (an app that renders after a fetch).
- `--hide "selector"`: hide it with `display:none` (a chat bubble, a sticky promo bar). Repeat for more.
- `--preload`: scroll the whole page once, one screen at a time, then go back to the top. Lazy images and sections that load on scroll (`IntersectionObserver`) are in place before recording. A side effect: reveal-on-scroll animations play during the preload, so the recording shows those sections already revealed. Leave `--preload` off when the reveals are the point of the clip.
- `--click "selector"`: click it (a cookie banner's accept button). Repeat for more. A click that fails prints a warning and recording goes on.
- `--poster file.jpg`: replace every `<video>` with this image.

Images with `loading="lazy"` always switch to eager loading, and the script waits up to 10 s for every image to finish.

## Problems and fixes

- **A cookie banner covers the page.** Click its accept button with `--click`. Hiding it with `--hide` also works, but some banners lock the page scroll until you accept.
- **The site changes on a timer (a hero slideshow), so the scroll back shows a different picture.** Add `--boomerang 3`. It records only the first 3 s and plays them backward, so the clip ends where it started.
- **A `<video>` records black or frozen.** Virtual time freezes video playback. Add `--poster frame.jpg` with a still of that video.
- **"the page does not scroll".** The site scrolls inside an element, not the window (common in web apps and full-page sliders). Find the element that has `overflow: auto` and pass it with `--scroller "main"`.
- **Images pop in during the scroll.** Add `--preload`.
- **The site uses a smooth-scroll library (Lenis, GSAP ScrollSmoother).** It works as it is: these libraries follow the native scroll position, and their `requestAnimationFrame` loop runs on the fake clock. Content that lags behind the scroll on purpose still lags, the same as in a browser.
- **Canvas or WebGL animation.** It works when it is driven by `requestAnimationFrame` or timers, because those run on the fake clock. That clock fires `requestAnimationFrame` every 16 ms, so at 60 fps a few frames get two callbacks. Motion based on time stays correct. Motion that adds a fixed step per callback runs about 4% fast. A worker or a `<video>` texture does not follow virtual time.
- **You also need still images, such as a cover or a thumbnail.** Add `--still 0:out/first.jpg`. The frame at second 0 of a `loop` is also its last frame.
- **The file is too big.** Raise `--crf`, use `.webm`, or set `--width`. Lower `--fps` only for a preview.
- **The page sends you somewhere else or shows "not found".** The script warns on an HTTP error. Check the URL in a browser first. Product pages move.

## After recording

Look at the first, a middle and the last frame before you use the clip. For a `loop`, the first and last frame must match.

```sh
ffmpeg -v error -i out/site.mp4 -vf "select='eq(n\,0)+eq(n\,180)+eq(n\,359)',scale=480:-1,tile=3x1" -frames:v 1 check.jpg
```

Change `180` and `359` to the middle and last frame numbers of your clip (the script prints the frame count). Then use the clip as it is, or put it inside a frame. A Remotion `<OffthreadVideo>` plays it in sync with the composition, and a `loop` of the same length as the composition loops with it.
