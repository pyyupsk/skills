# Edit the song

`montage.py` already takes the low end away before a kill with `"effect": "drop"`, mixes the game sound under the song, and fades both ends for 1 second. If the user wants more than that, follow this page. The first steps come from one montage where the user rejected two versions and approved the third. [Flip the beat](#flip-the-beat) comes from seven songs that the user approved after four rounds.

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

### Changes that sound smooth

- Do not switch a filter, such as a telephone voice that becomes normal. Glide through about nine filters between the two over 1 to 2 bars.
- Let the voice run into the drop while only the low end fades. A full stop of even 0.15 s sounds like a broken file.
- Before you call a gap intended, ask whether a listener can tell it from an error.

### A real ending

The song must end, not only become quiet. A fade over separated tracks lets the start of the next word or a stray "s" through, and the song sounds unfinished.

1. Choose the last beat or a tape stop as the end, and cut every track there with a fade of 30 ms.
2. Make the echo only from the last beat before the end, with everything above 4 kHz removed, and let it die in about 1.6 s.
3. Measure the level after the end. It must fall all the way and never rise again.

## What sounded bad

- The whole chorus rebuilt from separated stems, with saturation, a compressor and a limiter on top.
- A high-pass filter on the whole opening.
- Silence before the drop, or a stutter with no music under it.
- Many different tricks in one minute, and a style where everything plays at once.
- Chords of the second chorus copied from the first without a check.

## Check

- Compare the edit with the original in each frequency range. The parts that you did not touch must be equal.
- Look for silence of 40 ms or more in the middle of the song.
- If you find a click, look at the original first, because it can be a hi-hat.
