# Velocity edit

In a velocity edit, the picture hangs on each hit and then rushes to the next one. `montage.py` cannot do this, because it keeps every kill at real speed and limits the rest to 0.75 to 1.2 times. So write a small renderer for the montage, and import `grade`, `gamma_for`, `pcm` and `BT709` from `montage.py`. The numbers on this page come from two 46-second montages that the user approved, one after ten drafts and one after five. Use them as a start, not as limits.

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
6. Leave a part before the view turns away, another enemy shows or the player dies. After the last kill, stay slow until the next part starts.
7. If two kills are close, hang shorter on each: 0.2 s of song when the next is within 1 s, and 0.14 s when it is within 0.6 s. Then nothing has to rush between them.
8. If the kills are as far apart in the clip as the hits are in the song, use one unbroken take without a rush. It was smoother than every cut that was tried there.
9. For a flick after a kill, keep the kill and the flick quick, and then hang on the calm move that follows.
10. End on a move that looks good, such as a knife spin. Do not end while the player looks at the floor.

## Map song time to clip time

Describe each part with pairs of song time and clip time. Three pairs around a hit make the hang: a little before it, the hit, and 0.3 s of song after it with only 0.15 s of clip. The next pair is just before the next hit, and the distance between them makes the rush.

A curve through the pairs still changes speed too suddenly, so smooth the speed and not the position:

```python
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d


def time_map(points, hits, soft=0.04, dt=0.004):
    """points: (song time, clip time) in order. hits: the pairs that stay exact, in order. Returns a function from song time to clip time."""
    g = np.arange(points[0][0], points[-1][0] + dt, dt)
    v = np.gradient(PchipInterpolator(*zip(*points))(g), dt)
    y = np.cumsum(gaussian_filter1d(v, soft / dt, mode="nearest")) * dt
    song, clip = np.array(hits, float).T
    error = clip - np.interp(song, g, y)
    if len(song) == 1:
        return PchipInterpolator(g, y + error[0])
    return PchipInterpolator(g, y + PchipInterpolator(song, error)(np.clip(g, song[0], song[-1])))  # spread the small errors over the way
```

Start the pairs about 0.25 s before the part and end them 0.25 s after it, because the joins need that room. Do not smooth a part with the drop, because the sudden change belongs there.

Before each render, print the lowest, highest and mean speed of each part, and how far each kill is from its hit. The speed must stay above 0, or the picture runs backwards. For a long calm take, `soft=0.11` was smoother than 0.04.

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
- For lyrics on a wall, fire around a knife or a burst on the drop, read [effects.md](effects.md).

## AI frames and smooth edges

- Use RIFE only where the speed is below about 0.92. Elsewhere there are enough real frames.
- RIFE melts the picture in a very fast turn and where the weapon changes. There, show the nearest real frame. For a knife that spins in slow motion, that is too choppy, so use [the solid blade](effects.md#a-blade-that-spins). `swapped` in `montage.py` finds such pairs, but its limit of 11 also catches a dash. This edit used 19.5.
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
3. Render the full version shot by shot, each shot to its own file without sound. One lane makes the AI pictures of the next shot on the GPU while the other lane draws the finished ones on the CPU. When the user asks for a change later, only the changed shots render again: 3 of 15 shots took 4 minutes instead of about an hour.
4. Make the sound for the whole video in one piece, and add it when you join the parts. Sound that is joined from parts can click. Give each part its exact `duration` in the ffmpeg concat list, or the picture can move against the sound.
5. Count the frames, because joined H.264 parts can lose some. If the count is wrong, render the video in one piece. Then compare the timing with the approved draft, and look at a sheet of each slow part for melted hands, weapons and walls.

Tell the user the progress in percent during a long render, and send the finished shots when they ask to see something. Count the work that is left, not the shots, because a slow shot takes many times longer than a fast one.

Keep the computer usable. On Linux, `systemd-run --user --scope -p MemoryMax=7G -p CPUQuota=850% nice -n 5 <command>` limits memory and processor (100% is one core). The AI programs have no limit of their own for the GPU. If the user does not want it at 100%, pause them with `SIGSTOP` for about 0.14 s of every 0.5 s, and always send `SIGCONT` afterward.

## What the user rejected

Ask before you use one of these:

- A slide, whip or spin of the screen between clips.
- A double image, an echo of the picture, or mirrored edges that are visible.
- Strong shake, or a white flash.
- Slow motion that lasts too long, or a rush that starts and stops suddenly.
- A plain ring or ball of light on the drop, and words that float in front of a wall.
