"""Pick colours for a grainy gradient from an image (a screenshot, a logo, a product photo).

usage: python3 palette.py <image> [count=3]

It ignores transparent, near-white, near-black and grey pixels (page backgrounds and text), groups the rest,
and ranks the groups by size. It drops a group too close to one already picked (OKLab distance), and lifts a
muddy colour into the range the fields read best in: OKLCH lightness 0.45-0.75, chroma 0.08 or more.

Line 1 of the output is the hex values, ready to paste. The lines after it show each colour in OKLCH.
"""
import colorsys
import math
import sys

from PIL import Image

L_MIN, L_MAX, C_MIN = 0.45, 0.75, 0.08
MIN_DIST = 0.12  # OKLab distance: below this, two fields read as one blob


def to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def to_srgb(c):
    return 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055


def oklab(rgb):
    r, g, b = (to_lin(v / 255) for v in rgb)
    l = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    m = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    return (
        0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
        1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
    )


def from_oklab(L, a, b):
    l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
    m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
    s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3
    return (
        4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
    )


def lift(rgb):
    """Clamp lightness and raise chroma, then cut chroma back until the colour fits in sRGB."""
    L, a, b = oklab(rgb)
    C, h = math.hypot(a, b), math.atan2(b, a)
    L2, C2 = min(max(L, L_MIN), L_MAX), max(C, C_MIN)
    while True:
        lin = from_oklab(L2, C2 * math.cos(h), C2 * math.sin(h))
        if all(-1e-4 <= v <= 1 + 1e-4 for v in lin) or C2 < 1e-3:
            return tuple(round(min(max(to_srgb(min(max(v, 0), 1)), 0), 1) * 255) for v in lin)
        C2 -= 0.005


def oklch_str(rgb):
    L, a, b = oklab(rgb)
    return "oklch(%.2f %.3f %.0f)" % (L, math.hypot(a, b), math.degrees(math.atan2(b, a)) % 360)


def _selfcheck():
    for c in [(60, 143, 211), (224, 176, 122), (255, 0, 0)]:
        back = from_oklab(*oklab(c))
        assert all(abs(round(to_srgb(v) * 255) - x) <= 1 for v, x in zip(back, c)), c
    assert lift((40, 30, 20)) != (40, 30, 20)  # muddy brown gets lifted
    assert lift((60, 143, 211)) == (60, 143, 211)  # a good blue stays


_selfcheck()


if len(sys.argv) < 2:
    sys.exit("usage: python3 palette.py <image> [count=3]")

path = sys.argv[1]
count = int(sys.argv[2]) if len(sys.argv) > 2 else 3
im = Image.open(path).convert("RGBA")
im.thumbnail((240, 240))

keep = []
for r, g, b, alpha in (im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata()):
    if alpha < 128:  # transparent logo background
        continue
    _, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    if 0.12 < l < 0.9 and s > 0.25:  # drop paper, ink and greys
        keep.append((r, g, b))
if not keep:
    sys.exit("no saturated colour in the image: pick the colours by hand")

swatch = Image.new("RGB", (len(keep), 1))
swatch.putdata(keep)
groups = swatch.quantize(colors=count * 3, method=Image.Quantize.MEDIANCUT)
pal = groups.getpalette()

out = []
for _, i in sorted(groups.getcolors(), reverse=True):
    raw = tuple(pal[i * 3 : i * 3 + 3])
    rgb = lift(raw)
    if all(math.dist(oklab(rgb), oklab(o)) > MIN_DIST for o, _ in out):
        out.append((rgb, raw))
    if len(out) == count:
        break

print(" ".join("#%02x%02x%02x" % c for c, _ in out))
for rgb, raw in out:
    note = "" if rgb == raw else "  lifted from #%02x%02x%02x" % raw
    print("#%02x%02x%02x  %s%s" % (*rgb, oklch_str(rgb), note))
if len(out) < count:
    print("only %d distinct colours: add the rest by hand, apart in hue or lightness" % len(out), file=sys.stderr)
