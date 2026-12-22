---
name: grainy-backgrounds
description: Render dark grainy backgrounds with soft fields of colour in WebGL, or layered iridescent waves, edge glows, and radial light streaks as PNGs. Use for grainy gradients, noise gradients, dark textured backgrounds, or Spotify Wrapped-style prismatic waves on covers, banners, heroes, slides, or posts.
license: MIT
compatibility: grain.js needs a browser with WebGL 1. palette.ts needs Node.js 24.3 or later (or Bun) and ffmpeg on the PATH. PNG export needs Node.js 24.3 or later and ffmpeg on the PATH.
---

# Grainy backgrounds

## Vary a PNG render

Each PNG command chooses a fresh seed and prints it after saving. The seed varies the wave geometry and grain. Rainbow waves vary their sweep, ribbon thickness, and pockets of light. Pastel waves vary the centre, ellipse, rotation, and spacing of their bands. It changes the number, position, and shape of the lights for edge glows and streaks. Pass the same seed and options to recreate a render. Seed `2026` uses the original wave compositions.

```sh
node "$skill_dir/render-streaks.ts" ./streaks-custom.png --color ff8844 --size 1440x2560 --intensity 1.2
node "$skill_dir/render-rainbow.ts" ./rainbow-repeat.png --seed 2026
```

- `--color` accepts a six-digit hex colour to tint wave highlights or set the light colour for edge glows and streaks. Edge glows and streaks choose a colour from their palette if you omit it. If using a leading `#`, quote the value.
- `--size` sets the pixel dimensions. The default is `1080x1920`.
- `--intensity` sets the strength of the light from `0` to `2`. The default is `1`.

## Iridescent rainbow waves

Render a 1080 × 1920 PNG with layered rainbow contours, fine grain, and a dark lower half:

```sh
node "$skill_dir/render-rainbow.ts" ./rainbow-waves.png
```

Set `skill_dir` to the path of this skill. Open the full output and zoom to 100% to check that the thin cyan reflections follow the curves and the fine grain remains visible in shadow.

## Pastel waves

Render a 1080 × 1920 PNG with broad cyan, violet, green, and cream bands:

```sh
node "$skill_dir/render-pastel.ts" ./pastel-waves.png
```

Check the thin secondary highlights along the broad bands at 100% and the falloff into the dark lower half at composition scale.

## Edge glows

Render a 1080 × 1920 PNG with seeded pools of light along the edges and an open, dark centre:

```sh
node "$skill_dir/render-edge.ts" ./edge-purple.png --color 5c3dcd
node "$skill_dir/render-edge.ts" ./edge-green.png --color 3b954c
```

Check that the glows soften into the dark centre and the reflected light adds depth near the edges.

## Prismatic light streaks

Render a 1080 × 1920 PNG with tapered rays, coloured fringe, diffuse halos, and small glints around a dark centre:

```sh
node "$skill_dir/render-streaks.ts" ./streaks-purple.png --color 5c3dcd
node "$skill_dir/render-streaks.ts" ./streaks-coral.png --color c94751
node "$skill_dir/render-streaks.ts" ./streaks-green.png --color 3b954c
```

Check the fine fringe and the glints at 100%. At composition scale, check that the rays frame the centre and the halo keeps each colour distinct.

## Soft WebGL gradient

A background, not a picture. It sits behind real work (a site, an app, a screenshot, a video) and makes that work look expensive.

### What it looks like

- Near black ground, `#050505`. Not navy, not charcoal, not a colour with black mixed in.
- 2 or 3 large soft fields of colour. They sit near the edges and corners, and often run past them. The middle and the text stay dark.
- The colours come from the product: its main brand colour, a light accent and a deep shade of the main colour. Or the user names them.
- The edge of each field is sand. Each pixel turns on or off against a jittered threshold (a dither), so the falloff breaks into grains. Never a smooth blur.
- White grain over the whole frame. It is a little stronger on the colour than on the black, like dust catching light. It also hides 8-bit banding, the visible steps a smooth dark gradient gets.
- Motion is almost none. Each field moves about 0.4% of the frame over a 6 second loop. The grain changes every third frame, so the image feels alive like film, not frozen.
- It loops with no visible jump: the last frame matches the first.

The work in front of it is flat: a screenshot or a recording as a plain screen with a hairline and a soft shadow, no device frame, no mockup.

### Taste rules

These break the look. Do not offer them.

- Smooth CSS gradients and mesh gradients without grain
- A solid colour, or one radial glow on a flat colour
- Smoke, domain-warped noise, metallic sheen, or any shader that moves fast
- 3D device mockups (laptop, phone) around the screen
- Purple by default, cream with terracotta, near-black with one acid accent
- Pills, mono labels, middots (·), ALL CAPS eyebrows

### How to make it

Copy `grain.js` from this folder into the project. It is plain WebGL 1 with no dependencies.

```js
import { mountGrain, animate } from './grain.js';

const draw = mountGrain(canvas, {
  colors: ['#3c8fd3', '#e0b07a', '#1d5f8a'], // main, light accent, deep shade (6-digit hex)
  seed: 'cover-1', // a different seed moves the fields
  quiet: [[0, 0.04, 1, 0.16]], // where text sits (0..1, y down), up to 4 boxes
});
draw(0.3); // a still
draw(frame / 360, frame); // frame by frame: a 6 s loop at 60 fps
const stop = animate(canvas, draw); // a live page (see below)
// on unmount: stop(); draw.destroy();
```

1. Pick the colours. If the user gives none, run `node palette.ts <screenshot-or-logo>`. Line 1 is the hex values. The lines after it show OKLCH and which colours it lifted out of mud (lightness 0.45 to 0.75, chroma 0.08 or more). It drops a colour too close to one already picked. If it finds fewer than 3, add the rest by hand: a lighter or deeper shade of the main colour, 0.12 or more apart in OKLab from every other colour (the distance `palette.ts` uses), for example 0.15 apart in OKLCH lightness.
2. Give each image its own seed, such as the file or composition id. The same seed always draws the same image.
3. Mark every text block as a `quiet` box. The shader keeps the light out, with a soft edge. Text on a bright field is the most common failure.
4. Check the text. Render the ground alone, measure the brightest spot behind each text block, and check contrast there. Large text needs 3:1. Use an off-white ink such as `#f4f3f1`, and the same colour at 56% for a softer note.
5. Look at it. Serve this folder with any static server (`npx serve`) and open `preview.html?c=3c8fd3,e0b07a,1d5f8a&seed=x&w=1080&h=1350`. Add `&anim=1` to watch the loop, or `&fallback=1` to see the CSS fallback.

### Live pages

- `animate(canvas, draw)` plays the 6 second loop. It draws one still when the user sets `prefers-reduced-motion: reduce`. It pauses while the canvas is off screen. It keys frames to the clock, so a 120 Hz screen plays at the same speed as a 60 Hz one.
- Resize: set `canvas.width` and `canvas.height` in device pixels, then draw. The shader reads the new size on the next draw. Setting the size clears the canvas, so draw in the same task:

  ```js
  new ResizeObserver(() => {
    const r = Math.min(devicePixelRatio, 2); // cap: a 3x phone screen costs 2.25x the pixels for no visible gain
    canvas.width = canvas.clientWidth * r;
    canvas.height = canvas.clientHeight * r;
    draw(0.3);
  }).observe(canvas);
  ```

  Pass the same `dpr` to `mountGrain` so the grain keeps its size.

- Mobile GPUs: one full-screen pass with no textures is cheap, but pixel count is the cost. Cap the ratio at 2, and on a large hero cap total pixels near 1920 x 1080 x 4.
- A page builds a new WebGL context each time it mounts. Browsers keep only a few live contexts (about 16 on desktop Chrome, 8 on Android), so call `draw.destroy()` on unmount.

### CSS fallback

`mountGrain` throws when WebGL is missing. Catch it, and copy `fallback.css` from this folder instead. It has grain and fields, but smooth edges, not sand, and no motion. Give the element the class `grain-fallback` and set `--c0`, `--c1`, `--c2` to the three colours.

Move the gradient centres to suit the layout. Keep the middle and the text dark.

### Renders and video

- Size the canvas in device pixels (CSS size times the render scale) and pass `dpr`. The grain then keeps its size at any scale, and a 2x render stays sharp.
- Draw synchronously each frame, before the frame is captured. In Remotion, mount once in a `useLayoutEffect` keyed on the options, call `draw(frame / durationInFrames, frame)` in `useLayoutEffect`, and call `draw.destroy()` in the cleanup.
- Headless Chrome needs a GL backend for WebGL. With no GPU (CI, servers, Lambda) use SwiftShader through ANGLE: in Remotion, `--gl=swangle` or `chromiumOptions: { gl: 'swangle' }`. In Playwright or Puppeteer, launch with `--use-angle=swiftshader --enable-unsafe-swiftshader`.
- The shader uses `preserveDrawingBuffer: true` so screenshots and frame capture see the image.
- Grain is costly to encode, because noise does not compress. A 6 second 2160 x 2700 loop is 40 to 100 MB in H.264 at `-crf 20`. With x264, add `-tune grain` so the encoder keeps the grain instead of smearing it, and raise the crf if the file must be smaller. AV1 film grain synthesis in SVT-AV1 needs two flags: `--film-grain <1-50> --film-grain-denoise 1` removes this grain before encoding and adds its own on playback, so the look changes. Use it only when size matters more than the exact grain. `--film-grain` alone does not remove the source grain, so synthetic grain lands on top of it.
- Platforms re-encode uploads and smear fine grain. Check the uploaded result, not only the local file.
- Platforms crop. A banner often shows only a middle band of its file on a phone. Keep text and the main work inside the part that shows.

### References

Paper Shaders `GrainGradient` (shaders.paper.design) is a similar effect with more shapes. Use it when the project already depends on React and wants presets more than this exact look.
