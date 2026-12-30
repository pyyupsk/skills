# Edit the song

`montage.py` already takes the low end away before a kill with `"effect": "drop"`, mixes the game sound under the song, and fades both ends for 1 second. If the user wants more than that, follow this page. The first steps come from one montage where the user rejected two versions and approved the third. [Flip the beat](#flip-the-beat) comes from seven songs that the user approved after four rounds, and from one short character edit.

Ask first which of the two the user wants. A light edit keeps the song and changes a few moments. A flip keeps the singer and puts a new beat under them, so that everyone hears at once that it is an edit. When a user asks for an "edit audio" and hears only small changes, they can say that they do not notice what was edited.

## Rules for a light edit

1. The original song stays the main sound. Change only the beats before a drop and the moments where you add bass.
2. Before a drop, remove only the low end. The voice and the music go on. In eight edits made by other people, the range from 30 to 90 Hz was 20 to 60 dB lower before the drop, and the middle range changed by only a few dB.
3. Use a fade, a filter or a tail of reverb or echo at every change. Never cut hard.

## Steps

1. Get the best source file that the user has, and convert it once to a 48 kHz WAV. Do not encode it again until the final video.
2. Find the tempo and the real time of the kicks. A grid that is 0.04 s off is audible.
3. Choose one continuous part of the song where the chorus starts at the drop. Then there is no join in the song.
4. For 3 to 4 beats before the drop, fade out everything below 95 Hz.
5. Add a quiet tail before the drop: a reversed reverb made from the first syllable after the drop, and an echo on the last word.
6. For a vocal chop, separate the voice with demucs (`htdemucs_ft --two-stems vocals`). Repeat one syllable three times at 1/2 beat, then four times at 1/4 beat. Fade each one in for 12 ms and out for 50 ms. Keep the music under it, and end with the singer's own words before the drop.
7. For bass on the kills, add a sine of 0.3 to 0.42 s that falls quickly. Lower the bass of the song while it plays. Take each note from the separated bass, because the kick makes a reading from the full song wrong.
8. Lower the whole song to make room for the bass, with a peak near -1.5 dBTP. Do not use a limiter for that.

If the song file has fades at its ends, remove them, because `montage.py` adds its own.

## Flip the beat

1. Separate the voice, drums, bass and the rest with demucs (`htdemucs`).
2. Choose one idea that suits the song: trap, jersey club, half time, or a real switch and back. Do not use the same idea and the same tricks for every song.
3. Keep the voice at its pitch, or go up by one semitone. Speed the song up rather than down. At 90% speed, the user said that the singer sounded heavy and slow.
4. Leave the first bars almost as they are, take the drums and bass away little by little, and bring the new beat in on the drop.
5. Find the bass notes in the separated bass, bar by bar. Lower the other sounds for a moment under each kick.
6. After the drop, change something every 8 bars: faster hats, a chopped syllable as a melody, or the original drums.
7. For a drop that hits hard, raise 90 to 250 Hz on the drums and keep each bass note short. More deep bass alone does not feel heavy.

8. Match the mood of the song before the genre. A sad or a cute song can reject a beat that is good by itself.
9. Send one new section first. A sound that the user approved for 16 seconds did not carry the full song, and the user stopped that version.

### A drop with impact

- Take away hiss, wind and crash cymbals on the drop. They cover the hit, and the user said that it had no impact.
- Match the length of the bass to the mood. A long, deep boom was too dark for a cute song. A short bass note that bounces on the root of the chord, with a soft music box chord on top, passed.
- Lower everything else by about 20% for the first 0.03 s, and let it come back in 0.2 s.
- If the user has an edit that they like, separate it too, and measure the level of its voice, drums, bass and the rest around the drop. Copy those distances, not its sound quality.

### Extra notes and voice lines

- Put small melodies only where the singer pauses. Measure the level of the separated voice for each quarter of a beat, and use the quiet ones. Take the notes from the chord of that moment.
- If you raise the key by more than one semitone, keep the color of the voice, or it turns shrill. Rubberband does this with `-F` (`--formant`). With it, 3 semitones up passed.
- For a line spoken by a character, use the official voice from a trailer, and credit it. Separate the voice from the music first. Put the line on the picture where it belongs, best on the very scene where the character says it.
- To line up a second recording of the same song, separate both, and slide the loudness curve of one stem over the other. The raw waves of two masters can disagree even when the time is right.

### Changes that sound smooth

- Do not switch a filter, such as a telephone voice that becomes normal. Glide through about nine filters between the two over 1 to 2 bars.
- Let the voice run into the drop while only the low end fades. A full stop of even 0.15 s sounds like a broken file.
- Before you call a gap intended, ask whether a listener can tell it from an error.

### A real ending

The song must end, not only become quiet. A fade over separated tracks lets the start of the next word or a stray "s" through, and the song sounds unfinished.

1. Choose the last beat or a tape stop as the end, and cut every track there with a fade of 30 ms.
2. Make the echo only from the last beat before the end, with everything above 4 kHz removed, and let it die in about 1.6 s.
3. Measure the level after the end. It must fall all the way and never rise again.

## Sounds that hurt the ear

The mean level of a section hides short peaks. In one draft, all sections measured well, but a synth at 2 to 3 kHz was 11 dB louder than in the approved edit, and the user heard it at once.

Compare each high range in steps of 50 ms with an edit that the user approved, or with the original song at the same loudness:

```python
import numpy as np
from scipy.ndimage import minimum_filter1d, uniform_filter1d
from scipy.signal import butter, sosfiltfilt

RANGES = [(1000, 2000), (2000, 3500), (3500, 6000), (6000, 10000), (10000, 16000)]


def band(x, sr, low, high):
    return sosfiltfilt(butter(4, (low, high), "band", fs=sr, output="sos"), x, axis=0)


def harsh(x, good, sr, over=2):
    """x, good: samples by channels, at the same loudness. Returns (range, seconds, dB over the loudest moment of good)."""
    n = int(0.05 * sr)
    level = lambda y: 10 * np.log10((y[: len(y) // n * n] ** 2).mean(1).reshape(-1, n).mean(1) + 1e-12)
    found = []
    for r in RANGES:
        e = level(band(x, sr, *r)) - level(band(good, sr, *r)).max()
        found += [(r, round(float(i) * 0.05, 2), round(float(e[i]), 1)) for i in np.flatnonzero(e > over)]
    return found


def tame(x, sr, low, high, top):
    """Lowers one range only while it is louder than top (dB, RMS over 20 ms). The rest of the song does not change."""
    b = band(x, sr, low, high)
    e = np.sqrt(uniform_filter1d((b**2).mean(1), int(0.02 * sr)).clip(1e-12))
    g = np.minimum(1, 10 ** (top / 20) / e)
    g = uniform_filter1d(minimum_filter1d(g, int(0.03 * sr)), int(0.02 * sr))
    return x + b * (g - 1)[:, None]
```

Look up which stem causes each peak, and tame that stem before the mix. Set `top` about 1.5 dB above the loudest 50 ms of the good version in that range, because `tame` measures shorter moments than `harsh`. A fixed equalizer makes the whole song dull instead.

## What sounded bad

- The whole chorus rebuilt from separated stems, with saturation, a compressor and a limiter on top.
- A high-pass filter on the whole opening.
- Silence before the drop, or a stutter with no music under it.
- Many different tricks in one minute, and a style where everything plays at once.
- Chords of the second chorus copied from the first without a check.

## Check

- Compare the edit with the original in each frequency range. The parts that you did not touch must be equal.
- Look for silence of 40 ms or more in the middle of the song.
- Run `harsh` on the whole file, and ask the user to listen for hiss, "s" sounds and cymbals.
- If you find a click, look at the original first, because it can be a hi-hat.
