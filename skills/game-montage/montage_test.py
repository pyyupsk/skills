# /// script
# requires-python = ">=3.10,<3.14"
# dependencies = ["numpy>=2,<3", "scipy>=1.14,<2", "opencv-python-headless>=4.10,<5", "pillow>=11,<13"]
# ///
"""Usage: uv run --script montage_test.py. Makes a song and clips with ffmpeg, then renders a small montage from them."""

import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np

import montage as m

SHOT = 3.0  # the clip turns white and clicks here


def ffmpeg(*a, data=None):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *map(str, a)], input=data, check=True)


def fixtures(d):
    # 120 BPM: a kick every second beat, so hits are at 0.5, 1.5, 2.5 ...
    t = np.arange(12 * m.SR) / m.SR
    song = np.zeros(len(t))
    for k in np.arange(0.5, 12, 1.0):
        u = t - k
        song += np.where(u >= 0, np.sin(2 * np.pi * 60 * u) * np.exp(-np.maximum(u, 0) * 12), 0) * 0.8
    ffmpeg("-f", "f32le", "-ar", m.SR, "-ac", 1, "-i", "-", d / "song.wav", data=song.astype(np.float32).tobytes())
    click = np.where((t >= SHOT) & (t < SHOT + 0.02), np.sin(2 * np.pi * 2000 * t), 0)[: 6 * m.SR]
    vf = f"drawbox=color=white:t=fill:enable='between(t,{SHOT},{SHOT}+0.12)'"
    ffmpeg("-f", "lavfi", "-i", "testsrc2=s=320x180:r=30:d=6", "-f", "f32le", "-ar", m.SR, "-ac", 1, "-i", "-", "-vf", vf, "-pix_fmt", "yuv420p", d / "clip.mp4", data=click.astype(np.float32).tobytes())


def config(d, **over):
    clip = {"file": "clip.mp4", "from": 1.0, "to": 5.0, "shots": [SHOT]}
    c = {"out": "out.mp4", "size": [320, 180], "length": 9.0, "song": {"file": "song.wav", "bpm": 120}, "clips": [clip, {**clip, "slow": [{"from": 3.5, "to": 4.0, "speed": 0.5}]}], **over}
    p = d / "montage.json"
    p.write_text(json.dumps(c))
    return p


def fails(f, *a):
    try:
        f(*a)
    except SystemExit as e:
        return str(e)
    raise AssertionError("it did not stop")


with tempfile.TemporaryDirectory() as d:
    d = Path(d)
    fixtures(d)

    c = m.ready(config(d))
    kills = [k for z in c["clips"] for k in z["at"]]
    assert all(abs((k - 0.5) - round(k - 0.5)) < 0.03 for k in kills), f"kills are not on a kick: {kills}"
    for z in c["clips"]:
        assert max(z["speed"]) <= m.MAX_SPEED + 1e-6 and min(z["speed"]) >= m.MIN_SPEED - 1e-6, z["speed"]
        for k, w in zip(z["at"], z["w"]):  # real speed around the kill, and the kill itself is on time
            got = np.interp([k - m.BEFORE, k, k + m.AFTER], z["T"], z["P"])
            assert np.allclose(got, [w - m.BEFORE, w, w + m.AFTER], atol=1e-6), (got, w)
    slow = c["clips"][1]
    assert abs(slow["pieces"][-1][3] - 4.5) < 1e-9, "half speed for 0.5 s adds 0.5 s"

    clip = {"file": "clip.mp4", "from": 1.0, "to": 5.0, "shots": [{"t": SHOT, "at": 2.2, "effect": "drop"}]}
    assert m.ready(config(d, length=4.5, clips=[clip]))["clips"][0]["at"] == [2.2], "a pinned kill stays where it is"
    clip["shots"][0]["at"] = 20
    assert "since the start" in fails(m.ready, config(d, clips=[clip, {**clip, "shots": [SHOT]}])), "the error names the clip that does not fit"
    clip["cuts"] = [[2.9, 3.1]]
    assert "cut removes a kill" in fails(m.ready, config(d, clips=[clip]))

    p = config(d)
    m.cmd_render(p)
    m.cmd_check(p)
    c = m.ready(p)
    W, H = c["size"]
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", d / "out.mp4", "-f", "rawvideo", "-pix_fmt", "gray", "-"], capture_output=True, check=True).stdout
    light = np.frombuffer(raw, np.uint8).reshape(-1, H, W)[:, 60:120, 100:220].mean((1, 2))
    assert len(light) == 540, len(light)
    for k in kills:
        n = round(k * 60)
        assert light[n + 3] > 200 > light[n - 4], f"the white frame is not at {k}: {light[n - 4 : n + 5]}"
    game = np.zeros(9 * m.SR)
    for z in c["clips"]:
        y, n = m.game_sound(c, z)[:, 0], round(z["t0"] * m.SR)
        game[n : n + len(y)] += y[: len(game) - n]
    for k in kills:
        n = round(k * m.SR)
        loud = np.flatnonzero(np.abs(game[n - m.SR // 4 : n + m.SR // 4]) > 0.2)
        assert len(loud) and abs(loud[0] / m.SR - 0.25) < 0.03, f"the shot is not heard at {k}"
print("ok", file=sys.stderr)
