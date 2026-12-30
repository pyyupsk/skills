# Edit the song

`montage.py` already takes the low end away before a kill with `"effect": "drop"`, mixes the game sound under the song, and fades both ends for 1 second. If the user wants more than that, follow this page. The first steps come from one montage where the user rejected two versions and approved the third. [Flip the beat](#flip-the-beat) comes from two sets that the user approved, 13 songs in all, and from one short character edit.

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
6. After the drop, change something every 8 bars: faster hats, a chopped syllable as a melody, or the original drums. Put a chopped syllable only where the singer rests. Over a line that is still sung, it is clutter.
7. For a drop that hits hard, raise 90 to 250 Hz on the drums and keep each bass note short. More deep bass alone does not feel heavy.
8. Match the mood of the song before the genre. A sad or a cute song can reject a beat that is good by itself. A jersey club beat under a sad song failed, and a slow half-time beat with the voice in front passed.
9. Send one new section first. A sound that the user approved for 16 seconds did not carry the full song, and the user stopped that version.

### Check the grid on the real drums

A script that finds the offset of the drums can be wrong. It once moved a correct grid, and the new drums came 50 ms late in three drafts. If two methods disagree, look at the average loudness around the grid point, and trust that:

```python
import numpy as np


def around(drums, sr, bpm, zero, bars, step=0):
    """drums: mono stem. Average level (dB) from 80 ms before to 120 ms after one 16th step of each bar, every 10 ms."""
    n, rows = int(0.01 * sr), []
    for b in bars:
        i = int((zero + (b + step / 16) * 240 / bpm) * sr)
        rows.append((drums[i - 8 * n : i + 12 * n] ** 2).reshape(-1, n).mean(1))
    return [round(float(v)) for v in 10 * np.log10(np.median(rows, 0) + 1e-9)]
```

On a correct grid, the level jumps at the ninth value. Test the kick (step 0) and the snare. Some drums rise slowly, so look for the peak there, not for the first sound.

### Put the cuts on the lyrics

Bar numbers alone put cuts in the middle of a line. Before you choose a cut, separate the voice, get the words with their times (for example with `faster-whisper` and `word_timestamps=True`), and write each line as a bar position.

- Find the pickup, the few words that the singer starts before the chorus. They must stay whole. A stutter or a tape stop over them removes the words that lead into the drop.
- Put a rewind, a fill or a chopped syllable only in a rest of the voice. Measure the rests on the separated voice, because the times from speech to text are not exact.
- Start and end the edit at the edge of a line.
- Use one unbroken part of the song. In a flip, a join between two parts was heard at once, even with a crossfade. If the song has no part of the right length, make the edit shorter.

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
- At a change of beat, let the old drums and bass sink to about a third over the last 3 beats. Start the new kick and bass at full level, and let the new hats grow over 2 bars.
- Fill the last beats before a change with the reverb of the song itself. In one draft, the level fell by 8 dB for two beats while the singer rested, and the drop then sounded like a jump.
- Do not take all drums away for a quiet part. Keep them at about half, or the user hears it as missing sound.
- Give the new drums a little reverb, about 15%, so that they sound as if they are in the same room as the song.

### An ending that lands

There are two ways to fail. A plain fade over the separated tracks lets the start of the next word or a stray "s" through, so the song sounds unfinished. A cut of every track at the last word, with only an echo after it, sounds too final. The user approved that cut in one set, and rejected it in the next one.

1. Let the singer finish the line. If the next line starts soon, mute only the voice there, and let the music go on.
2. Take the parts away in order over 2 to 3 bars: drums first, then bass, then the music. Close the high range slowly at the same time.
3. Choose the ending from the mood or the words, and do not use the same one for every song:

| Song                | Ending that passed                                               |
| ------------------- | ---------------------------------------------------------------- |
| Sad                 | The quiet music of the song itself plays on and fades            |
| Dreamy              | The last word echoes from side to side, and the song floats away |
| Playful             | The tape slows down over 2 beats                                 |
| Club                | The last word repeats, shorter and shorter, then a tape stop     |
| A drive at night    | The sound moves to one side and goes far away, like a car        |
| A line about a call | The whole song glides into a telephone sound                     |

Nothing can come back after the end. These three mistakes brought a word back:

- An echo with a long gap, 4 beats in one draft, is heard as a new word after the stop. Use a gap of 1.5 beats or less, or only reverb.
- A tape stop that is too long plays past the last word into the next sound. A stop with a falling speed uses a bit less than half of its own length from the song.
- A tape stop that is louder than the repeats before it. Make each piece a little softer than the last one.

This finds a sound that comes back:

```python
import numpy as np


def returns(x, sr, rise=4):
    """x: samples by channels. Returns (seconds, dB before, dB after) for each rise after the last moment at song level."""
    n = int(0.1 * sr)
    v = 10 * np.log10((x[: len(x) // n * n] ** 2).mean(1).reshape(-1, n).mean(1) + 1e-9)
    end = int(np.flatnonzero(v > np.median(v) - 6)[-1]) + 1
    low, found = np.inf, []
    for i in range(end, len(v)):
        low = min(low, v[i])
        if v[i] - low >= rise and v[i] > -55:
            found.append((round(i / 10, 1), round(float(low)), round(float(v[i]))))
            low = v[i]
    return found
```

It does not see a word that comes back at almost the level of the song. Print the last 12 seconds in steps of 0.2 s too, and make sure that the level falls from the start of the ending to silence.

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
- A join between two parts of the song, and a chopped voice over a line that is still sung.
- The same kind of ending on every song of a set.
- Many different tricks in one minute, and a style where everything plays at once.
- Chords of the second chorus copied from the first without a check.

## Check

- Compare the edit with the original in each frequency range. The parts that you did not touch must be equal.
- Look for silence of 40 ms or more in the middle of the song.
- Print the level of each beat around every change, and run `returns` on the end.
- Run `harsh` on the whole file, and ask the user to listen for hiss, "s" sounds and cymbals.
- If you find a click, look at the original first, because it can be a hi-hat.
