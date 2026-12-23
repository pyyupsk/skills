---
name: contrast-in-context
description: Measure color contrast where a color is really used, against every surface it sits on and the colors next to it, not only against one background. Also measures text that sits on a photo, a screenshot, a video frame, a gradient or a shader, where the surface is not one color. Use when choosing or changing a design token, a dark theme, a border, a badge, a button, a link color, a focus ring, a selected state or a tint, when text goes over an image or a background graphic, when the user says a color or text "does not stand out", "looks invisible" or "hard to see", or before adding a color to a design system.
license: MIT
compatibility: Requires Node.js 24.3 or later (it runs .ts files directly), or Bun. image.ts also requires ffmpeg on the PATH.
allowed-tools: Bash(node "${CLAUDE_SKILL_DIR}/contrast.ts" *), Bash(node "${CLAUDE_SKILL_DIR}/image.ts" *)
---

# Contrast in context

A WCAG ratio between one foreground and one background is not enough. The same token appears on several surfaces, beside other colors. A color can pass 4.5:1 on `background` and still disappear beside a stronger neighbor, on a tinted surface, or in the dark theme.

The two scripts sit in this skill folder. `${CLAUDE_SKILL_DIR}` is that folder. Claude Code fills it in. In another agent, use the folder that holds this file. Both scripts run on Node.js, which runs TypeScript files directly (the version is in `compatibility` above), or on Bun: replace `node` with `bun`. `image.ts` also needs `ffmpeg` on the `PATH`. `image.ts` imports `contrast.ts`, so keep the two files together.

## Steps

1. List every place the color is used. Search the code for the token (`rg "border-outline|text-warning"`).
2. For each place, write down the surface under it (page, card, tinted banner, selected row) and the colors next to it (body text beside a link, rows beside a selected row).
3. Pick the role of the color in that place:

   | Role             | Use for                                                | Pass when                                                                               | Source                |
   | ---------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------- | --------------------- |
   | `text`           | Body text, placeholders, text shown on hover           | 4.5:1 on the surface                                                                    | WCAG 1.4.3 AA         |
   | `large-text`     | Text 24px and up, or 18.66px bold and up               | 3:1 on the surface                                                                      | 1.4.3 AA              |
   | `text-aaa`       | Body text, enhanced level                              | 7:1 on the surface                                                                      | 1.4.6 AAA             |
   | `large-text-aaa` | Large text, enhanced level                             | 4.5:1 on the surface                                                                    | 1.4.6 AAA             |
   | `icon`           | Icon, chart line, input border, checkbox, toggle state | 3:1 on the surface                                                                      | 1.4.11 AA             |
   | `link`           | Link that only color separates from body text          | 4.5:1 on the surface and 3:1 against the text (`neighbors`)                             | technique G183        |
   | `focus`          | Focus ring                                             | 3:1 on the surface and 3:1 against the unfocused color of the same pixels (`neighbors`) | 1.4.11 AA, 2.4.13 AAA |
   | `boundary`       | Edge of a non-interactive shape, such as a label pill  | 2:1 on the surface                                                                      | house rule            |
   | `standout`       | Must lead the eye                                      | 3:1 on the surface and louder than each neighbor                                        | house rule            |
   | `distinct`       | A state that must differ from its neighbors            | 1.3:1 against each neighbor                                                             | house rule, 1.4.1     |

   If the color does not need to stand out, the surface check is enough. `link`, `focus`, `distinct` and `standout` fail without `neighbors`.

4. Write a spec file with every theme and run the script. A theme lists its tokens. A tint is `{ "mix": "warning", "over": "background", "alpha": 0.1 }`, which matches Tailwind `bg-warning/10`. A token with its own alpha (`oklch(1 0 0 / 10%)`) is laid over the check's surface before it is measured.

   ```json
   {
     "themes": {
       "light": {
         "background": "#ffffff",
         "fg": "#171717",
         "link": "#2563eb",
         "ring": "oklch(0.55 0.2 260)",
         "border": "oklch(0 0 0 / 10%)"
       },
       "dark": {
         "background": "#0a0a0a",
         "fg": "#fafafa",
         "link": "#60a5fa",
         "ring": "#737373",
         "border": "oklch(1 0 0 / 10%)"
       }
     },
     "checks": [
       {
         "name": "Inline link",
         "color": "link",
         "surface": "background",
         "neighbors": ["fg"],
         "role": "link"
       },
       {
         "name": "Focus ring",
         "color": "ring",
         "surface": "background",
         "neighbors": ["background"],
         "role": "focus"
       },
       { "name": "Input border", "color": "border", "surface": "background", "role": "icon" }
     ]
   }
   ```

   ```sh
   node "${CLAUDE_SKILL_DIR}/contrast.ts" path/to/contrast.json
   ```

5. Fix each `FAIL` by changing the token lightness, not by adding a one-off class. Run the script again for every theme.

## Building a dark theme

Choose dark values on their own. An inverted light theme fails in two places: the brightest text glows, and depth disappears because a shadow does not show on a dark page.

1. Set the surfaces first, from the page up. Start near black, not at black, and make each raised surface lighter: page, card, popover. Shadows may stay, but the lighter surface shows the depth.
2. Set three text levels: title, body and muted. Only the title is close to white.
3. Measure every text level on the lightest surface it can sit on, not on the page. A raised surface takes contrast away from light text, so muted text passes on the page and fails in the popover. For example, `#8a8a8a` has 5.4:1 on `#121212` and 4.0:1 on `#2c2c2c`.
4. Give the accent its own dark value, lighter and less saturated than the light one. `#2563eb` works on white and has only 3.6:1 on `#121212`.
5. Group with a surface change or space before you add a border. An input keeps a solid edge of 3:1.

Put each surface and text pair in the spec file, so a new surface cannot skip the check.

## Text over an image

A photo, a screenshot, a video frame, a gradient or a shader has no single surface color. Text can pass on most of it and vanish where a bright patch runs under one word.

1. Render the ground alone, with no text on it. Hide the text layer, or render the background component by itself. Keep any scrim or text shadow: they are part of the ground. To keep a `text-shadow` and drop the glyphs, set the text `color: transparent`. A ground with the text still on it measures the text, not the surface. The ground must be opaque: render it on its real page background.
2. Find each text block. Give a box in pixels or in fractions of the image (`x0,y0,x1,y1`, y down). When all four numbers are 1 or less, the box is read as fractions. Or give a mask: an image the same size, white where text sits.
3. Run the script with each text color. Write a faded color as `color@alpha`, the way CSS `opacity` lays it over the ground. Colors take the same formats as the spec file.

   ```sh
   node "${CLAUDE_SKILL_DIR}/image.ts" ground.png \
     --text ink=#f4f3f1 --text note=#f4f3f1@0.56 \
     --box 0,0.04,1,0.16 --box 120,240,700,900 --role large-text
   ```

   The script measures the ratio at every pixel in the box and reports the 5th-percentile ratio, so 95% of the pixels must pass. Light text meets its brightest patch and dark text its darkest patch. A few grain pixels do not decide the result, but a bright field under part of the text does. Change the share with `--percentile`.

4. If a box fails, fix it in this order:
   1. Move the busy or bright part away from the text, or move the text to a calm part of the image.
   2. Add a scrim: a dark gradient behind the text, or a box at 50% black or more. A 30% box often fails even 3:1 on a sky.
   3. Blur the image behind the text.
   4. Add a text shadow or outline. A thin outline counts as part of the letter. A wide halo counts as the surface. Render it into the ground and measure again.

   Lightening the text cannot help when the text is already near white.

5. For a video, pass `--at <seconds>` to read that frame. Check the frames where the ground is brightest behind the text, not only the first frame. For many frames or renders, loop: render each ground and mask, then run `image.ts` on each pair. Test the worst image a template takes, not only the sample one.

## Rules

- WCAG does not round. 4.499:1 fails 4.5:1. The scripts truncate the printed ratio, so a printed pass is a real pass.
- Measure the color as delivered (CSS), not anti-aliased screen pixels. Thin or light font weights look fainter than their ratio. Go above the minimum for them.
- Dark themes need their own check. Do not flip the light theme. A gray that passes on white often fails on near-black. Translucent borders (`oklch(1 0 0 / 10%)`) almost never reach 3:1. That is fine for decoration, but an input or a button that needs its edge to be found needs a solid 3:1 edge.
- The WCAG 2 ratio overstates contrast between two dark colors. In a dark theme, treat a dark-on-dark pass near the limit as a fail. Pure white on pure black causes halation (a glow around letters) for many readers. Prefer an off-white on an off-black, such as `#e5e5e5` on `#121212`.
- A tint takes contrast from the text on it. Check muted text on every tinted banner and on the selected row, not only on the page.
- Exempt: disabled controls, pure decoration, logos, and text inside a photo with other content. Placeholder text is not exempt.
- A focus ring needs 3:1 against what is beside it (1.4.11 AA). For AAA (2.4.13), its pixels must also change by 3:1 from the unfocused state, and it must be at least as large as a 2px outline around the control. The script checks the color, not the size. Focus Not Obscured (2.4.11) is about sticky headers hiding the focused control, not color.
- In forced colors mode (Windows contrast themes), browsers remove `box-shadow`. A focus ring or an edge made only from a shadow disappears, even when it passes here. Use `outline` or `border`, or add `outline: 2px solid transparent`, which forced colors makes visible.
- A `distinct` or `link` failure means only hue separates two colors. About 1 in 12 men and 1 in 200 women have a color vision deficiency, mostly red-green (deuteranopia, protanopia). They cannot see a hue-only difference. A luminance gap survives every type. Change lightness, or add a second cue: an underline, an icon, a weight, a label (1.4.1 Use of Color).
- Keep the spec file next to the design system, so the next color change runs the same checks.
- Colors: `oklch(l c h [/ a])`, `rgb(r g b [/ a])`, `rgba(r, g, b, a)`, `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`. Alpha composites in sRGB, as browsers do. Out-of-gamut `oklch` is clipped per channel.
- Both scripts exit 1 when a check fails, and exit 2 with the error when the input is wrong.

## Not covered

- APCA (the contrast method once proposed for WCAG 3) is not built in. It is not in the current WCAG 3 draft, WCAG 2 is the legal reference, and its reference code has its own license. Use it by hand as an extra signal for dark themes, never in place of WCAG 2.
- Color vision simulation. The luminance rules above cover what a simulation would find for state colors. For charts with many hues, look at a simulated render (Chrome DevTools > Rendering > Emulate vision deficiencies).
