# /// script
# requires-python = ">=3.10,<3.14"
# dependencies = ["numpy>=2,<3", "scipy>=1.14,<2", "opencv-python-headless>=4.10,<5", "pillow>=11,<13"]
# ///
"""Beat-synced game montage from a JSON plan. Source clips are only read.

  montage.py sheet <video> <from> <to> <out.png> [frames per second]   frames with their source times
  montage.py hits <song> [start] [length]      tempo, beat phase and the strong hits
  montage.py plan <montage.json>               where each kill lands, and the speed of each part
  montage.py still <montage.json>              before and after of each clip at its first kill
  montage.py render <montage.json>             the video (finished parts are kept in <out>.work)
  montage.py check <montage.json>              sheets of every kill and of the whole video, and loudness
"""

import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.signal import butter, find_peaks, sosfilt, sosfiltfilt

SR = 48000
FADE = 0.3  # crossfade between clips
BEFORE, AFTER = 0.2, 0.45  # seconds around a kill that always play at real speed
KEEP_LEAD, KEEP_TAIL = 1.0, 0.7  # shortest lead and tail a trim may leave
MIN_SPEED, MAX_SPEED = 0.75, 1.2
STEPS = 8  # AI frames per source frame in slow motion
VERSION = 1  # raise it when the picture changes, so that old parts are rendered again
CPUS = max(1, min(8, (os.cpu_count() or 2) - 1))
BT709 = "-colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv".split()


def run(args, **kw):
    p = subprocess.run([str(a) for a in args], capture_output=True, **kw)
    if p.returncode:
        sys.exit(f"{args[0]} failed: {p.stderr.decode(errors='replace').strip()[-800:]}")
    return p.stdout


def say(*a):
    print(*a, flush=True)


# --- plan file


def load(path):
    path = Path(path).resolve()
    c = json.loads(path.read_text(encoding="utf-8"))
    at = lambda p: str((path.parent / Path(p).expanduser()).resolve())
    c["out"] = at(c.get("out", "montage.mp4"))
    c["size"] = c.get("size", [1920, 1080])
    c["song"]["file"] = at(c["song"]["file"])
    for k in ("realesrgan", "rife"):
        if c.get(k):
            c[k] = at(c[k])
            if not os.path.isfile(c[k]):
                sys.exit(f"{k}: {c[k]} is not a file")
    if c.get("captions") and not c.get("font"):
        sys.exit("captions need a font: set \"font\" to a .ttf or .otf file that has the letters you use")
    if c.get("font"):
        c["font"] = at(c["font"])
    for n, z in enumerate(c["clips"]):
        z["file"] = at(z["file"])
        z["n"] = n
        if z["file"] == c["out"]:
            sys.exit("out is the same file as a source clip")
        cuts = z.setdefault("cuts", [])
        slow = z.setdefault("slow", [])
        z["shots"] = [s if isinstance(s, dict) else {"t": s} for s in z["shots"]]
        t = [s["t"] for s in z["shots"]]
        if not t or t != sorted(t) or not z["from"] < t[0] or not t[-1] < z["to"]:
            sys.exit(f"clip {n}: shots must be in order, between from and to")
        for a, b in cuts + [[s["from"], s["to"]] for s in slow]:
            if not z["from"] <= a < b <= z["to"]:
                sys.exit(f"clip {n}: a cut or slow part is outside from and to")
        for s in slow:
            if not 0.05 <= s["speed"] < 1:
                sys.exit(f"clip {n}: slow speed must be from 0.05 to 1")
        if any(a <= x <= b for x in t for a, b in cuts):
            sys.exit(f"clip {n}: a cut removes a kill")
    return c


def probe(file):
    s = json.loads(run(["ffprobe", "-v", "error", "-show_streams", "-of", "json", file]))["streams"]
    v = next(x for x in s if x["codec_type"] == "video")
    a, b = map(int, v["avg_frame_rate"].split("/"))
    audio = sum(x["codec_type"] == "audio" for x in s)
    # Recorders often leave the tag out. HD video without a tag is almost always BT.709.
    space = {"smpte170m": "bt601", "bt470bg": "bt601"}.get(v.get("color_space"), "bt709")
    return {"fps": min(60, round(a / b)), "space": space, "audio": audio}


# --- song


def pcm(file, start=0.0, length=None, track=0, rate=SR):
    cut = ["-t", f"{length:.4f}"] if length else []
    b = run(["ffmpeg", "-v", "error", "-ss", f"{max(0, start):.4f}", "-i", file, "-map", f"0:a:{track}", *cut, "-ac", "2", "-ar", rate, "-f", "f32le", "-"])
    return np.frombuffer(b, np.float32).reshape(-1, 2)


def find_hits(x, rate, hop=110):
    """Moments where the level jumps, in the low end and in the full band."""
    x, out = x.mean(1), 0
    for lo, hi, w in ((30, 140, 1.0), (150, 8000, 0.6)):
        y = sosfilt(butter(3, [lo, hi], "band", fs=rate, output="sos"), x)
        e = np.sqrt(np.add.reduceat(y**2, np.arange(0, len(y) - hop, hop)) / hop)
        e = e / max(np.percentile(e, 98), 1e-9)
        c, n, i, k = np.r_[0, np.cumsum(e)], len(e), np.arange(len(e)), 16
        up = (c[np.minimum(i + k, n)] - c[i]) / k - (c[i] - c[np.maximum(i - k, 0)]) / k
        out = out + w * np.maximum(up, 0)
    p, _ = find_peaks(out, distance=int(0.18 * rate / hop), height=0.02)
    return p * hop / rate, out[p]


def tempo(x, rate, hop=110):
    """Best tempo candidates, and where the first beat of the best one is."""
    x = x.mean(1)
    lo = sosfilt(butter(4, 120, "low", fs=rate, output="sos"), x)
    rms = lambda s: np.sqrt(np.add.reduceat(s**2, np.arange(0, len(s) - hop, hop)) / hop)
    on = sum(np.maximum(np.diff(np.log(rms(s) + 1e-2)), 0) for s in (x, lo))
    t = (np.arange(len(on)) + 1) * hop / rate
    P = lambda b: np.sum(on * np.exp(-2j * np.pi * b / 60 * t))
    B = np.arange(80, 180, 0.05)
    S = np.array([abs(P(b)) + abs(P(2 * b)) + abs(P(4 * b)) for b in B])
    top = []
    for i in np.argsort(-S):
        if all(abs(B[i] - b) > 2 for b in top):
            top.append(float(B[i]))
        if len(top) == 3:
            break
    return top, float((-np.angle(P(top[0])) / (2 * np.pi) * 60 / top[0]) % (60 / top[0]))


def candidates(c):
    """Hits of the song that a kill may take, as (time in the video, strength)."""
    s = c["song"]
    t, w = find_hits(pcm(s["file"], s.get("start", 0), c["length"], rate=22050), 22050)
    if len(t):
        near = np.array([np.percentile(w[abs(t - x) < 3], 95) for x in t])  # a quiet intro has hits too
        t, w = t[w > 0.4 * near], (w / near)[w > 0.4 * near]
    pins = [x["at"] for z in c["clips"] for x in z["shots"] if "at" in x]
    if s.get("bpm") and "beat" in s:  # every second beat is allowed where the song has few drums
        two = 120 / s["bpm"]
        g = np.arange(s["beat"] % two, c["length"], two)
        g = np.array([x for x in g if not len(t) or abs(t - x).min() > 0.1])
        t, w = np.r_[t, g], np.r_[w, np.full(len(g), 0.45)]
    p = np.array([x for x in pins if not len(t) or abs(t - x).min() > 1e-6])
    t, w = np.r_[t, p], np.r_[w, np.ones(len(p))]
    o = np.argsort(t)
    return t[o], w[o]


# --- time: source seconds -> seconds after cuts and slow motion ("warped"), where a kill is always at real speed


def warp_points(z):
    """Straight pieces of the clip as (source from, source to, warped from, warped to)."""
    edges = {z["from"], z["to"], *(x for p in z["cuts"] for x in p), *(s[k] for s in z["slow"] for k in ("from", "to"))}
    out, w, e = [], 0.0, sorted(edges)
    for a, b in zip(e, e[1:]):
        m = (a + b) / 2
        if any(p <= m <= q for p, q in z["cuts"]):
            continue
        v = next((s["speed"] for s in z["slow"] if s["from"] <= m <= s["to"]), 1.0)
        out.append((a, b, w, w + (b - a) / v))
        w = out[-1][3]
    return out


def to_warp(pieces, t):
    return next(w0 + (t - a) / (b - a) * (w1 - w0) for a, b, w0, w1 in pieces if a <= t <= b)


def cost(gap, nat, low, high):
    r = np.log(np.maximum(gap, 1e-3) / nat)
    return np.where((gap < low) | (gap > high), np.inf, r * r)


def plan(c):
    """Give each kill a hit of the song, so that clips are stretched and trimmed as little as possible."""
    Z, t_hit, w_hit = c["clips"], *candidates(c)
    for z in Z:
        z["pieces"] = warp_points(z)
        z["w"] = [to_warp(z["pieces"], s["t"]) for s in z["shots"]]
        z["lead"], z["tail"] = z["w"][0], z["pieces"][-1][3] - z["w"][-1]
    real, END = BEFORE + AFTER, c["length"]
    slowest = lambda n, r: r + max(0, n - r) / MIN_SPEED
    fastest = lambda n, r: r + max(0, n - r) / MAX_SPEED
    keep_t, keep_l = [min(z["tail"], KEEP_TAIL) for z in Z], [min(z["lead"], KEEP_LEAD) for z in Z]
    kills = [(z, i) for z in Z for i in range(len(z["shots"]))]

    def pinned(k, v):
        at = kills[k][0]["shots"][kills[k][1]].get("at")
        return v if at is None else np.where(abs(t_hit - at) < 1e-6, v, np.inf)

    bonus = -0.1 * np.minimum(w_hit, 1.1)
    def reached(v, z, i, nat, since):
        if not np.isfinite(v).any():
            sys.exit(f"no fit: the kill at {z['shots'][i]['t']} s of clip {z['n']} ({Path(z['file']).name}) cannot reach a hit. It has {nat:.1f} s of footage since {since}. Move or remove an \"at\", or change from, to or slow near it.")
        return v

    f = Z[0]["lead"]
    best = reached(pinned(0, cost(t_hit, f, fastest(keep_l[0], BEFORE), slowest(f, BEFORE)) + bonus), Z[0], 0, f, "the start")
    back = []
    for k in range(1, len(kills)):
        (z, i), y = kills[k], kills[k - 1][0]
        if i:
            nat = z["w"][i] - z["w"][i - 1]
            step = 1.6 * cost(t_hit[:, None] - t_hit, nat, fastest(nat, real), slowest(nat, real))
        else:
            nat = y["tail"] + z["lead"] - FADE
            short = keep_t[y["n"]] + keep_l[z["n"]]
            step = cost(t_hit[:, None] - t_hit, nat, fastest(short, real) - FADE, slowest(nat + FADE, real) - FADE)
        v = best[None] + step
        back.append(v.argmin(1))
        best = reached(pinned(k, v.min(1) + bonus), z, i, nat, "the kill before it")
    tail = Z[-1]["tail"]
    end = best + cost(END - t_hit, tail, fastest(keep_t[-1], AFTER), slowest(tail, AFTER))
    if not np.isfinite(end).any():
        sys.exit(f"no fit: the last kill cannot leave {tail:.1f} s of footage before the end at {END} s. Change length, or the last clip.")
    j = [int(end.argmin())]
    for b in back[::-1]:
        j.append(int(b[j[-1]]))
    at = [float(t_hit[x]) for x in j[::-1]]
    for z in Z:
        z["at"], at = at[: len(z["shots"])], at[len(z["shots"]) :]

    def share(room, a, b, ka, kb, r):
        """Trim tail a and lead b until nothing is faster than MAX_SPEED. Returns both, and the speed outside the real part."""
        cut = max(0.0, a + b - (r + max(0, room - r) * MAX_SPEED))
        ea, eb = max(0, a - ka), max(0, b - kb)
        u = min(1, cut / (ea + eb)) if ea + eb else 0
        a, b = a - ea * u, b - eb * u
        return a, b, (a + b - r) / max(room - r, 1e-6)

    _, Z[0]["b"], v = share(Z[0]["at"][0], 0, Z[0]["lead"], 0, keep_l[0], BEFORE)
    Z[0]["t0"] = 0.0
    for y, z in zip(Z, Z[1:]):
        room = z["at"][0] - y["at"][-1] + FADE
        y["a"], z["b"], v = share(room, y["tail"], z["lead"], keep_t[y["n"]], keep_l[z["n"]], real)
        y["t1"] = y["at"][-1] + min(AFTER, y["a"]) + max(0, y["a"] - AFTER) / v
        z["t0"] = y["t1"] - FADE
    Z[-1]["a"], _, v = share(END - Z[-1]["at"][-1], Z[-1]["tail"], 0, keep_t[-1], 0, AFTER)
    Z[-1]["t1"] = END
    for z in Z:  # output time -> warped time
        T, P = [z["t0"]], [z["w"][0] - z["b"]]
        for k, w in zip(z["at"], z["w"]):
            for d in (-BEFORE, AFTER):
                if T[-1] + 1e-3 < k + d < z["t1"] - 1e-3:
                    T.append(k + d)
                    P.append(w + d)
        T.append(z["t1"])
        P.append(z["w"][-1] + z["a"])
        z["T"], z["P"] = T, P
        z["speed"] = [(q - p) / (u - t) for t, u, p, q in zip(T, T[1:], P, P[1:])]
    return c


def show(c):
    for z in c["clips"]:
        say(f"{z['n']:3} {z['t0']:6.2f}-{z['t1']:6.2f}  kills {[round(x, 2) for x in z['at']]}  speed {[round(v, 2) for v in z['speed']]}  trimmed {z['lead'] - z['b']:.1f}/{z['tail'] - z['a']:.1f} s  {Path(z['file']).name}")


# --- picture


def step(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def luma(f):
    return cv2.transform(f, np.array([[0.0722, 0.7152, 0.2126]], np.float32))


def grade(f, gamma, hues, rest=0.22):
    """Sharpen brightness only, add contrast and vibrance. With hues, those colors stay vivid and the rest is nearly gray."""
    f = f.astype(np.float32)
    y = luma(f)
    h, w = y.shape
    small = cv2.resize(y, (w // 8, h // 8), interpolation=cv2.INTER_AREA)
    wide = cv2.resize(cv2.GaussianBlur(small, (0, 0), 5), (w, h), interpolation=cv2.INTER_LINEAR)
    d = y - cv2.GaussianBlur(y, (0, 0), 1.1)
    a = np.abs(d)
    s = y + 0.9 * d * (a / (a + 2.2))  # small differences are codec noise
    k3 = np.ones((3, 3), np.uint8)
    s = np.clip(s, cv2.erode(y, k3) - 5, cv2.dilate(y, k3) + 5)  # at most 5 levels past the neighbors: no halos
    n = y / 255
    s = s + 0.22 * np.clip(y - wide, -45, 45) * (4 * n * (1 - n))
    n = np.clip((s / 255 - 0.012) / (1 - 0.012), 0, 1) ** gamma
    n = np.clip(n + 0.2 * np.sin(2 * np.pi * (n - 0.5)) / 2, 0, 1)
    Y = n * 255
    c = (f - y[..., None]) * np.clip((Y + 6) / (y + 6), 0.5, 1.7)[..., None]
    m = f.max(2) - f.min(2)
    o = Y[..., None] + c * (1.16 + 0.48 * np.clip(1 - m / 170, 0, 1))[..., None]
    if not hues:
        return np.clip(o, 0, 255).astype(np.uint8)
    o = np.clip(o, 0, 255).astype(np.float32)
    H = cv2.cvtColor(o / 255, cv2.COLOR_BGR2HSV)
    m = 0
    for a, half in hues:
        m = np.maximum(m, 1 - step(np.abs((H[..., 0] - a + 180) % 360 - 180), half, half + 16))
    m = m * step(H[..., 1], 0.18, 0.42) * step(o.max(2) - o.min(2), 10, 34)  # dark pixels have a random hue
    k = cv2.GaussianBlur((rest + (1.17 - rest) * m).astype(np.float32), (0, 0), 1.2)[..., None]
    y = luma(o)[..., None]
    return np.clip(y + (o - y) * k, 0, 255).astype(np.uint8)


def gamma_for(frames):
    """Bring a clip toward the same middle brightness, but keep night dark."""
    m = np.median(np.concatenate([(luma(f.astype(np.float32))[::6, ::6] / 255).ravel() for f in frames]))
    return float(np.clip(np.log(0.31) / np.log(np.clip(m, 0.02, 0.98)), 0.76, 1.06))


def decode(c, z, a, n):
    """n frames from source time a, cropped to fill the output size."""
    W, H = c["size"]
    i = z["info"]
    vf = f"fps={i['fps']},scale={W}:{H}:force_original_aspect_ratio=increase:in_color_matrix={i['space']}:flags=lanczos+accurate_rnd+full_chroma_int,crop={W}:{H},format=bgr24"
    b = run(["ffmpeg", "-v", "error", "-ss", f"{a:.4f}", "-i", z["file"], "-map", "0:v:0", "-vf", vf, "-frames:v", n, "-f", "rawvideo", "-"])
    f = np.frombuffer(b, np.uint8).reshape(-1, H, W, 3)
    if not len(f):
        sys.exit(f"{z['file']} has no picture at {a:.2f} s")
    return f


def polish(c, z, frames, gamma):
    """Smooth jagged edges at double size, grade there, then shrink. Without Real-ESRGAN the frames are only graded."""
    W, H = c["size"]
    hues = z.get("hues", c.get("hues"))
    raw = c.get("grade") is False
    one = lambda f: f if raw else grade(f, gamma, hues)
    if not c.get("realesrgan"):
        with ThreadPoolExecutor(CPUS) as p:
            return list(p.map(one, frames))
    out, exe = [], Path(c["realesrgan"])

    def shrink(p):
        e = cv2.GaussianBlur(cv2.imread(str(p)), (0, 0), 0.9)
        return cv2.resize(one(e), (W, H), interpolation=cv2.INTER_AREA)

    for k in range(0, len(frames), 36):  # a double-size PNG is about 12 MB, so never keep many
        with tempfile.TemporaryDirectory(dir=c["work"]) as d, ThreadPoolExecutor(max(1, CPUS // 2)) as p:
            a, b = Path(d, "in"), Path(d, "out")
            a.mkdir(), b.mkdir()
            for j, f in enumerate(frames[k : k + 36]):
                cv2.imwrite(str(a / f"{j:04d}.png"), f, [cv2.IMWRITE_PNG_COMPRESSION, 1])
            run([exe, "-i", a, "-o", b, "-m", exe.parent / "models", "-n", "realesr-animevideov3", "-s", 2, "-f", "png"])
            files = sorted(b.iterdir())
            if len(files) != len(frames[k : k + 36]):
                sys.exit("Real-ESRGAN did not return every frame")
            out += p.map(shrink, files)
        say(f"    smoothed {len(out)}/{len(frames)}")
    return out


def edges(c):
    """Weights for a blur that grows toward the edge in a shape with round corners, and an oval vignette."""
    W, H = c["size"]
    k = c.get("edgeBlur", 0.65)  # 0 is off, 1 is the strongest
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    u, v = abs(x - W / 2) / (W / 2), abs(y - H / 2) / (H / 2)

    def ease(d, a, b):
        r = np.clip((d - a) / (b - a), 0, 1)
        return r * r * r * (r * (r * 6 - 15) + 10)

    mix = lambda weak, strong: weak + (strong - weak) * k
    p = ease((u**3 + v**3) ** (1 / 3), mix(0.52, 0.42), mix(1.22, 1.18)) * 4
    far = np.sqrt(u * u + v * v)
    return {
        "blur": [(mix(a, b) * H / 1080, np.clip(1 - abs(p - i - 1), 0, 1)[..., None]) for i, (a, b) in enumerate([(1.2, 2), (2.6, 4.5), (4.4, 8), (7, 13)])] if k else [],
        "keep": np.clip(1 - p, 0, 1)[..., None] if k else np.float32(1),
        "vig": (1 - mix(0.24, 0.40) * ease(np.sqrt(u * u + v * v * 0.8), 0.35, 1.4))[..., None].astype(np.float32) if k else np.float32(1),
        "spot": np.clip(1.25 - 1.25 * far**1.6, 0, 1)[..., None],
    }


def effects(c, t):
    """Zoom, brightness and dark corners at output time t."""
    keys = lambda u, *p: float(np.interp(u, [a for a, _ in p], [b for _, b in p]))
    beat = 60 / c["song"].get("bpm", 140)
    zoom, bright, dark = 1.0, 1.0, 0.0
    drops = [k for z in c["clips"] for k, s in zip(z["at"], z["shots"]) if s.get("effect") == "drop"]
    for z in c["clips"]:
        for k, s in zip(z["at"], z["shots"]):
            u, kind = t - k, s.get("effect", "kill")
            if kind == "none" or not -0.4 < u < 2 * beat:
                continue
            if kind == "drop":
                zoom *= keys(u, (-0.4, 1), (-0.2, 1.06), (0, 1.25), (0.04, 1.28), (0.25, 1.08), (max(2 * beat, 0.3), 1))
                bright *= keys(u, (-0.01, 1), (0, 1.35), (0.06, 1.25), (0.16, 1))
                dark = max(dark, keys(u, (0.05, 0), (0.12, 0.55), (2 * beat - 0.1, 0.35), (2 * beat, 0)))
            elif drops and k < drops[0]:  # stay calm until the song arrives
                zoom *= keys(u, (-0.03, 1), (0, 1.07), (0.35, 1))
            else:
                zoom *= keys(u, (-0.05, 1), (0, 1.13), (0.03, 1.15), (0.45, 1))
                bright *= keys(u, (-0.01, 1), (0, 1.35), (0.05, 1.3), (0.14, 1))
                dark = max(dark, keys(u, (0.06, 0), (0.12, 0.6), (max(beat * 0.6, 0.13), 0.5), (max(beat, 0.14), 0)))
    return zoom, bright, dark


def captions(c):
    """Each caption as (from, to, letters, dark outline, glow)."""
    W, H = c["size"]
    out = []
    for s in c.get("captions", []):
        size = round(H * 0.1)
        while True:
            font = ImageFont.truetype(c["font"], size)
            im = Image.new("L", (W, H))
            pen = ImageDraw.Draw(im)
            box = pen.textbbox((W / 2, H * 0.775), s["text"], font=font, anchor="mm")
            if box[2] - box[0] < W * 0.86 or size < 12:
                break
            size = int(size * 0.9)
        pen.text((W / 2, H * 0.775), s["text"], font=font, fill=255, anchor="mm")
        m = np.asarray(im, np.float32) / 255
        r = max(3, round(H / 120)) | 1
        o = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (r, r)))
        g = np.minimum(1, cv2.GaussianBlur(o, (0, 0), H / 68) * 1.3)
        rgb = s.get("glow", "#1e96ff").lstrip("#")
        out.append((s["from"], s["to"], m[..., None], o[..., None], g[..., None], np.array([int(rgb[i : i + 2], 16) for i in (4, 2, 0)], np.float32)))
    return out


def look(c, E, C, f, t):
    W, H = c["size"]
    zoom, bright, dark = effects(c, t)
    if zoom > 1.0005:
        f = cv2.warpAffine(f, np.float32([[zoom, 0, W / 2 * (1 - zoom)], [0, zoom, H / 2 * (1 - zoom)]]), (W, H), flags=cv2.INTER_LINEAR)
    o = f.astype(np.float32) * E["keep"]
    for s, w in E["blur"]:
        k = max(1, int(s // 3))
        g = cv2.resize(f, (W // k, H // k), interpolation=cv2.INTER_AREA) if k > 1 else f
        g = cv2.GaussianBlur(g, (0, 0), s / k)
        o += (cv2.resize(g, (W, H), interpolation=cv2.INTER_LINEAR) if k > 1 else g) * w
    o *= bright * E["vig"]
    if dark:
        o *= 1 - dark * (1 - E["spot"])
    for a, b, m, k, g, rgb in C:
        if a <= t < b:
            u = min(1, (b - t) / 0.1) * min(1, (t - a) / 0.04 + 0.3)
            o = o * (1 - 0.55 * u * g) + rgb * (0.55 * u * g)
            o = o * (1 - u * k) + np.array([40, 14, 6], np.float32) * (u * k)
            o = o * (1 - u * m) + 255 * u * m
    o *= np.clip((c["length"] - t) / 0.9, 0, 1)
    return np.clip(o, 0, 255).astype(np.uint8)


def swapped(a, b):
    """True when no in-between frame exists, for example when the gun changes to a knife."""
    a, b = [cv2.cvtColor(cv2.resize(x, (640, 360), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY) for x in (a, b)]
    u = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM).calc(a, b, None)
    gx, gy = np.meshgrid(np.arange(640, dtype=np.float32), np.arange(360, dtype=np.float32))
    m = cv2.remap(b, gx + u[..., 0], gy + u[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return np.abs(m.astype(int) - a).mean() > 11


def between(c, d, frames):
    """AI frames between neighbors. File k is at position k / STEPS."""
    exe, a, b = Path(c["rife"]), Path(d, "in"), Path(d, "out")
    a.mkdir(parents=True), b.mkdir()
    for j, f in enumerate(frames):
        cv2.imwrite(str(a / f"{j:05d}.png"), f, [cv2.IMWRITE_PNG_COMPRESSION, 1])
    run([exe, "-i", a, "-o", b, "-m", exe.parent / "rife-v4.6", "-n", len(frames) * STEPS, "-f", "%05d.png"])
    files = sorted(b.iterdir())
    if len(files) != len(frames) * STEPS:
        sys.exit("RIFE did not return every frame")
    return files


def key(*x):
    return hashlib.sha256(json.dumps([VERSION, *x], sort_keys=True).encode()).hexdigest()[:12]


def segment(c, z, E, C):
    """One clip with every effect, at 60 fps. Returns the file."""
    W, H = c["size"]
    beat = c["song"].get("bpm")
    kills = [[k, s.get("effect")] for y in c["clips"] for k, s in zip(y["at"], y["shots"])]
    st = os.stat(z["file"])
    same = [z["file"], st.st_size, st.st_mtime_ns, c["size"], z.get("hues", c.get("hues")), c.get("grade"), c.get("realesrgan")]
    out = Path(c["work"], f"part-{key(same, z['T'], z['P'], z['pieces'], z['slow'], kills, beat, c.get('edgeBlur'), c.get('captions'), c.get('font'), c.get('rife'), c['length'])}.mp4")
    if out.exists():
        return out
    fps = z["info"]["fps"]
    p0, p1 = z["P"][0], z["P"][-1]
    use = []  # (first frame, last frame + 1, warped from, warped to, slow entry)
    for a, b, w0, w1 in z["pieces"]:
        if w1 <= p0 or w0 >= p1:
            continue
        v = (b - a) / (w1 - w0)
        a, b, w0, w1 = a + max(0, p0 - w0) * v, b - max(0, w1 - p1) * v, max(w0, p0), min(w1, p1)
        i, j = round(a * fps), max(round(a * fps) + 1, round(b * fps))
        use.append((i, j, w0, w1, next((s for s in z["slow"] if s["from"] <= (a + b) / 2 <= s["to"]), None)))
    first, last = use[0][0], use[-1][1]
    want = sorted({k for i, j, *_ in use for k in range(i, j + 1)})
    clean = Path(c["work"], f"clean-{key(same, want)}.mkv")
    if not clean.exists():
        got = decode(c, z, first / fps, last - first + 1)
        got = [got[min(k - first, len(got) - 1)] for k in want]
        done = polish(c, z, got, gamma_for(got[:: max(1, len(got) // 6)]))
        tmp = clean.with_suffix(".tmp")
        run(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", fps, "-i", "-", "-c:v", "libx264rgb", "-preset", "veryfast", "-crf", "5", "-f", "matroska", tmp], input=b"".join(f.tobytes() for f in done))
        tmp.rename(clean)
        del got, done
    X = np.frombuffer(run(["ffmpeg", "-v", "error", "-i", clean, "-pix_fmt", "bgr24", "-f", "rawvideo", "-"]), np.uint8).reshape(-1, H, W, 3)
    F = dict(zip(want, X))
    with tempfile.TemporaryDirectory(dir=c["work"]) as tmp:
        parts = []
        for n, (i, j, w0, w1, slow) in enumerate(use):
            ids, files, hard = list(range(i, j)), None, set()
            if slow:  # recordings repeat frames, and a repeat freezes slow motion
                ids = [i]
                for k in range(i + 1, j + 1):
                    if np.abs(F[k][::4, ::4].astype(int) - F[ids[-1]][::4, ::4]).mean() > 0.3:
                        ids.append(k)
                if c.get("rife") and len(ids) > 1:
                    files = between(c, Path(tmp, str(n)), [F[k] for k in ids])
                    hard = set() if slow.get("smooth") else {k for k in range(len(ids) - 1) if swapped(F[ids[k]], F[ids[k + 1]])}
                    if hard:
                        say(f"    slow part: no AI frames at {[round(ids[k] / fps, 2) for k in sorted(hard)]} s (hard change)")
            parts.append((w0, w1, ids, files, hard))

        def frame(t):
            w = float(np.interp(t, z["T"], z["P"]))
            w0, w1, ids, files, hard = next((p for p in parts if w < p[1]), parts[-1])
            u = np.clip((w - w0) / (w1 - w0), 0, 1)
            if files:
                p = u * (len(ids) - 1)
                k = min(int(p), len(ids) - 1)
                g = round((p - k) * STEPS)
                if g in (0, STEPS) or k in hard:
                    return F[ids[min(k + (g > STEPS // 2), len(ids) - 1)]]
                return cv2.imread(str(files[k * STEPS + g]))
            return F[ids[min(int(u * len(ids) + 1e-3), len(ids) - 1)]]

        part = out.with_suffix(".tmp")
        e = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", "60", "-i", "-", "-vf", "scale=out_color_matrix=bt709:out_range=tv:flags=lanczos+accurate_rnd+full_chroma_int,format=yuv420p", *BT709, "-c:v", "libx264", "-preset", "ultrafast", "-crf", "12", "-f", "mp4", str(part)], stdin=subprocess.PIPE)
        times = [z["t0"] + k / 60 for k in range(round((z["t1"] - z["t0"]) * 60))]
        with ThreadPoolExecutor(CPUS) as pool:
            for k in range(0, len(times), 32):  # small batches keep memory flat
                for f in pool.map(lambda t: look(c, E, C, frame(t), t), times[k : k + 32]):
                    e.stdin.write(f.tobytes())
        e.stdin.close()
        if e.wait():
            sys.exit("ffmpeg could not write a part")
        part.rename(out)
    return out


# --- sound


def game_sound(c, z):
    """The clip's own sound. In slow motion every sound plays at real speed from its own moment in the picture."""
    n = round((z["t1"] - z["t0"]) * SR)
    track = z.get("audioTrack", c.get("audioTrack", 0))
    if not z["info"]["audio"]:
        return np.zeros((n, 2))
    if track >= z["info"]["audio"]:
        sys.exit(f"{Path(z['file']).name} has {z['info']['audio']} audio tracks, so audioTrack {track} does not exist")
    start = max(0, z["from"] + z.get("audioDelay", c.get("audioDelay", 0)))
    x = pcm(z["file"], start, z["to"] - z["from"] + 3, track)
    t = z["t0"] + np.arange(n) / SR
    w = np.interp(t, z["T"], z["P"])
    y, xs = np.zeros((n, 2)), np.arange(len(x))
    for a, b, w0, w1 in z["pieces"]:
        i, j = np.searchsorted(w, [w0, w1])
        if j <= i:
            continue
        slow = (b - a) / (w1 - w0) < 0.99
        r = int((0.05 if slow else 0.012) * SR)
        j2 = min(n, j + r)  # overlap with the next piece
        s = a + (w[i] - w0) * (b - a) / (w1 - w0) + (t[i:j2] - t[i]) if slow else a + (w[i:j2] - w0)
        g = np.ones(j2 - i)
        q = min(r, len(g))
        if i:
            g[:q] = np.linspace(0, 1, q)
        if j2 > j:
            g[j - i :] = np.linspace(1, 0, j2 - j)
        p = (s - z["from"]) * SR
        y[i:j2] += np.stack([np.interp(p, xs, x[:, k], left=0, right=0) for k in (0, 1)], 1) * g[:, None]
    up = np.sin(np.linspace(0, np.pi / 2, int(FADE * SR)))[:, None]
    y[: len(up)] *= up
    y[-len(up) :] *= up[::-1]
    return y


def soundtrack(c):
    N = round(c["length"] * SR)
    fit = lambda x: np.vstack([x[:N], np.zeros((max(0, N - len(x)), 2))])
    song = fit(pcm(c["song"]["file"], c["song"].get("start", 0), c["length"])).astype(float)
    T = np.arange(N) / SR
    beat = 60 / c["song"].get("bpm", 140)
    low = sosfiltfilt(butter(3, 95, "low", fs=SR, output="sos"), song, axis=0)
    gone = np.zeros(N)
    for z in c["clips"]:
        for k, s in zip(z["at"], z["shots"]):
            if s.get("effect") == "drop":  # only the low end leaves before a drop, the song itself goes on
                gone = np.maximum(gone, np.interp(T, [k - 3 * beat, k - 1.2 * beat, k - 0.008, k], [0, 1, 1, 0]))
    song -= low * gone[:, None]
    game = np.zeros((N, 2))
    for z in c["clips"]:
        y, k = game_sound(c, z), round(z["t0"] * SR)
        y = y[: N - k]
        game[k : k + len(y)] += y
    game = sosfiltfilt(butter(2, 120, "high", fs=SR, output="sos"), game, axis=0)
    song *= 0.84 / max(np.abs(song).max(), 1e-9)
    loud = np.percentile(np.abs(game), 99.9)
    mix = song + (game * 0.23 / loud * c.get("gameVolume", 1) if loud > 1e-5 else 0)
    mix *= np.clip(np.minimum(T, (N - 1) / SR - T), 0, 1)[:, None]  # straight fade, 1 s at both ends
    mix *= min(1, 0.86 / max(np.abs(mix).max(), 1e-9))
    return mix.astype(np.float32)


# --- commands


def ready(path, work=False):
    c = load(path)
    for z in c["clips"]:
        z["info"] = probe(z["file"])
    if work:
        c["work"] = c["out"] + ".work"
        os.makedirs(c["work"], exist_ok=True)
    return plan(c)


def label(f, text, w):
    f = cv2.resize(f, (w, round(w * f.shape[0] / f.shape[1])), interpolation=cv2.INTER_AREA)
    for color, thick in ((0, 3), (255, 1)):
        cv2.putText(f, text, (5, f.shape[0] - 7), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (color,) * 3, thick, cv2.LINE_AA)
    return f


def grid(cells, cols):
    cells += [np.zeros_like(cells[0])] * (-len(cells) % cols)
    return np.vstack([np.hstack(cells[k : k + cols]) for k in range(0, len(cells), cols)])


def save(path, img):
    if not cv2.imwrite(str(path), img):
        sys.exit(f"cannot write {path}")
    say(path)


def cmd_sheet(video, a, b, out, fps=None):
    a, b = float(a), float(b)
    rate = float(fps) if fps else min(30, 60 / (b - a))
    n = round((b - a) * rate)
    if not 0 < n <= 240:
        sys.exit("a sheet holds 1 to 240 frames: use a shorter range or a lower rate")
    raw = run(["ffmpeg", "-v", "error", "-ss", a, "-i", video, "-vf", f"fps={rate},scale=320:-2,format=bgr24", "-frames:v", n, "-f", "image2pipe", "-c:v", "bmp", "-"])
    cells, p = [], 0
    while p < len(raw):
        size = int.from_bytes(raw[p + 2 : p + 6], "little")
        cells.append(label(cv2.imdecode(np.frombuffer(raw[p : p + size], np.uint8), 1), f"{a + len(cells) / rate:.2f}", 320))
        p += size
    if not cells:
        sys.exit("no picture in that range")
    save(out, grid(cells, 6))


def cmd_hits(song, start=0, length=60):
    start, length = float(start), float(length)
    x = pcm(song, start, length, rate=22050)
    top, phase = tempo(x, 22050)
    t, w = find_hits(x, 22050)
    say(f"tempo {' or '.join(f'{b:.2f}' for b in top)} BPM, first beat {phase:.3f} s after the start")
    say("level per second", *[int(100 * np.sqrt((x[k : k + 22050] ** 2).mean())) for k in range(0, len(x) - 22049, 22050)])
    strong = np.sort(w)[-min(len(w), 40)] if len(w) else 0
    say("strong hits, seconds after the start:strength")
    say(" ".join(f"{a:.2f}:{b:.1f}" for a, b in zip(t, w) if b >= strong))


def cmd_plan(path):
    show(ready(path))


def cmd_still(path):
    c = ready(path, True)
    E, rows = edges(c), []
    for z in c["clips"]:
        t = z["shots"][0]["t"] - 0.1
        f = decode(c, z, t, 1)
        g = polish(c, z, list(f), gamma_for(f))[0]
        rows += [label(f[0], f"clip {z['n']} before", 960), label(look(c, E, [], g, -9), f"clip {z['n']} after", 960)]
    save(Path(c["work"], "still.png"), grid(rows, 2))


def cmd_render(path):
    c = ready(path, True)
    show(c)
    for k in ("realesrgan", "rife"):
        if not c.get(k) and (k != "rife" or any(z["slow"] for z in c["clips"])):
            say(f"note: {k} is not set, so {'edges are not smoothed' if k == 'realesrgan' else 'slow motion only repeats real frames'}")
    E, C, parts = edges(c), captions(c), []
    for z in c["clips"]:
        parts.append(segment(c, z, E, C))
        say(f"  part {len(parts)}/{len(c['clips'])}")
    wav = Path(c["work"], "mix.f32")
    wav.write_bytes(soundtrack(c).tobytes())
    fc = "".join(f"[{k}:v]settb=1/60,setpts=PTS-STARTPTS[i{k}];" for k in range(len(parts)))
    v = "i0"
    for k in range(1, len(parts)):
        fc += f"[{v}][i{k}]xfade=transition=fade:duration={FADE}:offset={c['clips'][k]['t0']:.4f}[x{k}];"
        v = f"x{k}"
    fc += f"[{v}]setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv[vo]"
    tmp = Path(c["work"], "final.mp4")
    run(["ffmpeg", "-v", "error", "-y", *(x for p in parts for x in ("-i", p)), "-f", "f32le", "-ar", SR, "-ac", 2, "-i", wav, "-filter_complex", fc, "-map", "[vo]", "-map", f"{len(parts)}:a", "-c:v", "libx264", "-preset", "medium", "-crf", 14, "-maxrate", "30M", "-bufsize", "60M", "-profile:v", "high", "-pix_fmt", "yuv420p", *BT709, "-c:a", "aac", "-b:a", "320k", "-t", c["length"], "-movflags", "+faststart", tmp])
    wav.unlink()
    shutil.move(tmp, c["out"])
    say(c["out"])


def cmd_check(path):
    c = ready(path, True)
    kills = [k for z in c["clips"] for k in z["at"]]
    want = {round(k * 60) + d: None for k in kills for d in (-3, 1, 6, 13)}
    every = {k * 120: None for k in range(int(c["length"] / 2) + 1)}
    v, i = cv2.VideoCapture(c["out"]), 0
    while v.grab():  # in order, because a seek is slow and not exact
        if i in want or i in every:
            f = label(v.retrieve()[1], f"{i / 60:.2f}", 320)
            for d in (want, every):
                if i in d:
                    d[i] = f
        i += 1
    if not i:
        sys.exit(f"{c['out']} has no picture: render first")
    for name, d in (("kills", want), ("whole", every)):
        save(Path(c["work"], f"{name}.png"), grid([f for _, f in sorted(d.items()) if f is not None], 8))
    p = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", c["out"], "-map", "0:a", "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True)
    loud = [x.split() for x in p.stderr.splitlines() if x.strip().startswith(("I:", "Peak:"))][-2:]
    x = pcm(c["out"])
    rms = lambda s: float(np.sqrt((s**2).mean()))
    say(f"{i} frames, expected {round(c['length'] * 60)}. {' '.join(' '.join(x) for x in loud)}")
    say(f"level of the first and last 50 ms: {rms(x[: SR // 20]):.3f} {rms(x[round(c['length'] * SR) - SR // 20 : round(c['length'] * SR)]):.3f} (near 0 when the fades work)")


COMMANDS = {"sheet": (cmd_sheet, 4, 5), "hits": (cmd_hits, 1, 3), "plan": (cmd_plan, 1, 1), "still": (cmd_still, 1, 1), "render": (cmd_render, 1, 1), "check": (cmd_check, 1, 1)}

if __name__ == "__main__":
    name, *rest = sys.argv[1:] or [""]
    if name not in COMMANDS or not COMMANDS[name][1] <= len(rest) <= COMMANDS[name][2]:
        print(__doc__, file=sys.stderr)
        sys.exit(2)
    COMMANDS[name][0](*rest)
