# Brief, Beat Sheet, Storyboard, Approval Gates

## Contents

1. Question rounds
2. Brief card
3. Beat sheet
4. Storyboard and motion sheet
5. Client approval pack
6. On-screen person (character sheet)
7. Revisions

## 1. Question rounds (max 3, short)

Skip anything already stated or inferable. Group questions. Offer defaults.

Round 1 (what): subject/topic or product URL, goal (what the viewer does or feels after), audience, video type (offer 3-4 from `video-types.md`).
Round 2 (shape): duration (6/15/30/60s), aspect (16:9, 9:16, 1:1, 4:5), tone (pick 1-2 from tone presets), style (preset or reference), voiceover/captions/music yes-no.
Round 3 (assets): logo (SVG preferred), brand colors/fonts, screenshots/recordings, copy that must be verbatim, data files, audio, reference video.

Then show the brief card.

## 2. Brief card (user replies "go" or edits any line)

```text
Title:
Goal:
Audience:
Type:         (video-types family / name)
Length/FPS:   30s @ 30fps
Aspect(s):    16:9 (+ 9:16?)
Tone:
Style/system: (preset or reference; system name)
Palette/type:
Verbatim copy:
Assets:       (provided / missing -> placeholders)
Audio:        (supplied / none / cue sheet only)
Tool:         Remotion (default)
Deliverables: mp4, still(s), alpha?, project files
Assumptions:  (list what you inferred)
```

## 3. Beat sheet (approval gate)

Table. One row per beat. Timecodes in seconds and frames. Moves named from `move-library.md`.

```md
| #   | Time (s) | Frames | On screen            | Move (named)                  | Camera            | Text (verbatim) | Audio       |
| --- | -------- | ------ | -------------------- | ----------------------------- | ----------------- | --------------- | ----------- |
| 1   | 0.0-1.5  | 0-45   | one word "STOP" huge | one word per beat, scale slam | push-in 1.0->1.04 | STOP            | impact on 0 |
```

Rules:

- Cover every second. No gaps.
- Opening beat states hook. Closing beat is lockup/CTA or loop point.
- Mark each cut/transition type and duration between rows.
- Mark beats where the audio hits (beat grid).
- Flag any asset still missing.
- State totals: duration, number of scenes, transition list.
  Template: `assets/beat-sheet.template.md`.

## 4. Storyboard and motion sheet

Required when: more than ~3 beats, or someone other than the user approves, or brand-sensitive.

- **Key-frame stills**: render stills (Remotion `still`) at each beat's hero frame into one contact sheet. If you cannot render, describe frames in text and say stills are pending.
- **Motion sheet**: palette swatches with hex, type specimens (3 roles), move list with names, easing/spring values, transition list, camera moves, motif.
- Optional image-model storyboard (12 panels in one image) when feeding a video model.
  Costs no render time. This is the artifact clients approve.

## 5. Client approval pack

Send before any final render: motion sheet, beat sheet, key-frame stills, list of assumptions, list of assets needed. An approved sheet turns revisions into small edits ("scene 4 hold +0.5s") instead of re-renders and protects against taste disputes later.

## 6. On-screen person (only if user wants themselves on screen)

Needs user-provided photos/footage. A video model or compositing step for the person. Steps: character sheet (reference images) -> approve -> pass as reference to every generation. Script verbatim. Key words animated as Remotion text over footage. Camera changes between shots (slow push-ins, slight orbits). Decide: stitched shots (control per beat) vs one continuous generation (continuity, simpler edit). Remotion handles overlays, captions, lower thirds on top. Do not generate likenesses of real people who did not provide consent.

## 7. Revisions

- Notes by scene number. Change only that scene.
- Edit the rule in `motion.md`/`tokens.ts` when feedback is global ("too bouncy"), not each scene.
- After edits rerun lint + stills for changed scenes before full re-render.
- Keep a short changelog at the bottom of `motion.md`.
