---
name: brand-identity
description: Design a logo and a small brand system that starts from what the brand means, not from a drawing. Covers the brief, the clichés to forbid, references, a longlist, a mark whose parts all come from one shape, a shelf test beside competitors, size tests, color with a reason, motion and an honest similarity check. Use when the user wants a logo, wordmark, mark, app icon, favicon, mascot, brand colors or a rebrand for a product, library, shop or app, or asks why a logo looks generic, looks like another brand or breaks at a small size. Also use for "ทำโลโก้", "ออกแบบโลโก้", "ทำแบรนด์", "โลโก้ดูธรรมดา", "โลโก้คล้ายคนอื่นไหม" or "favicon". design-director builds the web pages, this skill makes the brand they use.
license: MIT
compatibility: board.ts requires Node.js 24.3 or later (it runs .ts files directly), or Bun, and rsvg-convert (librsvg) on the PATH.
---

# Brand identity

The hard part of a logo is to interpret the brand. Drawing comes after that. A good logo does not have to be unlike every other logo. It has to explain this brand correctly, and its owner must be able to say how in one sentence.

Work through the steps in order. Steps 1 to 3 produce text and cost little. Do not draw before they are done.

## 1. Write the brief

Read the product first: its README, its name, its code or its shop. Ask only what you cannot find. Write these points down:

- What the brand promises, in one sentence, in the words of a customer.
- What the name means, and what its letters look like.
- Who sees the logo, and where they see it first (a phone, a README, a shop sign).
- Three words for the feeling, and one word that it must never feel like.
- What the owner already has: colors, sibling brands, logos that they liked or refused, and why.

If the name or the idea comes from another language or culture, look up the custom in sources from that culture. A detail that is wrong, such as the wrong eye or the wrong order, ruins the story for the people who know it.

## 2. Forbid the clichés

List the shapes and colors that every brand in this field uses, and forbid them. A gym has the dumbbell, the flame and the lightning bolt. A chat tool has the speech bubble, the robot face and the paper plane. If the idea changes a cliché into something new, you can use it. Write the reason next to it.

## 3. Collect references

Find two groups, and look at each one as a picture, not only as a name:

- **Neighbors.** Direct competitors, the platforms that the brand runs on, and the tools that its users already have open. Save their marks as SVG files in one folder for the shelf test. `simple-icons` has many of them: `https://cdn.jsdelivr.net/npm/simple-icons/icons/<slug>.svg`. A mark used for a comparison is not a mark that you may copy.
- **Direction.** Three brands from any field that have the right feeling. For each one, write what you take and what you leave. Then write what all three lack. That gap is where the brand can stand.

If the `design-references` skill is installed, use it for how a mark behaves on a page: in a header, in a hero and as a status.

## 4. Make a longlist

Write 8 to 12 ideas, one line each: the idea, and the sentence that ties it to the promise. Draw rough versions of those that pass these questions:

1. Put a competitor's name in the sentence. If it stays true, drop the idea.
2. Is the idea already in the letters of the name? A mark that lives inside the wordmark needs no explanation of why the two belong together.
3. Could the outline be read as something rude, violent or religious? Look at it upside down and as a solid shape too.

If one idea is clearly the best, keep it and show two cuts of it, for example a heavy cut and a light cut. If two or three ideas are real choices, show them all. Do not fill a slot with a weak idea.

## 5. Draw with one shape

Choose one shape that carries the idea, such as a cut, a dot or an arc. Build every part from it by copying, turning or mirroring it.

- Write the measurements as named numbers in one script, and make every file from that script. The stem width, the dot and the gap are related numbers, for example dot = stem width.
- The letter in the icon is the same letter as in the wordmark, not a similar one.
- Holes are real holes (`fill-rule="evenodd"`), not shapes in the background color, so the mark works on every surface.
- Choose the type by feeling: a serif feels classic, a sans serif feels modern and exact. Draw the letters or change a font that has a license for this use, and save the letters as paths.
- Correct by eye after you measure. A circle must be a little taller than a flat letter to look equal.
- Make a small cut for 32 px and below. Remove the thin parts, keep the parts that people recognize.

Deliver this set: mark, small mark, one-color mark, wordmark, app icon, and the dark version of each. The dark version is its own drawing. A face that is only inverted turns into a skull or a photo negative, so keep the light parts light.

## 6. Choose the color last

Prove the mark in one color first. If it needs color to work, return to step 5.

Use a dark ink, a light paper color and one accent on about 10% of the area. Write the reason for the accent in one sentence. "It looks good" is not a reason. Compare the accent with the neighbors, with the platform color, and with the colors that already mean something where the brand appears. For example, red means an error in a terminal. If you keep such a color, say where the brand can use it and where it cannot.

Measure every pair on every surface with the `contrast-in-context` skill. WCAG exempts logos, but an accent that carries the idea must reach 3:1 against what is next to it.

## 7. Pass the gates

Draw the test board, then look at it:

```sh
node <skill folder>/board.ts --mark mark.svg --small mark-small.svg --dark mark-dark.svg \
  --small-dark mark-small-dark.svg --mono mark-mono.svg \
  --wordmark wordmark.svg --wordmark-dark wordmark-dark.svg \
  --shelf neighbors/ --out board.png
```

`<skill folder>` is the folder that holds this file. The board shows the mark at 200, 48, 32, 24 and 16 px, the real pixels of the small sizes, a site header, a browser tab and an avatar on both surfaces, and the shelf in one color. Run it with no arguments to print every option.

| Gate       | Passes when                                                             |
| ---------- | ----------------------------------------------------------------------- |
| Sentence   | One sentence explains the mark, and it is true only for this brand      |
| No name    | A person can describe the mark after they saw it once, without the name |
| Small      | The main idea is still visible in the 16 px pixels                      |
| One color  | The one-color mark keeps the idea                                       |
| Shelf      | The eye finds the mark in two seconds                                   |
| Looks like | You named the three nearest marks and the difference from each one      |
| Both modes | The dark version keeps the same character                               |

An agent cannot run the "no name" gate for real people. Say so, and give the user a question to ask three of them: "What is this?"

If a gate fails, fix the drawing. Do not explain the failure away.

## 8. Move it

If the mark has a story with a before and an after, motion is part of the brand. Let the same parts move: the piece that carries the idea travels, lands and stays. Nothing new appears and nothing fades in.

- Keep it under two seconds. The last frame is the static logo.
- Use the `motion-curves` skill for the curve and the `motion-graphics` skill for a video. For a page or a README, an SVG with CSS is enough.
- If the user has `prefers-reduced-motion: reduce`, show the static logo.

## 9. Check the similarity honestly

Search for the name and for the mark, in the same field and in software in general. Report what you found and what you did not search. When something is near, put the two side by side and describe the differences in shape, field and color.

Never say that a logo is safe to register. Say that a search on the web is not a trademark search, that no designer can guarantee the result, and which registry to search or that a trademark agent can do it. If the nearest mark is in the same field, prepare a second direction.

## 10. Show it and stop

Show the choice in this order: the sentence, the mark, the wordmark, the board, the motion, then the weak points that you found. Recommend one. Then stop and wait for the user's choice.

Build the rest only after the user chooses: clear space, minimum size, wrong uses, social image, README header, patterns made from the one shape. Hand the finished files to `design-director` for the website.
