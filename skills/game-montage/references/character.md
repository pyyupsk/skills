# Character edit

A character edit shows one character from a game or an anime with drawings and short video scenes, cut to a song. There are no kills, so `montage.py` does not fit. Write a small renderer in which every frame depends only on its time, on the GPU (for example with moderngl) or with OpenCV. The numbers on this page come from one 16-second edit that the user approved after many drafts. Use them as a start, not as limits.

## Contents

- [Before you build](#before-you-build)
- [Speed that feels smooth](#speed-that-feels-smooth)
- [Make a drawing move](#make-a-drawing-move)
- [Joins between scenes](#joins-between-scenes)
- [Render](#render)
- [What the user rejected](#what-the-user-rejected)

## Before you build

1. Ask for an edit that the user likes. If it is a remake, ask what must stay: the song, the mood, the cuts or the words.
2. Match the mood of the character and the song first, and the genre second. Hard drums under a cute song felt wrong, even when each part was good.
3. Collect official art and trailers at the largest size, and write down each source for the credits.
4. Choose one main color, one style of lettering that suits the character, and a few objects from their world. Build the joins and effects from those objects.
5. Make stills of each scene, and let the user choose before you animate.

For the song, read [song.md](song.md). Write a word on screen only when you know the lyric, and in its own script. A guess from the sound put a wrong word into one draft.

## Speed that feels smooth

A draft looked smooth at 0.25x but stiff at real speed. The cause was the speed, not the number of frames: it jumped on every beat. Two changes fixed it.

First, let the time inside a scene run in a wave. It is fastest on the beat (1.6 times) and slowest between two beats (0.4 times), and it never jumps:

```python
import math


def smooth(a, b, x):
    x = min(1.0, max(0.0, (x - a) / (b - a)))
    return x * x * (3 - 2 * x)


def rush(t, first, last, beat, amount=0.6):
    """Video time to scene time. first, last: beats where the wave begins and ends. Every beat stays at its own time."""
    on = smooth(first - beat, first, t) * (1 - smooth(last, last + beat, t))
    return t + on * amount * beat / (2 * math.pi) * math.sin(2 * math.pi * (t - first) / beat)
```

Second, give each push of the camera a short way in, instead of one hard frame. Half of the push comes before the beat, so it is fastest exactly on the beat, and then it floats back:

```python
def push(t, beat, rise=0.115, wave=6.0, fade=4.8):
    """0 to 1. Multiply it with the zoom: about 0.15 on the drop, 0.07 on a cut and 0.045 on other beats."""
    x = t - beat + rise / 2
    if x < 0:
        return 0.0
    if x < rise:
        return smooth(0, rise, x)
    x -= rise
    return math.exp(-fade * x) * (math.cos(wave * x) + fade / wave * math.sin(wave * x))
```

Keep the hard hit for the drop and the changes of scene. If every beat hits hard, none of them stands out.

Measure it, because stills do not show it. Print the lowest and highest speed and the largest change of speed from frame to frame, and compare them with the last draft. Then send both drafts to the user side by side, at real speed.

## Make a drawing move

A still picture can move like a Live2D model: the hair swings, the head turns on the neck, the chest breathes and the eyes blink. Write down the places by hand for each drawing, as parts of its width and height from the top left.

```python
import cv2
import numpy as np


def hair(h, w, strands):
    """strands: (points from root to tip, width, strength). Returns two maps of movement, a quarter of a wave apart."""
    y, x = np.mgrid[0:h, 0:w].astype(np.float32) / h
    total, maps = np.zeros((h, w), np.float32), np.zeros((2, h, w, 2), np.float32)
    for i, (points, width, strength) in enumerate(strands):
        p = np.float32(points) * (w / h, 1)
        sizes = np.hypot(*np.diff(p, axis=0).T)
        near, along, side = np.full((h, w), 9.0), np.zeros((h, w)), np.zeros((h, w, 2))
        for a, b, size, done in zip(p, p[1:], sizes, np.cumsum(sizes) - sizes):
            d = (b - a) / size
            u = np.clip((x - a[0]) * d[0] + (y - a[1]) * d[1], 0, size)
            far = np.hypot(x - a[0] - u * d[0], y - a[1] - u * d[1])
            m = far < near
            near[m], along[m], side[m] = far[m], ((done + u) / sizes.sum())[m], (-d[1], d[0])
        soft = np.exp(-((near / width) ** 2))
        total += soft
        move = soft * along**1.25 * strength  # the root stays, the tip moves most
        phase = 2.6 * along + 1.3 * i  # the wave runs down the strand
        maps += side * (move * np.stack([np.cos(phase), -np.sin(phase)]))[..., None]
    return [cv2.GaussianBlur(m, (0, 0), h / 64) for m in (maps / np.maximum(total, 1)[..., None]).astype(np.float32)]


def puppet(img, maps, t, head, neck, swing=0.02, turn=0.03):
    """img: the cut-out drawing. maps: from hair(), at the size of img. head: middle x, y and half width, half height. neck: x, y. turn: radians."""
    h, w = img.shape[:2]
    y, x = np.mgrid[0:h, 0:w].astype(np.float32) / h
    ar = w / h
    r = np.hypot((x - head[0] * ar) / head[2], (y - head[1]) / head[3])
    k = 1 - np.clip((r - 0.45) / 1.0, 0, 1)
    a = turn * math.sin(3.4 * t) * k * k * (3 - 2 * k)  # the turn fades out below the neck
    nx, ny = x - neck[0] * ar, y - neck[1]
    move = (maps[0] * math.sin(7.5 * t) + maps[1] * math.cos(7.5 * t)) * swing
    at_x = neck[0] * ar + np.cos(a) * nx - np.sin(a) * ny - move[..., 0]
    at_y = neck[1] + np.sin(a) * nx + np.cos(a) * ny - move[..., 1]
    return cv2.remap(img, (at_x * h).astype(np.float32), (at_y * h).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)
```

The half sizes of the head and the widths of the strands are parts of the height. Raise `swing` and `turn` for a moment after a beat, so the character answers the song.

- If hair hangs in front of an eye, do not stretch the picture to close it, because the hair bends too. Draw a second picture with closed eyes, where only the colors of the eye change to skin and a lash line. Then uncover that picture from the top of the eye to the bottom, under the hair.
- Close the eyes just before a beat and open them on it. A blink of about 0.3 s is enough.
- `isnet-anime` in the `rembg` package cuts out drawn characters well, but it keeps only the person. Cut out a pet, a ghost or a weapon on its own, for example by its brightness. If it runs very slowly, set `OMP_NUM_THREADS=4`.
- Look at the largest swing in both directions at full size. A strand that is too wide pulls the face or the background with it.

If you name this work in the credits, call it "Live2D-style" unless the Live2D software made it.

## Joins between scenes

- Let both scenes move with the same direction and the same speed at the cut. The move is fastest on the cut, so the eye follows it.
- Open the new scene with a shape from the character's world, such as a flower, a brush stroke, ink, a turning card or fire. About 0.5 s for each join worked.
- Use four or five kinds of join in turn, not a new one every time.
- Keep the old scene moving until it is covered. A picture that freezes under a join looks like an error.

## Render

1. Send a 720p draft while the edit can still change.
2. For motion blur, average several moments inside each frame. The final used 14 moments, and 36 near a cut or a beat.
3. Render the final version in one piece. Parts that were rendered apart as H.264 and then joined lost 5 frames in one test.
4. Run one heavy job at a time, and limit its memory and processor as in [velocity.md](velocity.md#render). Several ffmpeg jobs at once froze the computer.
5. Count the frames, and look at a sheet of every join.

## What the user rejected

Ask before you use one of these:

- Thick white letters with a colored outline, like a video thumbnail.
- Solid 3D scenes and boxes that look fake next to drawn art. Thin cards with a slight edge passed.
- Glitch effects, and a metal logo at the end.
- A hit that lasts one frame.
- A voice line that does not belong to the picture.
