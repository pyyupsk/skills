---
name: game-montage
description: Make a beat-synced montage from game clips (Valorant and other shooters) for Instagram, TikTok or YouTube. Find the kills, put each kill on a real hit of the song, hide the cuts, add kill and drop effects, slow motion and subtitles, blur the edges, grade to a one-color look, smooth jagged characters with AI, and mix the song with the game sound. Also covers velocity edits (slow on the hit, fast to the next one), character edits (anime or game art that moves like Live2D), song edits, lyrics on walls, glowing knives, the cover and the upload to YouTube or TikTok. Use when the user asks for a montage, frag movie, kill edit, velocity edit, anime or character edit, edit audio or game highlight, wants a cover or thumbnail for one, wants clips cut to the beat of a song, or says "ตัดต่อคลิปเกม", "ทำ montage", "ตัดคลิป valorant", "รวม kill", "ทำปก montage", "ทำ edit audio", "ทำ edit อนิเมะ", "edit ตัวละคร" or "ตัดให้ตรงจังหวะเพลง". Not for promo or explainer videos.
license: MIT
compatibility: Needs uv and ffmpeg. AI smoothing and smooth slow motion also need Real-ESRGAN and RIFE (ncnn-vulkan builds) and a GPU with Vulkan. Without them the montage still renders.
---

# Game montage

You find the kills and choose the look with the user. `montage.py` reads your choices from one JSON file, puts each kill on a hit of the song, and renders the video.

```sh
uv run --script <skill-folder>/montage.py <command>
```

| Command                                            | What it gives                                                                      |
| -------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `sheet <video> <from> <to> <out.png> [per second]` | Frames of a clip with their source times. Also use it on the finished video        |
| `hits <song> [start] [length]`                     | Tempo, first beat, level per second and strong hits                                |
| `plan <montage.json>`                              | The time of each kill and the speed of each part. Takes seconds, so run it often   |
| `still <montage.json>`                             | Before and after of each clip at its first kill                                    |
| `render <montage.json>`                            | The video. Finished parts stay in `<out>.work`, so a second run only makes changes |
| `check <montage.json>`                             | A sheet of every kill, a sheet of the whole video, frame count and loudness        |

## Before you start

- Ask for the clips, the song, the length, the format (wide or vertical) and where the video goes. Ask for a video they like, and copy its effects frame by frame instead of from memory.
- Ask for the style. In a calm edit, kills play at real speed, and `montage.py` does all of it. In a velocity edit, the picture hangs on each hit and rushes to the next one. For that, use steps 1 and 2 here, and then read [references/velocity.md](references/velocity.md) instead of steps 3 to 5.
- If the user wants an edit of a character from drawings or trailers, with no kills, read [references/character.md](references/character.md) instead of the numbered steps.
- Source clips are read-only. Put the JSON file and the output in a separate folder.
- If the user does not have the rights to the song, tell them that the platform can mute or block the video.

## 1. Find the kills

1. Look at the clip with `sheet` at 2 frames per second. In a kill feed, count only the entries of the user, not those of their team.
2. Zoom in at the source rate, usually 30 or 60 frames per second, and take the first frame where the shot fires. The feed entry comes later than the shot.
3. Choose the shots with the user, and leave out each shot that they reject.
4. Write down when each kill of the user ends: the view turns away, another enemy shows, or the user dies. A part must leave before that. A picture that starts to turn toward a new enemy tells the viewer that the player died there.

For many clips, write a small script that matches a crop of the user's name in the feed. The crop depends on the game, the name and the resolution, so this skill has none.

## 2. Find the hits of the song

Run `hits` on the part of the song that you want to use. Put the time of the drop in the video in `at` for the strongest kill. Compare the beat grid with the strong hits, because a tempo tool can report half or double the real tempo.

If the user wants an edited song (a new beat, a vocal chop, extra bass, a new key, a real ending), or if a part of the song hurts the ear, read [references/song.md](references/song.md), make a WAV first, and use that as the song.

## 3. Write the plan

```json
{
  "out": "montage.mp4",
  "length": 30,
  "song": { "file": "song.wav", "start": 41.2, "bpm": 168, "beat": 0.35 },
  "hues": [
    [0, 9],
    [58, 10]
  ],
  "clips": [
    { "file": "clips/a.mp4", "from": 2.6, "to": 6.2, "shots": [4.5] },
    {
      "file": "clips/b.mp4",
      "from": 3.0,
      "to": 7.5,
      "shots": [{ "t": 5.14, "at": 14.85, "effect": "drop" }],
      "cuts": [[4.72, 4.86]],
      "slow": [{ "from": 5.5, "to": 5.7, "speed": 0.25 }]
    }
  ]
}
```

Paths are relative to the JSON file. Times inside a clip are source seconds. `at` and the caption times are seconds in the finished video.

| Key                       | Meaning                                                                                             |
| ------------------------- | --------------------------------------------------------------------------------------------------- |
| `size`                    | `[1920, 1080]` by default. Use `[1080, 1920]` for vertical, which crops the sides of the clip       |
| `song.start`, `song.beat` | Where the video starts in the song, and the time of one beat in the video                           |
| `shots`                   | The kills of the clip. `at` pins one to a time. `effect` is `kill` (default), `drop` or `none`      |
| `cuts`                    | Source parts to leave out                                                                           |
| `slow`                    | Source parts to slow down. `smooth: true` forces AI frames where the tool finds a hard change       |
| `hues`                    | Colors that stay vivid, for all clips or for one. Leave it out for a normal grade                   |
| `grade`                   | `false` keeps the original colors                                                                   |
| `edgeBlur`                | 0 is off, 1 is the strongest, 0.65 by default                                                       |
| `captions`, `font`        | `[{ "from": 4.1, "to": 4.9, "text": "HOY!", "glow": "#1e96ff" }]`, and a font file with the letters |
| `audioTrack`              | 0 by default. Some recorders keep the game sound in another track, so check with `ffprobe`          |
| `audioDelay`              | Seconds that the sound comes after the picture in the recording, often 0.1 to 0.15                  |
| `gameVolume`              | 1 by default. The gunshots sit clearly under the song                                               |
| `realesrgan`, `rife`      | Paths to the two AI programs, see below                                                             |

Give each clip about 2 seconds before the first kill and 1.5 to 3 seconds after the last one. The tool trims what it does not need. If `plan` reports `no fit`, the message names the kill that cannot reach a hit.

## 4. Cut

- A kill always plays at real speed from 0.2 s before to 0.45 s after. The rest changes speed between 0.75 and 1.2 times. If the user sees a part speed up, give that clip more room: remove a clip, or move an `at`.
- Hide a cut where the picture before and after matches, for example two frames of the same wall while the player turns.
- Start a clip where the player looks another way, so that the move to the target is visible.
- To remove a bad moment, such as a face against a wall, cut it out and compare the two frames around the cut.

## 5. Slow motion

Offer it for a move that looks good after a kill, such as a dash or a knife spin. Show a short preview before you use it, because some users want none.

- 0.2 to 0.3 times suits a dash. The kill stays on its hit.
- If the camera turns fast, start the slow part after the turn. AI frames smear the background in a turn.
- The tool shows the nearest real frame where a gun, a knife or hands swap, because AI frames melt there. A fast dash can look like a swap and become choppy. Then set `smooth`.
- Each sound plays at real speed from its own moment in the picture, so nothing sounds stretched.

## 6. Look

Run `still` first, and get the user's choice before you render. Before you choose hues, read [references/look.md](references/look.md). It also covers colors and edges that look wrong.

If the user wants all colors, or asks for other looks, use the full-color grade on that page.

For lyrics on a wall, fire around a knife or a stronger drop, read [references/effects.md](references/effects.md). `montage.py` does not make these, so they need a renderer of your own as in a velocity edit.

The drop effect belongs only on the moment where the song really arrives. Leave out a white flash unless the user asks for one.

## 7. Draft first

Send a fast draft while the cut can still change. Set `size` to `[960, 540]`, or `[540, 960]` for vertical, and leave `realesrgan` and `rife` out. Tell the user that edges and slow motion look rough in a draft. When the user approves the cut, set the full size, add the AI programs, and render once more.

## 8. AI programs (optional)

| Program     | What it does                    | Where                                                                                            |
| ----------- | ------------------------------- | ------------------------------------------------------------------------------------------------ |
| Real-ESRGAN | Smooths jagged character edges  | [v0.2.5.0](https://github.com/xinntao/Real-ESRGAN/releases/tag/v0.2.5.0), the `ncnn-vulkan` file |
| RIFE        | Makes the frames of slow motion | [20221029](https://github.com/nihui/rife-ncnn-vulkan/releases/tag/20221029)                      |

Ask before you download them. Before you unpack an archive, run `sha256sum` on it (`shasum -a 256` on macOS) and compare the result with this list. If it differs, delete the archive and tell the user.

```text
e5aa6eb131234b87c0c51f82b89390f5e3e642b7b70f2b9bbe95b6a285a40c96  realesrgan-ncnn-vulkan-20220424-ubuntu.zip
abc02804e17982a3be33675e4d471e91ea374e65b70167abc09e31acb412802d  realesrgan-ncnn-vulkan-20220424-windows.zip
e0ad05580abfeb25f8d8fb55aaf7bedf552c375b5b4d9bd3c8d59764d2cc333a  realesrgan-ncnn-vulkan-20220424-macos.zip
1e2c7ee7fa7daa326542d50622f0afedc80cf6f1858bda411d16385ffa5cdf68  rife-ncnn-vulkan-20221029-ubuntu.zip
d8e4d772d26cd8006ef0ad0bc82eb191b53c68677d1ae2f42506d74cbbbea606  rife-ncnn-vulkan-20221029-windows.zip
4a63a1f3c9c715773c57d2ee51df1b315ed20cd6c63103e45c483ecc4400b595  rife-ncnn-vulkan-20221029-macos.zip
```

Put each archive in its own folder, and set `realesrgan` and `rife` to the program files inside, next to their model folders.

Real-ESRGAN takes about 1.5 s per source frame on a GTX 1650, so a 60-second video from 30 fps clips needs about 50 minutes. Run one heavy render at a time, and look at the free disk space first. Tell the user that the computer can be slow meanwhile.

## 9. Check and deliver

1. Run `check`, and open both sheets. Each kill must show the shot in the second frame of its four.
2. Run `sheet` on the finished video around each drop, each slow part and each place that the user asked to change.
3. Count the kills in the finished video. A kill can be on its hit and still not be visible, because another part covers it or the picture has already moved on.
4. When the user names a problem at one time, look for the same problem in every other part, and fix it there too. Say where you did.
5. Give the user the file, the time of each change, and the size and length. Save a new version under a new name until the user approves it.

You cannot hear the result. Say so, and ask the user to listen to the drop and to the captions.

Keep the `.work` folder until the user approves the video, because it makes the next change fast. Then ask before you delete it.

If the user wants a cover, or an upload to YouTube or TikTok, read [references/youtube.md](references/youtube.md).
