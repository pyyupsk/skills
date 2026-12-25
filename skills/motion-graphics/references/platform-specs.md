# Platform Specs, Safe Zones, Loudness, Captions

Platforms change their limits often. These numbers were checked in late 2026. Before a paid campaign or a hard deadline, confirm them on the platform's own help or ads page.

## Contents

1. Sizes and export settings
2. Safe zones for vertical video
3. Loudness
4. Captions
5. Remotion settings per target

## 1. Sizes and export settings

Default for every target: MP4, H.264, `yuv420p`, AAC 48 kHz, BT.709 color, constant fps. Design at 1080 on the short side and use `--scale` for larger output.

| Target                    | Size                                              | fps                                    | Limits and notes                                                                                                                       |
| ------------------------- | ------------------------------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| YouTube                   | 1920x1080 (16:9), 3840x2160 for 4K                | match the source: 24, 25, 30, 50 or 60 | 1080p SDR bitrate: 8 Mbps at 24-30 fps, 12 Mbps at 48-60 fps. 4K: 35-45 Mbps / 53-68 Mbps. Audio AAC-LC stereo 384 kbps.               |
| YouTube Shorts            | 1080x1920 (9:16)                                  | 30 or 60                               | Same encode as YouTube.                                                                                                                |
| Instagram Reels / Stories | 1080x1920 (9:16)                                  | 30                                     | Meta recommends 1440x2560 for ads. Feed portrait is 1080x1350 (4:5).                                                                   |
| TikTok                    | 1080x1920 (9:16)                                  | 30 or 60                               | H.264.                                                                                                                                 |
| X                         | 1920x1080, 1080x1080, or portrait up to 1200x1920 | max 40 on web upload                   | Max 25 Mbps. Free accounts: 140 s, 512 MB. H.265 is rejected. Not confirmed on X's help page. API uploads: max 60 fps, 20 min, 512 MB. |
| LinkedIn (organic)        | 1920x1080, 1080x1080, 1080x1350, 1080x1920        | 10-60                                  | 3 s to 15 min, max 5 GB, max 30 Mbps. Ads: MP4, max 500 MB, under 30 fps.                                                              |
| Web hero loop             | 1920x1080 or smaller                              | 30                                     | MP4 H.264 plus WebM VP9 fallback, no audio, target under 5 MB.                                                                         |
| GIF                       | 480-800 px wide                                   | 12-15 (`--every-nth-frame=2` from 30)  | No audio. Use MP4 where the host plays it.                                                                                             |

## 2. Safe zones for vertical video (1080x1920)

Platform UI covers the top (account name, ad label), the bottom (caption, CTA) and a right column (like, comment, share).

| Use                                                     | Top | Bottom | Left | Right                                       |
| ------------------------------------------------------- | --- | ------ | ---- | ------------------------------------------- |
| Ads on Reels / Stories (Meta Ads Guide: 14% / 35% / 6%) | 269 | 672    | 65   | 65                                          |
| TikTok in-feed ads                                      | 240 | 660    | 120  | 120, and 300 in total below y = 840 (icons) |
| YouTube Shorts                                          | 288 | 672    | 48   | 192                                         |
| Organic posts on all three (measured, not published)    | 250 | 420    | 60   | 140                                         |

Rules:

- TikTok publishes its zone as template files, not as numbers. The TikTok row comes from third-party measurements. Check an ad against the current template.
- For ads, or one master for every platform, use the conservative row: keep key text between y = 270 and y = 1250.
- For organic posts, the measured row is enough.
- Background and motion can fill the whole frame. Only text, logos and faces need the safe area.
- 16:9: keep key content 5% inside each edge. A YouTube end screen uses the last 5-20 s. Leave room for its elements.

Pass the zone to `LayoutCheck`: `<LayoutCheck safe={{ top: 269, bottom: 672, left: 65, right: 65 }}>`.

### Text size of app screens (1080x1920)

A phone shows the 1080 px frame about 390 points wide, so 1 point is about 2.8 px. An app screen inside a phone frame is smaller than the real app, and its labels get too small first. In one test film, a 390 px wide app filled 780 px of the frame. Its small labels became about 22 px, which is 8 points on the phone of the viewer.

| Text in the app screen                                | Minimum height of the font in the frame |
| ----------------------------------------------------- | --------------------------------------- |
| Text that the story needs: an amount, a button, a row | 44 px (16 points)                       |
| Other text that stays sharp                           | 30 px (11 points)                       |
| Text under 30 px                                      | Crop it out, blur it or cover it        |

These limits are a rule of this skill, not of a platform. 11 points is also the smallest text size in Apple's design guidelines for iOS.

- Compute it before you build: font size in the app x width of the screen in the frame / width of the app viewport. For example, 16 px x 780 / 390 = 32 px, which is too small for text that the story needs.
- If the text is too small, move the camera closer to the part that matters. Other fixes are to let the phone run off the edge of the frame, or to capture the app in a narrower viewport or with larger system text. Do not enlarge one label inside a real screen.
- Measure at the moment when the viewer must read, with the scale of the camera included.
- Look at one still at 390 px wide: `ffmpeg -i still.png -vf scale=390:-1 phone.png`. View it at 100%.

## 3. Loudness

| Target                       | Integrated loudness | True peak |
| ---------------------------- | ------------------- | --------- |
| YouTube, most web and social | -14 LUFS            | -1 dBTP   |
| Broadcast (EBU R128)         | -23 LUFS            | -1 dBTP   |
| Broadcast US (ATSC A/85)     | -24 LKFS            | -2 dBTP   |

Platforms turn loud uploads down. They do not turn quiet ones up. Measure: `ffmpeg -i out.mp4 -af ebur128=peak=true -f null -`. Fix: `ffmpeg -i in.mp4 -af loudnorm=I=-14:TP=-1:LRA=11 -c:v copy out.mp4`.

## 4. Captions

- Most social video plays muted. Burn in captions for any video with speech.
- Also ship a sidecar `.srt` or `.vtt` where the platform accepts it (YouTube, LinkedIn, X). Screen readers and search use it. `serializeSrt()` from `@remotion/captions` writes it.
- Max 2 lines and about 42 characters per line. Max reading speed is 17-20 characters per second (Netflix timed-text guide). For Thai, the [Netflix Thai guide](https://partnerhelp.netflixstudios.com/hc/en-us/articles/220448308-Thai-Timed-Text-Style-Guide) gives 35 characters per line, without the marks above and below the line, and 17 characters per second.
- Keep captions inside the safe zone. On 9:16, place them around y = 1000-1250, not at the very bottom.
- Contrast at least 4.5:1 against what is behind the text. Use a stroke, shadow or box on busy footage.

## 5. Remotion settings per target

```bash
# YouTube 1080p30
npx remotion render Main out/yt.mp4 --codec=h264 --crf=18 --color-space=bt709
# 4K from a 1080 design
npx remotion render Main out/yt-4k.mp4 --scale=2 --color-space=bt709
# X: keep under 25 Mbps and 40 fps
npx remotion render Main out/x.mp4 --video-bitrate=12M
# Web hero loop, no audio
npx remotion render Hero out/hero.mp4 --muted --crf=23
npx remotion render Hero out/hero.webm --codec=vp9 --muted
# GIF at 15 fps from a 30 fps composition
npx remotion render Loop out/loop.gif --codec=gif --every-nth-frame=2
```

`--crf` and `--video-bitrate` exclude each other. Some players need an audio track even when the video is silent. Add `--enforce-audio-track` for those uploads.
