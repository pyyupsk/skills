# Storyboard and export a motion preview

Use this when the deliverable is a short video, recording, animated example, or storyboard. Start with the actual audience and publishing surface. Record the intended aspect ratio, approximate duration, whether captions or sound are required, and where the relevant product assets come from. Use synthetic data for a public example.

## Make a beat sheet

Write the opening claim, the action that demonstrates it, and a hold that gives people time to read the result. List what the viewer sees and what triggers each beat. If the video loops, compare the first and last poses. For longer or brand-sensitive work, capture key stills and review the intended appearance before spending time on a full render.

| Time or frame | Visible action                                         | Timing and sound                                    | Check                                  |
| ------------- | ------------------------------------------------------ | --------------------------------------------------- | -------------------------------------- |
| Opening       | Show the product and state that matters                | Hold long enough to orient the viewer               | The opening frame makes sense on mute  |
| Demonstration | Show the action and resulting state                    | Trigger at a known cue and preserve readable motion | The outcome matches the real interface |
| End           | Hold the outcome, show the CTA, or return to the start | Leave room for reading or a seamless cut            | The last frame lands where intended    |

## Match the capture method to the deliverable

- Use the bundled recorder for a short, silent recording of a real page or a self-contained HTML file. The recording is wall-clock WebM and can include page startup. An optional named button or link starts an interaction before the requested hold.
- For frame-accurate scenes, authored transitions, exact loops, or synchronized sound, use the project's render pipeline or a frame-based tool such as Remotion. Drive animation from the frame number, inspect stills at story beats, then render the approved composition. For a new visual style, test a representative full-size frame before committing to the full sequence. [Animate workflow](https://github.com/cth9191/animate#how-it-works) [Remotion frame API](https://www.remotion.dev/docs/use-current-frame) · [Remotion render](https://www.remotion.dev/docs/cli/render)
- When the deliverable specifies MP4, GIF, or audio, use the existing encoder or FFmpeg to export the required format. Choose dimensions and encoding for the destination. Check what the output contains before sharing. [FFmpeg formats](https://ffmpeg.org/ffmpeg-formats.html)

## Record a short preview

The local order-tracking example starts with the current state, then shows the next step, delivery, and the reset. It uses synthetic retail data. A vertical clip can use a 390×844 viewport.

| Cue              | What to see                                              |
| ---------------- | -------------------------------------------------------- |
| Start            | Order confirmed is readable before the next step arrives |
| First arrival    | On the way replaces the previous status and holds        |
| Second arrival   | Delivered replaces On the way and holds                  |
| End of one cycle | Order confirmed returns, ready for another lap           |

These cues are relative to the demo. A live recording can add startup frames before the first action.

```sh
node <skill-dir>/scripts/record.ts <skill-dir>/assets/order-tracking.html /tmp/order-tracking.webm 390x844 5 "Play demo"
ffprobe -v error -show_entries stream=codec_name,width,height:format=duration -of json /tmp/order-tracking.webm
```

The recorder requires Node 24.3+, Playwright, and Chromium. Provide even viewport dimensions and a new output filename. The seconds argument controls the time after loading or the requested action. Use the recorded duration from the exported file for reporting. Verify the first frame, the moment the state changes, and the last frame. For exact timing or audio, use a render pipeline and validate it separately.
