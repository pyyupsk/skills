# Color, edges and smooth characters

## Choose the hues

`hues` is a list of `[hue in degrees, half width]`. A color inside the width stays vivid, and it fades out over the next 16 degrees. Everything else keeps 22% of its color, so the scene does not turn fully gray.

Choose for each clip: one or two strong colors of the scene or the gun, and always the outline color of the enemies.

| Color                                 | Hue         |
| ------------------------------------- | ----------- |
| Red (enemy outline)                   | `[0, 9]`    |
| Orange, for a glowing screen or flame | `[34, 14]`  |
| Gold                                  | `[50, 11]`  |
| Yellow (enemy outline)                | `[58, 10]`  |
| Green                                 | `[148, 24]` |
| Cyan                                  | `[168, 22]` |
| Blue                                  | `[203, 22]` |
| Purple                                | `[280, 22]` |
| Pink                                  | `[322, 28]` |

If skin or walls stay vivid by accident, make the width smaller. If one object is half gray, its color crosses the edge of the width, so make the width larger or add a second hue.

## Keep all colors

One user chose this over several one-color looks, because the scenes stayed rich and still matched each other. Set `grade` to keep every hue, and then lift the color a little, cool the shadows and warm the lights. `o` is the graded picture as float BGR, 0 to 255:

```python
def film(o):
    y = (o @ np.float32([0.0722, 0.7152, 0.2126]))[..., None]
    n = np.clip(y / 255, 0, 1)
    tint = np.float32([16, 5, -9]) * (1 - n) ** 2 + np.float32([-15, 2, 13]) * n
    return y + (o - y) * 1.12 + tint * np.clip(n * 6, 0, 1)  # black stays black
```

In `montage.py`, leaving out `hues` keeps every color, but the tint needs a renderer of your own. To let the user choose a look, put the same three or four frames of the montage in each look on one sheet. Include a bright, a dark and a warm scene, because a look that suits one can fail in another.

## Edges

The blur grows toward the edge in a rectangle with very round corners, and an oval vignette covers it. It hides the clock, the score and the names, and the full frame stays visible. Use the lightest level that still hides the numbers: go down from 0.65, render, and look at one frame at full size. At 0.6, the numbers could be guessed in Valorant at 1080p.

## Smooth characters

Recordings show stair steps on the edges of characters, and sharpening at 1080p makes them stronger. So the tool enlarges each source frame two times with Real-ESRGAN, blurs it by 0.9 px, grades and sharpens at that size, and then shrinks it. Grading after the shrink brought the stair steps back.

Faint marks on walls can disappear, and a face that is far away gets no new detail.

## Wrong colors

- The tool reads the color tag of the source and writes BT.709 with all tags. If a recorder wrote a wrong tag, reds and greens shift a little in the whole clip.
- A dark clip gets a gamma of at least 0.76, so night stays dark.
- If a color flickers, compare the same source frames without the grade first. A jump where the scene changes is not flicker.
