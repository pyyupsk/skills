# Velocity edit

In a velocity edit, the picture hangs on each hit and then rushes to the next one. `montage.py` cannot do this, because it keeps every kill at real speed and limits the rest to 0.75 to 1.2 times. So write a small renderer for the montage, and import `grade`, `gamma_for`, `pcm` and `BT709` from `montage.py`. The numbers on this page come from one 46-second montage that the user approved after ten drafts. Use them as a start, not as limits.

## Contents

- [Plan the parts](#plan-the-parts)
- [Map song time to clip time](#map-song-time-to-clip-time)
- [Read real frame times](#read-real-frame-times)
- [Join two moments of one round](#join-two-moments-of-one-round)
- [Effects](#effects)
- [AI frames and smooth edges](#ai-frames-and-smooth-edges)
- [Sound](#sound)
- [Render](#render)
- [What the user rejected](#what-the-user-rejected)

## Plan the parts

1. Keep each round in order, and stay in it for several kills. Many jumps between rounds are hard to follow.
2. Put each kill on a hit of the song, and the strongest kill on the drop.
3. Put the rush where the view does not turn. A fast turn at high speed is only a smear.
4. Leave out missed shots, and each turn back toward an earlier kill.
5. For a flick, open the part on a wall, let the flick play fast, and hang on the hit.
6. End on a move that looks good, such as a knife spin. Do not end while the player looks at the floor.

## Map song time to clip time

Describe each part with pairs of song time and clip time. Three pairs around a hit make the hang: a little before it, the hit, and 0.3 s of song after it with only 0.15 s of clip. The next pair is just before the next hit, and the distance between them makes the rush.

A curve through the pairs still changes speed too suddenly, so smooth the speed and not the position:

```python
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d


def time_map(points, hit, soft=0.04, dt=0.004):
    """points: (song time, clip time) in order. hit: the pair that stays exact. Returns a function from song time to clip time."""
    g = np.arange(points[0][0], points[-1][0] + dt, dt)
    v = np.gradient(PchipInterpolator(*zip(*points))(g), dt)
    y = np.cumsum(gaussian_filter1d(v, soft / dt, mode="nearest")) * dt
    return PchipInterpolator(g, y - np.interp(hit[0], g, y) + hit[1])
```

Start the pairs about 0.25 s before the part and end them 0.25 s after it, because the joins need that room. Do not smooth a part with the drop, because the sudden change belongs there.

Only `hit` stays exact, so the other kills of the part can move by some milliseconds. Before each render, print the lowest, highest and mean speed of each part, and how far each kill is from its hit. If a kill is more than one frame (17 ms) off, move its pair or split the part.

Make every output frame depend only on its song time. Then a stutter, motion blur or a test sheet only asks for another time, and parts can render in any order.

## Read real frame times

Recorders do not write frames at equal distances. If you round them to a 60 fps grid, the motion jumps. Read the time of each frame, and decode with `-fps_mode passthrough` so that ffmpeg adds and drops nothing:

```python
import subprocess


def frame_times(file):
    """The time of every frame in seconds, from the start of the file as -ss counts it."""
    ask = ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "packet=pts_time:format=start_time", "-of", "csv=p=0", file]
    *t, start = subprocess.run(ask, capture_output=True, text=True, check=True).stdout.split()
    return sorted(float(x.strip(",")) - float(start) for x in t)
```

Recorders also repeat frames. Drop a frame together with its time when it differs from the last kept one by a mean of less than about 0.35 levels.

## Join two moments of one round

Search both sides of the cut for the two frames that look most alike:

```python
import cv2


def alike(a, b):
    """a, b: frames near the end of one moment and near the start of the next. Returns the best index in each, and the difference."""
    small = lambda f: cv2.GaussianBlur(cv2.cvtColor(cv2.resize(f, (96, 54), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY).astype(np.float32), (0, 0), 1.2)
    B = np.stack([small(f) for f in b])
    D = np.array([np.abs(B - small(f)).mean((1, 2)) for f in a])
    i, j = np.unravel_index(D.argmin(), D.shape)
    return int(i), int(j), float(D[i, j])
```

Then hide what is left of the difference with one of these:

- If the place is the same but nearer or to the side, zoom and move the new picture so that it lies over the old one at the cut. Ease that away in 0.4 s.
- If the pictures are nearly equal, slide one into the other along the optical flow, from 0.12 s before the cut to 0.12 s after it:

```python
def morph(a, b, w):
    """Between the old picture a (w = 0) and the new picture b (w = 1)."""
    H, W = a.shape[:2]
    g = [cv2.cvtColor(cv2.resize(x, (W // 4, H // 4), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY) for x in (a, b)]
    flow = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM).calc(*g, None)
    flow = np.clip(cv2.resize(cv2.GaussianBlur(flow, (0, 0), 20), (W, H)) * 4, -W / 12, W / 12)
    at = np.dstack(np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32)))
    move = lambda x, m: cv2.remap(x, at + m * flow, None, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return cv2.addWeighted(move(a, -w), 1 - w, move(b, 1 - w), w, 0)
```

If no pair looks alike, use a hard cut on a hit. A large difference makes the morph look like a double image.

## Effects

- Give neighboring kills different moves: a zoom, a short roll, a pull back, a ripple from the crosshair, or almost nothing. Each move starts on the hit and fades out in about 0.5 s. The shake fades faster, in about 0.2 s.
- For a peek, zoom in on the edge where the enemy appears, before the shot.
- Where the song stutters, repeat the picture with the same length. Zoom in a little more with each repeat.
- Before the drop, zoom in slowly, take color and light away, and close black bars from the top and bottom. Open them on the drop.
- For motion blur, average several moments inside the time of one frame. 0.61 of the frame time worked, with 3 to 12 moments. Use more when the camera moves faster, and only one when nothing moves.
- Let bright areas glow on a hit instead of a white flash.

## AI frames and smooth edges

- Use RIFE only where the speed is below about 0.92. Elsewhere there are enough real frames.
- RIFE melts the picture in a very fast turn and where the weapon changes. There, show the nearest real frame. `swapped` in `montage.py` finds such pairs, but its limit of 11 also catches a dash. This edit used 19.5.
- Run Real-ESRGAN only on the source frames that the time map uses, and run it before RIFE.
- Save each AI picture under its source time, so a change of one part keeps the rest. The pictures of a 46-second video took about 17 GB, so look at the free disk space first.

## Sound

Play every gunshot at real speed from its own moment, also in slow motion. The song stays the main sound, and each shot stays audible. These peaks worked, on a scale where 1 is the maximum:

| Shot           | Peak | Song goes down by |
| -------------- | ---- | ----------------- |
| Every other    | 0.17 | nothing           |
| Kill           | 0.38 | 12%               |
| Most important | 0.58 | 25%               |

The song comes back in about 0.15 s. To find the other shots, look for a sudden rise in the high part of the game sound. Leave them out where the picture stutters, and repeat the shot of the kill there more quietly.

## Render

1. Render a draft at 960x540 without the AI programs, and send it. Repeat until the user approves the cut. One draft of 46 seconds took about 1.5 minutes.
2. Do all AI work first, as its own step that can continue after a stop.
3. Render the video in two parts. The user can look at the first while the second renders. Run them one after the other when memory is short.
4. Make the sound for the whole video in one piece, and add it when you join the parts. Sound that is joined from parts can click. Give each part its exact `duration` in the ffmpeg concat list, or the picture can move against the sound.
5. Count the frames, compare the timing with the approved draft, and look at a sheet of each slow part for melted hands, weapons and walls.

Tell the user the progress in percent during a long render.

## What the user rejected

Ask before you use one of these:

- A slide, whip or spin of the screen between clips.
- A double image, an echo of the picture, or mirrored edges that are visible.
- Strong shake, or a white flash.
- Slow motion that lasts too long, or a rush that starts and stops suddenly.
