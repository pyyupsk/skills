# Remotion Recipes (TypeScript)

Patterns for building from a motion system. They target Remotion v4 (checked against v4.0.5xx docs, late 2026). Remotion ships often. Check version-sensitive APIs with the `remotion-docs` skill or <https://www.remotion.dev/docs> before you rely on them. Never invent props.

## Contents

1. Project layout and conventions
2. Composition + props schema
3. Core primitives (reveal, per-letter, stagger)
4. Beat grid
5. Scenes, Series, TransitionSeries
6. Virtual camera and parallax
7. Fonts, text fitting, async work
8. Media, audio, SFX, audio-reactive
9. Captions
10. Shapes, paths, noise, motion blur, 3D
11. Loops
12. Render commands, batch, Lambda, license
13. Performance

## 1. Project layout and conventions

New project: `npx create-video@latest` (add `--skills` to install the agent skills). Add packages with `npx remotion add <package>` so versions match. All `remotion` and `@remotion/*` packages must have the same version.

```tree
src/
  Root.tsx                 registers Compositions
  motion/tokens.ts         the system (assets/motion-tokens.ts)
  motion/primitives.tsx    useReveal, SplitText, Camera
  motion/LayoutCheck.tsx   QA wrapper (assets/LayoutCheck.tsx)
  scenes/Hook.tsx ...      one component per beat group
  compositions/Promo.tsx   assembles scenes + audio
public/                    audio, logos, screenshots (staticFile)
motion.md                  human-readable system
```

Conventions: strict TypeScript. Props typed with a zod schema. Tokens are the only home of magic numbers. In an existing project, follow its lint rules and code style.

## 2. Composition + props schema

```tsx
// Root.tsx
import { Composition } from 'remotion';

import { Promo, promoSchema } from './compositions/Promo';
import { FPS } from './motion/tokens';

export const Root = () => (
  <Composition
    id="Promo"
    component={Promo}
    schema={promoSchema}
    defaultProps={{ headline: 'Ship faster.', accent: '#ff6c00' }}
    durationInFrames={FPS * 30}
    fps={FPS}
    width={1920}
    height={1080}
  />
);
```

```tsx
import { zColor } from '@remotion/zod-types'; // color picker in Studio
// compositions/Promo.tsx
import { z } from 'zod';

export const promoSchema = z.object({ headline: z.string(), accent: zColor() });
export const Promo: React.FC<z.infer<typeof promoSchema>> = ({ headline, accent }) => {
  /* ... */
};
```

Duration from data or audio: use `calculateMetadata` on the Composition. It runs async before the render, so it can fetch data or measure audio, and it returns `durationInFrames`, `props`, and optionally `width`, `height` and `fps`. Different aspect ratios are separate Compositions that share scene components and reflow from `useVideoConfig()`.

## 3. Core primitives

Reveal (overshoot-settle, arrives, does not fade):

```tsx
import { spring, useCurrentFrame, useVideoConfig } from 'remotion';

import { spring as springs, distance } from '../motion/tokens';

export const useReveal = (delay = 0, config = springs.settle) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame, fps, delay, config }); // 0 -> ~1 with overshoot
};

export const Rise: React.FC<{ delay?: number; children: React.ReactNode }> = ({
  delay = 0,
  children,
}) => {
  const p = useReveal(delay);
  return (
    <div
      style={{ transform: `translateY(${(1 - p) * distance.shift}px) scale(${0.92 + 0.08 * p})` }}
    >
      {children}
    </div>
  );
};
```

`spring()` also takes `durationInFrames` (stretch the curve to an exact length), `reverse`, `from` and `to`. `measureSpring({ fps, config })` returns how many frames a spring takes to settle. Use it to size sequences.

Per-letter masked reveal:

```tsx
import { stagger } from '../motion/tokens';

export const SplitText: React.FC<{ text: string; start?: number }> = ({ text, start = 0 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <span style={{ display: 'inline-block', whiteSpace: 'pre' }}>
      {[...text].map((ch, i) => {
        const p = spring({ frame, fps, delay: start + i * stagger.letter, config: springs.snap });
        return (
          <span
            key={i}
            style={{ display: 'inline-block', overflow: 'hidden', verticalAlign: 'bottom' }}
          >
            <span style={{ display: 'inline-block', transform: `translateY(${(1 - p) * 100}%)` }}>
              {ch === ' ' ? ' ' : ch}
            </span>
          </span>
        );
      })}
    </span>
  );
};
```

`[...text]` splits by code point. For scripts with combining marks (Thai, Hindi, Arabic) or emoji, split by grapheme with `Intl.Segmenter` or animate per word, or the marks detach from their letters.

Clamped interpolate:

```tsx
const x = interpolate(frame, [0, 20], [-200, 0], {
  extrapolateLeft: 'clamp',
  extrapolateRight: 'clamp',
  easing: ease.outExpo,
});
```

Colors: `interpolateColors(frame, [0, 20], [palette.ink, palette.accent])`.
Seeded randomness: `import { random } from "remotion"; random("scene-3-particle-" + i)`.
Stagger order: compute the delay from the index, the reverse index, `Math.abs(i - center)`, or `random(seed) * spread`.

## 4. Beat grid

```ts
export const beatFrames =
  (bpm: number, fps: number, offsetSec = 0) =>
  (n: number) =>
    Math.round(offsetSec * fps + (n * 60 * fps) / bpm);
const beat = beatFrames(120, 30); // beat(1) = 15 frames
// Scene starts on the downbeat of each bar: beat(0), beat(4), beat(8) ...
```

`scripts/beatgrid.ts --bpm 120 --fps 30 --bars 8 --offset 0.12` prints the frame numbers. The offset is the time of the first downbeat in the track. Align `<Sequence from={beat(4 * i)}>` to the music. For hits, put an SFX in `<Sequence from={beat(n)}>`. If the BPM is unknown, detect it offline (`aubio tempo`, `librosa.beat.beat_track`) or ask the user. Do not guess silently. Pick fps and BPM that divide well: at 30 fps, 90, 100, 120 and 150 BPM give whole-frame beats.

## 5. Scenes, Series, TransitionSeries

```tsx
import { TransitionSeries, linearTiming, springTiming } from '@remotion/transitions';
import { slide } from '@remotion/transitions/slide';
import { wipe } from '@remotion/transitions/wipe';

import { spring, transition } from '../motion/tokens';

<TransitionSeries>
  <TransitionSeries.Sequence durationInFrames={90}>
    <Hook />
  </TransitionSeries.Sequence>
  <TransitionSeries.Transition
    presentation={slide({ direction: 'from-right' })}
    timing={springTiming({ config: spring.soft, durationInFrames: transition.quick })}
  />
  <TransitionSeries.Sequence durationInFrames={120}>
    <Proof />
  </TransitionSeries.Sequence>
  <TransitionSeries.Overlay durationInFrames={20}>
    <LightLeakOverlay />
  </TransitionSeries.Overlay>
  <TransitionSeries.Sequence durationInFrames={60}>
    <Cta />
  </TransitionSeries.Sequence>
</TransitionSeries>;
```

Total length = sum of sequences - sum of transition durations. Overlays (v4.0.415+) sit centered on the cut and do not shorten anything. Rules: a transition is never longer than the sequence before or after it. Two transitions, two overlays, or a transition next to an overlay are never adjacent. Set the Composition `durationInFrames` to the computed total. `timing.getDurationInFrames({ fps })` returns the length of a timing.

Built-in presentations, each imported from `@remotion/transitions/<name>`: `slide`, `fade`, `wipe`, `flip`, `clockWipe`, `iris`, `cube`, `none`, plus newer ones such as `pushCut`, `blurSlide`, `zoomBlur`, `crossZoom`, `dissolve`, `ripple`, `swap`, `bookFlip` and `filmBurn`. Check the import path of the newer ones in the docs.

Light leak over a cut: `lightLeak()` from `@remotion/effects/light-leak` (v4.0.500+). Put it in the `effects` of a full-frame `<Solid>`, drive `progress` from 0 to 1 over the overlay, and place that component in `<TransitionSeries.Overlay>`.

Plain cuts: `<Series>` with `<Series.Sequence>`. Use `<Sequence layout="none">` when the children position themselves. Add `premountFor={fps}` to sequences that load media, so the asset is ready before the cut.

## 6. Virtual camera and parallax

```tsx
export const Camera: React.FC<{ children: React.ReactNode; from?: number; to?: number }> = ({
  children,
  from = 1,
  to = 1.04,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig(); // inside a Sequence this is the sequence length
  const s = interpolate(frame, [0, durationInFrames], [from, to], { easing: ease.inOutCubic });
  return <AbsoluteFill style={{ transform: `scale(${s})` }}>{children}</AbsoluteFill>;
};
```

Parallax: give each layer a different multiplier of the same camera translation (back 0.3, mid 0.6, front 1.0). Subtle handheld: `noise2D("cam", frame * 0.02, 0) * amp` from `@remotion/noise`.

## 7. Fonts, text fitting, async work

```tsx
// fonts.ts, at module level, never inside a component
import { loadFont } from '@remotion/google-fonts/Inter';
export const { fontFamily, waitUntilDone } = loadFont('normal', {
  weights: ['400', '800'],
  subsets: ['latin'],
});
```

Always pass `weights` and `subsets`. With no arguments, v4 loads every variant, which causes many requests and render timeouts. In v5 both options are required. Load all fonts in one module.

Local or licensed fonts: `loadFont({ family, url: staticFile("Brand.woff2"), weight })` from `@remotion/fonts`.

Fit to width: `fitText({ text, withinWidth, fontFamily, fontWeight })` from `@remotion/layout-utils` returns a font size. `measureText()` returns width and height. Measure only after the font has loaded. Variable font axes: `fontVariationSettings: "'wght' 800"` driven by frame.

Any other async work (fetch, decode, measure) uses the scoped hook. The global `delayRender()` still works but is discouraged.

```tsx
import { useDelayRender } from 'remotion';
const { delayRender, continueRender, cancelRender } = useDelayRender();
```

Every `delayRender` needs a `continueRender` within the render timeout (default 30 s per frame, `--timeout`).

## 8. Media, audio, SFX, audio-reactive

Use `<Video>` and `<Audio>` from `@remotion/media` for new work. They are frame-exact, they render fastest, and they fall back by themselves to `<OffthreadVideo>` or `<Html5Audio>` when a file cannot be decoded (no CORS, unknown codec). `<Html5Video>` and `<Html5Audio>` in `remotion` are the old `<Video>` and `<Audio>`. Keep them only in existing code.

```tsx
import { Audio, Video } from "@remotion/media";
import { interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";

const Music = () => {
  const frame = useCurrentFrame();
  const { durationInFrames: d } = useVideoConfig();
  const volume = interpolate(frame, [0, 15, d - 30, d], [0, 0.7, 0.7, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return <Audio src={staticFile("music.mp3")} volume={volume} />;
};

<Sequence from={beat(8)}><Audio src={staticFile("sfx/impact.wav")} volume={0.9} /></Sequence>
<Video src={staticFile("screen.mp4")} trimBefore={60} durationInFrames={150} objectFit="cover" muted />
```

- Compute `volume` from `useCurrentFrame()`. The `(f) => number` callback still works but is no longer recommended.
- Trim with `trimBefore` and `durationInFrames`. `startFrom`, `endAt` and `trimAfter` are deprecated.
- Set `objectFit` as a prop. CSS `object-fit` does not work, because the video draws to a canvas.
- No reverse playback. `playbackRate` changes the pitch unless `preservePitch` is set.

Ducking under voice-over: lower the music volume (for example to 0.25) while the VO range is active, with a 6-10 frame ramp on each side.

Audio-reactive (`@remotion/media-utils`):

```tsx
const audioData = useWindowedAudioData({
  src: staticFile('music.wav'),
  frame,
  fps,
  windowInSeconds: 10,
}).audioData;
const bins = audioData
  ? visualizeAudio({ fps, frame, audioData, numberOfSamples: 64, optimizeFor: 'speed' })
  : [];
```

`numberOfSamples` is a power of 2. The values are 0..1 per frequency bin, low frequencies first. For beat pulses, average the low bins, threshold them, and smooth with a decay. `useWindowedAudioData` loads only the part around the current frame but needs a `.wav` file. `useAudioData` loads the whole file and works with any format. `visualizeAudioWaveform` draws an oscilloscope line. `createSmoothSvgPath` turns the points into an SVG path.

Sources: use only user-supplied or properly licensed audio. With no audio, ship a cue sheet (frame, event, suggested SFX).

## 9. Captions

`@remotion/captions` uses one `Caption` type (`text`, `startMs`, `endMs`, `timestampMs`, `confidence`). Functions: `parseSrt`, `parseVtt`, `serializeSrt`, and `createTikTokStyleCaptions` (groups words into pages, `combineTokensWithinMilliseconds` sets how many words share a page).

Transcribe to word-level timestamps with one of:

- `@remotion/install-whisper-cpp` (local, free): `toCaptions()`
- `@remotion/whisper-webgpu` (in the browser): `toCaptions()`
- `@remotion/openai-whisper` (API): `openAiWhisperApiToCaptions()`
- `@remotion/elevenlabs` (API): `elevenLabsTranscriptToCaptions()`

Highlight the active word by comparing the current time in ms with each token's `fromMs` and `toMs`. Layout and reading-speed rules are in `references/platform-specs.md` §4. The `remotion-captions` skill has full examples.

## 10. Shapes, paths, noise, motion blur, 3D

- `@remotion/shapes`: `Circle`, `Rect`, `Triangle`, `Star`, `Polygon`, `Pie`, `Heart`, and `make*()` functions that return the SVG path.
- `@remotion/paths`: `evolvePath(progress, path)` for stroke draw-on, `interpolatePath(t, a, b)` for morphs, `getLength`, `getPointAtLength`.
- `@remotion/noise`: `noise2D/3D/4D(seed, x, y, ...)` for flow fields, drift and shake.
- `@remotion/motion-blur`: `<CameraMotionBlur>` and `<Trail>` for fast moves. Both multiply render cost by the sample count.
- `@remotion/three`: `<ThreeCanvas width height>`. Drive meshes from `useCurrentFrame()`, never from `useFrame()`. A `<Sequence>` inside the canvas needs `layout="none"`. Render WebGL with `--gl=angle` (new projects set it in `remotion.config.ts`, SSR passes `chromiumOptions: { gl: "angle" }`). Video textures: `<Video headless>` from `@remotion/media`. `useVideoTexture` and `useOffthreadVideoTexture` are deprecated.
- `@remotion/lottie`: plays Lottie JSON frame by frame.
- `@remotion/effects`: WebGL effects (light leak and others) through the `effects` prop of supported components.

## 11. Loops

A seamless loop has the same state at frame 0 as at frame N (one past the last frame). Drive periodic motion with `(frame / durationInFrames) * 2 * Math.PI` so the phase wraps exactly. Avoid one-way eased moves unless they return. Check by rendering stills at frame 0 and N-1 and comparing them. GIF: `--codec=gif`, `--every-nth-frame=2` for 15 fps, `--number-of-gif-loops` (omit it to loop forever).

## 12. Render commands, batch, Lambda, license

```bash
npx remotion studio                                   # preview and edit props
npx remotion still Promo out/f45.png --frame=45
npx remotion render Promo out/promo.mp4               # H.264, CRF 18
npx remotion render Promo out/promo.mp4 --props=props.json --concurrency=2
npx remotion render Promo out/promo.mp4 --frames=0-90 --scale=0.5   # quick draft
npx remotion render Promo out/promo-4k.mp4 --scale=2  # 4K from a 1080 design
npx remotion render Promo out/overlay.mov --codec=prores --prores-profile=4444 --pixel-format=yuva444p10le --image-format=png   # alpha
npx remotion render Promo out/overlay.webm --codec=vp9 --pixel-format=yuva420p --image-format=png   # alpha WebM
npx remotion benchmark --concurrencies=1,2,3 --frames=0-90 --runs=1   # pick --concurrency
```

- Codecs: `h264` (default), `h265`, `vp8`, `vp9`, `av1`, `prores`, `gif`. Default CRF: H.264 18, H.265 23, VP9 28. `--crf` and `--video-bitrate` exclude each other.
- `--color-space=bt709` matches what YouTube and most players expect. It becomes the default in v5.
- `--hardware-acceleration=if-possible` uses the GPU encoder for H.264, H.265 (and ProRes on macOS). It cannot combine with `--crf`.
- Transparent output needs no background on the composition. Test alpha on a colored background.
- Pass props as a JSON file path on Windows, because inline JSON loses its quotes.
- Per-platform presets: `references/platform-specs.md` §5.
- Local renders on a small machine: `references/render-safely.md` (concurrency, cache sizes, memory cap).

Batch from Node:

```ts
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';

const serveUrl = await bundle({ entryPoint: 'src/index.ts' }); // bundle once, reuse
for (const inputProps of variants) {
  const composition = await selectComposition({ serveUrl, id: 'Promo', inputProps });
  await renderMedia({
    composition,
    serveUrl,
    codec: 'h264',
    outputLocation: `out/${inputProps.slug}.mp4`,
    inputProps,
  });
}
```

`renderStill()` takes the same `composition`, `serveUrl` and `inputProps`, plus `frame` and `output`. For many renders in parallel, use `@remotion/lambda` (AWS) or Cloud Run. Render WebM with alpha locally, because chunked renders can flicker at chunk joins.

License: Remotion is free for individuals and for companies of up to 3 people. Larger companies need a company license, and automated or batch rendering products are billed per render. Point to <https://www.remotion.dev/docs/license/pricing> or the `remotion-license` skill. Do not give legal conclusions.

## 13. Performance

- Video: `<Video>` from `@remotion/media` is the fastest. `<OffthreadVideo>` and `<Html5Video>` are slower.
- These effects run on the GPU, and cloud machines often have none: `box-shadow`, `text-shadow`, CSS gradients, `filter: blur()`, `filter: drop-shadow()`, WebGL, canvas. Replace heavy stacks with pre-rendered images.
- Memoize generated geometry (`useMemo`). Do not recompute noise grids per element.
- Cap particles: a few hundred DOM nodes, thousands on canvas.
- Use `<Img>` from `remotion` (it waits for load) and size images to their display size.
- Since v4.0.534, video renders on Apple Silicon (macOS 15+), most Linux and Lambda pass frames through shared memory, and `--image-format` has no effect there. On Windows, on Intel Macs and for GIFs, `--image-format=jpeg` (default) is faster than `png`. Use `png` there only for alpha. VP8 and VP9 encode slowly.
- Find slow frames with `--log=verbose`. Tune `--concurrency` with `npx remotion benchmark` under a memory cap (`references/render-safely.md`). The first frames per tab are slow by nature.
- While iterating, preview with `--scale=0.5` and `--frames=<range>`.
