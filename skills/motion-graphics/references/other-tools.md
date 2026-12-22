# Other Tools and Video-Model Prompting

## Contents

1. HTML (single-file, deterministic seek)
2. Three.js and 3D
3. Lottie and SVG
4. Blender
5. Video models (Seedance, Kling, Gemini Omni, Higgsfield, etc.)
6. Mixing: video model + Remotion overlay
7. What a chat-only environment can and cannot do

## 1. HTML (single-file, deterministic seek)

Use when the user wants a shareable page or a quick animation without a Remotion project. Design as a pure function of time so it can be recorded later.

```html
<script>
  const DURATION = 15,
    FPS = 30;
  function render(t) {
    /* set all DOM/canvas state from t (seconds) */
  }
  window.seek = (t) => render(t); // for frame capture
  let start;
  const loop = (ts) => {
    start ??= ts;
    render(((ts - start) / 1000) % DURATION);
    requestAnimationFrame(loop);
  };
  if (!new URLSearchParams(location.search).has('capture')) requestAnimationFrame(loop);
</script>
```

Rules: derive everything from `t`. No accumulating state. Seeded RNG (mulberry32). No CSS keyframes if frame capture is wanted. Honor `prefers-reduced-motion` for interactive pages (not needed for rendered video). Start audio only after a user gesture.
Record to MP4 (needs Playwright + ffmpeg): load page with `?capture`, loop `seek(i/FPS)`, screenshot each frame, `ffmpeg -framerate 30 -i f_%05d.png -c:v libx264 -pix_fmt yuv420p out.mp4`. If these tools or network are missing, deliver the HTML and the capture script, and say video was not rendered.
In claude.ai, publish as an artifact. No localStorage. CDN scripts only from allowed hosts.

## 2. Three.js and 3D

- In Remotion: `@remotion/three` `<ThreeCanvas width height>`. Set camera and meshes from `useCurrentFrame()`, never `useFrame()` or clocks. Load models with `useLoader` (Suspense is handled). Render with `--gl=angle`. A `<Sequence>` inside the canvas needs `layout="none"`. Video textures: `<Video headless>` from `@remotion/media`.
- Standalone: same `seek(t)` approach with `renderer.render` inside `render(t)`.
- Procedural over assets: build geometry in code (extrude shapes, instanced meshes) so it is deterministic and license-clean.
- Lighting: 1 key + 1 rim + environment. Add vignette/grain in post (CSS overlay) for cohesion.
- Beat-triggered light: pulse emissive/point-light intensity from beat grid.
- Performance: instancing, low segment counts, shadow maps sparingly.
- Version note: avoid APIs missing in the installed three version. Check `package.json`.

## 3. Lottie and SVG

For UI micro-interactions (loader, like burst, weather icon). Spec before building: states, easing, duration, loop behavior, export format.

- SVG + SMIL/CSS or JS-driven: ok for web UI (not for frame-rendered video).
- Lottie: author JSON via code (bodymovin schema) or export from tools. Test in `lottie-web`. In Remotion use `@remotion/lottie`.
- Animations: anticipation -> action -> settle. Return to idle for loops. Keep under ~1s for interactions.

## 4. Blender

Use when true 3D/physically based look is required. Claude writes `bpy` scripts: scene, camera path, lights, materials, keyframes by frame, render settings (Eevee for speed, Cycles for quality). Run headless: `blender -b -P scene.py -o //out/frame_#### -a`. Composite text and UI in Remotion over the render. If the sandbox has no Blender, deliver the script and commands, unrendered.

## 5. Video models

Claude's job: write the brief. The user's connected tool renders. Typical flow: system -> timestamped prompt -> (optional storyboard image) -> approve -> generate. Generation costs credits and re-generation costs the same, so approve the text first.

Clip length depends on the model, from about 3 s to 45 s in late 2026. Check the limit before you write the beats. The Gemini API shut down its Veo models in 2026 and names `gemini-omni-1.2-flash` as the replacement. Veo 3.1 stays on Google Cloud.

### Prompt structure (per generation)

```text
PREMISE: one block, what the piece is about and the feeling.
FORMAT: duration, aspect, fps, style of finish (grain, grade).
ASSETS: named list of objects/characters/props/logos that appear (and reference images to attach).
LOOK: palette (hex), materials, lighting, typography notes (taken from motion.md), motif.
CAMERA: lens feel, movement vocabulary (slow push-in, slight orbit, whip-pan), shot sizes.
BEATS (timestamped, every second accounted for):
  0.0-1.5s  ...  what happens, motion move, camera
  1.5-3.0s  ...
AUDIO: music feel/BPM, SFX on hits, VO line verbatim if any.
CONSTRAINTS: no on-screen text rendered by the model (we overlay text), no logos redrawn, no extra characters, keep object scale consistent.
NEGATIVE: things to avoid (watermarks, gibberish text, morphing artifacts).
```

Rules:

- Read the motion system file first. State in the prompt that it was applied (name the system).
- Timestamped beats beat paragraphs of vibes.
- One continuous generation gives continuity. Stitched shots give per-beat control. Decide up front.
- Text inside generated frames is the weakest link (misspellings). Keep critical words out of the prompt's visuals and overlay real text in Remotion afterwards. Accept errors only on throwaway clips.
- Character consistency: pass a character sheet/reference images. Keep wardrobe constant in the prompt.
- Ask whether the user has the model connected (e.g. via an MCP connector). If not, deliver the prompt only.
- Do not claim a model name/version you have not been told is available. Use what the user names.

### Storyboard-first path

Generate a multi-panel storyboard image (e.g. 12 panels) with an image model, approve, then feed it with the prompt to the video model. Use when approvals matter or beats > ~4.

## 6. Mixing: video model + Remotion overlay

Generated clip as background `<Video>` from `@remotion/media` -> Remotion layers: real text, lower thirds, logo, captions, color finishing, SFX/music. Cut on the beat grid. Keeps typography correct and branding exact while using the model for texture.

## 7. What a chat-only environment can and cannot do

- Cannot call external video models unless a connector exists. Deliver prompts.
- If the sandbox blocks downloads (network allow-list), Remotion cannot fetch Chrome Headless Shell, fonts or packages, and renders fail. Deliver the project, install and render commands, and state clearly nothing was rendered.
- Can still produce: motion system, beat sheet, storyboard text, full Remotion source, lint results, stills via other means only if a renderer is available.
- Never claim a render, preview, or visual QA happened without evidence (a produced file you inspected).
