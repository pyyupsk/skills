# Sound and Voice

Sound effects and voice-over for a film, from the first file to the mix. `scripts/sound.ts` does the mix. It needs Node.js and `ffmpeg`.

## Contents

1. Where sounds come from
2. Which sound for which event
3. How to place and level them
4. The mix file
5. Voice-over: script, direction, recording
6. Cut the take and lay it on the film
7. Check

## 1. Where sounds come from

Checked in December 2026. Read the license again before you publish.

| Source                                                       | License                                                         | Files in a public repository |
| ------------------------------------------------------------ | --------------------------------------------------------------- | ---------------------------- |
| [SoundKit](https://github.com/soundza/soundkit), 225 effects | CC0 for the audio, no credit. The CC0 claim is the publisher's. | Allowed                      |
| [Mixkit](https://mixkit.co/free-sound-effects/)              | Free license: commercial projects, YouTube and online ads       | Not allowed                  |
| [Sonniss GDC](https://gdc.sonniss.com/)                      | Commercial use in video, no credit                              | Not allowed                  |

One SoundKit file: `curl -fLO https://soundza.com/soundkit/soft-mouse-click.wav`. The site limits the number of files per hour, so download only what you need and keep the files.

Do not use a pack without a license file, such as one that arrives in a chat message. Do not make the effects from sine waves or noise. They sound odd, because they have no tail and never vary.

## 2. Which sound for which event

The names are from SoundKit. The level is for the mix file in §4.

| Event on screen                    | Sound                                                      | Level, dB |
| ---------------------------------- | ---------------------------------------------------------- | --------- |
| Mouse click                        | `soft-mouse-click` with `soft-light-switch-click` under it | -12       |
| Typing                             | `soft-keyboard-click`, several takes                       | -16       |
| Pointer passes a row               | `clean-mouth-pop`                                          | -24       |
| Something is picked up or put down | `space-bar-keystroke`                                      | -12       |
| Camera moves, small                | `quick-air-whoosh`, `light-rope-whoosh`                    | -16       |
| Camera moves, large                | `breath-whoosh`, `metal-skimmer-whoosh`                    | -14       |
| A page or a sheet opens            | `fast-cloth-swish`                                         | -18       |
| Rise before the peak               | `reverse-mallet-riser`                                     | -16       |
| The peak                           | `deep-bass-thump` with `distant-bass-boom`                 | 0         |
| A warm moment, the end card        | `warm-piano-bell`                                          | -14       |
| Paper, a ticket, a file            | `paper-3`                                                  | -14       |
| Room of a place                    | a low hum below 300 Hz, as a bed                           | -16       |

A sound that is long or repeats often must be soft by nature, with almost nothing above 2 kHz. A click may be bright when it ends within 15 ms. Do not cure a harsh sound with a strong low-pass filter, because the result sounds unnatural. Choose another sound.

## 3. How to place and level them

- Give each sound a cause that the viewer sees. Remove the sound if you cannot name it.
- Three or four sounds each second is the limit for a busy part. Leave gaps of half a second elsewhere.
- Make the peak clearly louder than everything else, with 100 to 200 ms of silence in front of it.
- Let sounds tell the story. In one film, the hum of the friend's room stopped each time he disappeared.
- Name more takes of one sound `click.wav`, `click-take1.wav`, `click-take2.wav`. The script takes turns.
- Rename files after their job in the film, so a new pack does not change the mix file.

## 4. The mix file

```json
{
  "fps": 30,
  "frames": 960,
  "sounds": "kit/sound",
  "out": "public/film.wav",
  "cues": [
    { "at": 166, "sound": "click", "db": -12, "pan": 0.1 },
    { "at": 463, "sound": "riser", "db": -16, "until": 463 },
    { "at": 468, "sound": "drop", "db": 0, "room": 0.4 }
  ],
  "beds": [
    {
      "sound": "hum",
      "db": -16,
      "low": 300,
      "on": [
        [0, 166],
        [250, 350]
      ]
    }
  ],
  "hush": [[463, 467]],
  "voice": {
    "take": "kit/voice/take.wav",
    "lines": [
      [0, 3.95, 0.15],
      [4.54, 6.5, 4.25]
    ]
  }
}
```

```bash
node scripts/sound.ts mix sound.json
```

- `at` is the frame where the loudest moment of the file lands. It is not the start of the file.
- `db` compares with other cues. Every file first gets the same level, so -12 is equally loud for each of them.
- Optional for a cue: `speed`, `pan` (-1 to 1), `low` and `high` (filters, in Hz), `room` (0 to 1), `until` (the frame where it stops).
- A bed repeats under the whole film. It is quiet outside its `on` ranges.
- `hush` stops all earlier sounds in that range. Use it once, before the peak.
- `lines` holds `[from, to, at]` in seconds: the part of the take, then its place in the film. Optional: `above` (voice over effects, 4 dB) and `duck` (effects under the voice, 4 dB).

The script writes a 48 kHz file at -14 LUFS with a true peak below -1 dB. It warns when two lines run into each other, and when the result misses the loudness or the peak. If a warning stays, tell the user. Play the file in Remotion with one `<Audio>`, or join it after the render with `-c:v copy -c:a aac -aac_tns 0`. Without `-aac_tns 0`, the encoder made peaks that were 4 dB over the limit.

## 5. Voice-over: script, direction, recording

Write what a person says, not what an ad says. Read it aloud. If you would not say it to a friend, change it.

> So, my friend's coming up on Saturday, and we're trying to pick a train. But every time I open the train site... he's gone. So I go back... and now I can't see the trains. It's kind of ridiculous, honestly. So, I click this... and he just stays there. Oh, that's so much better.

About 70 words need 30 seconds with natural pauses. Use "..." for a pause and a question mark or an exclamation mark for a change of tone.

The direction describes a person, a place and a change of feeling:

> A woman in her late twenties with a warm, bright, slightly raspy voice. Natural conversational American English, recorded on a phone at home, unscripted, as if telling a close friend a small funny story. Real breaths, uneven pace, some words rushed, some stretched. The feeling changes: relaxed at first, then playfully annoyed with a small laugh in the voice, then real relief, then happy and warm at the end. Not an announcer, not an advert, not reading.

Record the whole script in one take with [Qwen3-TTS](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign) VoiceDesign 1.7B (Apache 2.0). It makes a new voice from the description, so it copies no real person. Never clone the voice of a person without their consent.

```python
# uv run --with gradio_client python take.py
from gradio_client import Client

path, status = Client("Qwen/Qwen3-TTS").predict(
    text=SCRIPT, language="English", voice_description=DIRECTION, api_name="/generate_voice_design"
)
```

This public demo receives the script, so tell the user first. Without an account, its free quota was used up after one or two takes a day. A read token of a free Hugging Face account gives more. Ask for it as a secret, and delete it after the last take.

| Method                                                | Result                                          |
| ----------------------------------------------------- | ----------------------------------------------- |
| VoiceDesign 1.7B, one take                            | Natural, accepted for two films                 |
| Qwen3-TTS 0.6B, a clone of our own take, line by line | Correct words, but no shared emotion. Rejected. |
| Kokoro, line by line                                  | Unnatural. Rejected.                            |

Send two or three voices as sound files and let the user choose. Do this before you change the picture.

### Thai voice

Qwen3-TTS has no Thai. Start with [VoxCPM2](https://huggingface.co/openbmb/VoxCPM2), because its license allows commercial use and it makes a new voice from a description. The licenses below come from the model cards in December 2026. Read them again before you publish.

| Model                                                                                                                                                                                             | License of the model         | Commercial film                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------ |
| VoxCPM2                                                                                                                                                                                           | Apache 2.0                   | Yes. Voice from a description.                                                             |
| [MOSS-TTS v1.5](https://huggingface.co/OpenMOSS-Team/MOSS-TTS-v1.5), [ZONOS3-Mini](https://huggingface.co/Zyphra/ZONOS3-Mini)                                                                     | Apache 2.0                   | Yes. Both list Thai. Not tested here.                                                      |
| [Fish Audio Drama 3](https://huggingface.co/fishaudio/drama-3)                                                                                                                                    | Fish Audio Community License | Only below a revenue limit. Read the license first.                                        |
| [F5-TTS-THAI](https://huggingface.co/VIZINTZOR/F5-TTS-THAI)                                                                                                                                       | Says CC BY 4.0               | Avoid. It is trained from F5-TTS, whose model is CC BY-NC, so the label may not be enough. |
| [ThonburianTTS](https://huggingface.co/biodatlab/ThonburianTTS), [OmniVoice](https://huggingface.co/k2-fsa/OmniVoice), Fish Audio S2 Pro, [MMS Thai](https://huggingface.co/facebook/mms-tts-tha) | Non-commercial               | No                                                                                         |

Paid services also speak Thai. ElevenLabs lists Thai for v3 and v4. Its [help page](https://elevenlabs.io/docs/help-center/legal/can-i-publish-the-content-i-generate-on-the-platform) gives commercial rights only for audio made on a paid plan, and not for beta services. Gemini 3.8 Flash TTS lists Thai, but its Flash-Lite model does not. Read the terms of the service before you use either one.

VoxCPM2 needs about 8 GB of video memory. The public demo works without a graphics card, and its queue is often full, so try again after some seconds. It receives the script, so tell the user first.

```python
# uv run --with gradio_client python take.py
from gradio_client import Client

path = Client("openbmb/VoxCPM-Demo").predict(
    text_input=SCRIPT, control_instruction=DIRECTION, reference_wav_path_input=None,
    use_prompt_text=False, prompt_text_input="", api_name="/generate",
)
```

Write the direction in English and start it with "A Thai woman" or "A Thai man". Write the script as people speak, with words such as "นะ", "อะ" and "เลย":

> คือ... เพื่อนจะมาหาวันเสาร์นี้ แล้วเราก็กำลังเลือกรถไฟกันอยู่ แต่พอเปิดเว็บจองตั๋วทีไร... หน้าเพื่อนหายไปทุกที

One test take of this script came back in one piece of 11 seconds. Plan for these results:

- The pauses at "..." were too short for `sound.ts pauses` to find. If the film needs a gap, cut the take at a phrase, or record two or three takes.
- Two speech recognizers did not hear "คือ" at the start, and both heard "จองตั๋วทีไร" wrong. Read each transcript against the script. If two recognizers miss the same words, record again, and ask a Thai speaker to listen.
- Whisper splits Thai words into pieces, such as "เพ", "ื่", "อน". Join the pieces and use the start of the first one as the time of the word.
- Check numbers, prices and English product names by ear. If one is wrong, write it in Thai letters the way people say it.

No Thai take was accepted by a user yet, so send two or three voices before you build on one.

## 6. Cut the take and lay it on the film

1. Get the spoken parts: `node scripts/sound.ts pauses take.wav`.
2. Get the time of each word with a speech recognizer, for example faster-whisper with `word_timestamps=True`.
3. Place the lines. Keep short pauses, and cut a pause of one second to about half. Keep breaths and small laughs.
4. Move the picture to the words. A tab opens on "open", and the pointer reaches a row when the voice names it.
5. Keep the voice away from the peak and from the sound of the logo.

If the user picks another take later, repeat all steps. A new take has other pauses.

## 7. Check

- Transcribe the final video, not the take. Every word must match the script.
- Measure the loudness and the true peak of the final video. Tell the user each value that misses its target.
- Look at the level over time. The peak must stand out, and quiet parts must exist.
- You cannot hear the film. Ask the user about the peak, the balance of voice and effects, and the emotion, with times.
