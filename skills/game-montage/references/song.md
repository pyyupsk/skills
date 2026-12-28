# Edit the song

`montage.py` already takes the low end away before a kill with `"effect": "drop"`, mixes the game sound under the song, and fades both ends for 1 second. If the user wants more than that, follow this page. These steps come from one montage where the user rejected two versions and approved the third.

## Rules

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

## What sounded bad

- The whole chorus rebuilt from separated stems, with saturation, a compressor and a limiter on top.
- A high-pass filter on the whole opening.
- Silence before the drop, or a stutter with no music under it.
- Chords of the second chorus copied from the first without a check.

## Check

- Compare the edit with the original in each frequency range. The parts that you did not touch must be equal.
- Look for silence of 40 ms or more in the middle of the song.
- If you find a click, look at the original first, because it can be a hi-hat.
