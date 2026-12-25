# Product Films

How to make a promo or launch film that people want to watch to the end. Use it for any video that sells a product, an app, an extension or a site. It replaces the feature-by-feature skeleton in `video-types.md` §1.

These rules come from two finished films and one rejected draft. The draft followed the usual skeleton: one line of text for each feature, gray boxes in place of the interface, flat color and three synthetic sounds. The user called it terrible. The films below used the same tool and the same product.

## Contents

1. Signs of a weak draft
2. Story
3. Material
4. Carrier, light and peak
5. Gate: beat sheet and three style frames
6. Voice-over, or no voice
7. Build
8. Sound
9. Look, then ask
10. Mistakes that cost a round

## 1. Signs of a weak draft

Stop and go back to the story if two of these are true:

- Each scene is a headline about one feature.
- The interface is gray bars and empty boxes.
- No person appears, and nobody needs anything.
- Scenes change because a new sheet covers the old one.
- The film explains the product, but nothing happens because of it.
- The picture is store screenshots that move.

## 2. Story

Write one sentence before anything else: who needs what, what stands in the way, and what the product changes. For example: "A friend visits on Saturday, they pick a train together on a call, but he disappears each time the train page opens."

- Start with the person, not with the feature. The product is only the bridge.
- End on what the person got, such as a reply, a ticket or a meal. Do not end on the button or the exported file.
- Leave out every feature that does not help this story.
- Show the problem long enough to feel it. Speed it up until the peak.
- Say only what is true of the product. Do not speak for another company.

## 3. Material

Find the material before the story is final. A good clip is worth more than the first idea, so change the story to fit it.

- Use real photos or footage of people. Watch the whole clip, not only its thumbnail. For a call, the person must face the camera.
- Read the license of each item and save its text and link beside the file. Check commercial use, ads and credit.
- Use the real interface, or draw it at full detail with real text, times and prices. Scale it as a whole. In a vertical film, its text has a minimum size (`platform-specs.md` §2).
- Mark invented brands as invented, and use a reserved domain such as `.example`.
- Do not use the logo of another company without permission.

## 4. Carrier, light and peak

- **Carrier**: one shape or object takes the viewer through the whole film. Its place and speed in one scene continue in the next, so no cut shows. Take it from the story: a potter's wheel, a call window. It becomes the logo at the end.
- **Light**: give the film one light source that means something. In the call film, the blurred video was the only lamp, so the room went dark each time the person disappeared.
- **Peak**: choose one moment. Everything before it speeds up, then comes a short silence, then the strongest sound. After it, the film slows down.
- **End card**: a plain page with the logo, the name, one line and the address. One small playful move on the logo is enough.

Do not add counters, step bars, clocks, chips or small labels. They read as machine-made.

## 5. Gate: beat sheet and three style frames

Do not animate yet. Send both of these and wait for a yes:

1. A beat sheet with four columns: time, picture, how it turns into the next scene, sound.
2. Three frames at final quality: the opening, the peak and the moment after. Use the real footage, light, shadows and type.

If no real person appears in the film, say so here and give the reason, for example that no clip with a usable license fits the story. Offer one version with a person, so the user can choose.

Ask here about the voice-over and the formats. A rejected style frame costs minutes. A rejected film costs an hour.

## 6. Voice-over, or no voice

The script example, the direction and the recording steps are in `sound-and-voice.md` §5 and §6.

Record the voice before the final timing, because the picture follows the voice. Do not speed up the voice to fit the picture.

- Write it as one person who tells a friend what happened: "So, my friend's coming up on Saturday, and we're trying to pick a train." Use "I" and "we", unfinished thoughts, and words such as "honestly" and "okay".
- Do not write slogans or a row of short jokes. A joke that needs perfect delivery fails with a synthetic voice.
- Explain a strange product name the way a person does: "It's called PiP, like, picture-in-picture."
- Record the whole script in one take. Lines recorded one by one have no shared emotion.
- Describe the voice, the place and the change of feeling: "relaxed at first, then playfully annoyed, then real relief, then happy". Add what it is not: "not an announcer, not reading".
- Make two or three different voices and let the user choose by ear, before you lay one on the picture.
- Transcribe the take with word times. Cut at the pauses, shorten the long ones, and put clicks and cuts on the words that name them.

Qwen3-TTS VoiceDesign 1.7B (Apache 2.0) gave the takes that users accepted. Its small 0.6B model, line by line, did not. A public demo gets the script, so ask first if the script is confidential. It has no Thai. For a Thai voice, read `sound-and-voice.md` §5.

### A film without a voice

Offer this at the gate. It fits a story that the picture can tell alone, and most social video plays muted anyway. Two test films worked this way: a budget app in Thai and a command-line tool.

- Test the story first. Cover the sound column of the beat sheet and read only the pictures. If the need, the obstacle or the change is missing, fix the picture. Do not add a caption that explains it.
- Put the words inside the scene, where a person would write or read them: a chat message, a note in pencil, an amount, a terminal line. The budget film opens with a friend's message about dinner and "can't, this is all I have left". It ends with the same friend and "let's go!".
- Let one question open the film and let the same place answer it at the end. This does the work of the narrator.
- Show one text at a time. The reading time now sets the pace, not a voice, so hold each text as long as `qa-checklist.md` §3 says, and stop other movement while the viewer reads.
- Take the sounds from one material that is in the picture. The command-line film uses only pencil and paper. Each sound has a visible cause.
- Keep a very soft bed of room sound under the film, so a gap sounds like a pause and not like a fault. Only the silence before the peak is complete.
- Leave `voice` out of the mix file. Few short sounds with long gaps measure low, so look at the loudness of the final file.
- The film must also work with the sound off. Ask someone who does not know the script to watch it muted and tell the story back.

## 7. Build

Keep all moments in one `timeline.ts` and all places in one `places.ts`. Each scene reads them, so a new voice take changes numbers in one file.

Camera: give each sheet a place (`x`, `y`, `s`). Blend the scale by ratio, and let the position follow it. A push then goes straight at its target.

```ts
/** Puts the point `unit` of a sheet on the point `screen` of the frame. */
const aim = (s: number, unit: Point, screen: Point) => ({
  x: screen.x - unit.x * s,
  y: screen.y - unit.y * s,
  s,
});
const s = a.s * (b.s / a.s) ** t;
const along = (s - a.s) / (b.s - a.s); // use t when both scales are equal
```

Weight: use few curves, each with one job. Travel starts and ends slowly. Arrivals end slowly. Heavy things pass the mark a little and come back:

```ts
const heavy = (t: number) =>
  t >= 1 ? 1 : 1 - Math.exp(-6.2 * t) * (Math.cos(7.2 * t) + 0.86 * Math.sin(7.2 * t));
```

Mix `heavy` with a soft curve when the size changes a lot. Pure overshoot shrinks a large window too far.

Motion blur: wrap the world in `HtmlInCanvasMotionBlur` from `@remotion/motion-blur` (checked with 4.0.551) with a 180 degree shutter. Compute the samples for each frame from the distance that the fastest point travels: about one sample per 3 px, from 4 to 40, and 1 for a still frame. Add every moving edge to that list, also an opening circle. A missing one shows as rings. Move in fractions of a frame, but choose footage frames with `Math.floor`.

Depth: a shadow has three layers (contact, middle, far) that grow with one `lift` value. All shadows go the same way. Add grain at about 10% over the whole frame. Blur and darken what the viewer must not read.

Footage: export the clip as JPEG frames at the film's frame rate and pick one by number. When the clip is shorter than the film, play it there and back in a calm part, and jump only while the person is out of sight. Keep the best smile for the end. For its light, export a second set at 160 px, blurred.

Cause: the pointer makes each large change happen. When one thing becomes another, keep its content readable on the way. An empty white box that flies across the screen looks like a bug.

## 8. Sound

Sources, a table of sounds and the mixer are in `sound-and-voice.md`.

- Use recorded sounds that allow commercial use. Sine waves and noise sound odd, because they have no tail and never vary.
- Place each sound by its loudest moment, not by the start of its file.
- Leave gaps. The same sounds without silence were called annoying.
- Use several takes of a repeated sound. Put all sounds in one room.
- Lower the effects by about 4 dB under the voice. Keep the peak free of speech.
- Ask before you add music. Sound effects with a voice worked better in both films.

## 9. Look, then ask

After each render, check in this order:

1. A contact sheet of the whole film, for composition and story.
2. Strips of 8 to 12 frames in a row for each transition and each fast move. Most mistakes show only here.
3. The words: transcribe the final file and compare it with the script. Without a voice, check that each text stays long enough to read.
4. Loudness of the final file: about -14 LUFS, true peak below -1 dB.

Fix, render and look again until a pass finds nothing. The first version is never the one to send.

Then report each target that the film still misses, with the target and the measured value. In one test, a film was delivered at -16.9 LUFS and nobody told the user.

Also say what you cannot judge. Still frames do not show rhythm, and meters do not show emotion. In one test, two AI judges preferred the film that the user liked less. Ask the user two or three exact questions with times, such as "3 to 8 s: is it too long?".

## 10. Mistakes that cost a round

| Mistake                                       | Instead                                                  |
| --------------------------------------------- | -------------------------------------------------------- |
| Built the film before anyone saw the story    | Send the beat sheet and three style frames first         |
| Reused store images as scenes                 | Start from a person with a need                          |
| Headline stayed when it was no longer true    | Tie text to the state that it describes                  |
| Punch lines recorded one by one               | One conversational take                                  |
| Voice placed on a finished picture            | Retime the picture to the voice                          |
| Logo parts rose through the mark              | Give parts that meet a cause, such as a hit and a bounce |
| Sounds of the end card covered the last words | Lower them, or move them off the words                   |
