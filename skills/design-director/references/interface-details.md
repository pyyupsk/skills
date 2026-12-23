# Interface details

Use this when a screen is correct and still looks or feels off. Each row is a check with a number or a visible result. The project's own design system wins where it says something else.

## Spacing and lines

| Check                 | Do this                                                                                                                                                    |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Equal gaps everywhere | Make the gap between groups at least twice the gap inside a group, such as 8px inside and 24px between. With equal gaps, nothing reads as a group          |
| Too many borders      | Separate groups with space first, then with a surface change. Keep one divider for each level. A card border and a line under its last row are drawn twice |
| List dividers         | Draw them between rows only, and start them at the text, not under the icon                                                                                |
| Data tables           | Keep horizontal lines and drop vertical ones when the columns are aligned                                                                                  |
| Inputs                | Keep a visible edge of 3:1. An input without one looks like plain text                                                                                     |
| Section titles        | Line them up with the content below them, not with the hover background, which often starts further left                                                   |

## Optical corrections

The browser centers boxes. The eye centers shapes.

- Nested corners: inner radius = outer radius minus the padding between them. A 32px card with 16px padding takes 16px inside. Hold the result at 0 or more.
- Play triangle: its center of mass is one third from the flat side, so a centered box looks too far left. Crop the SVG `viewBox` to the triangle, then move it by a sixth of its width: `translate: calc(100% / 6)`.
- Button text: the line box adds space above the capitals. If 8px top padding looks like more than it is, set the side padding from it: `padding-inline: calc(8px + (1lh - 1cap) / 2)`. Keep a plain `padding` before it for browsers without these units.
- Icon beside text: give the icon a box as tall as one line of the text (`1lh`), center it on the row and add `flex-shrink: 0`. For a label of two lines, align the row to the top.
- Changing numbers: use tabular digits, so timers and prices do not shake.

Look at the result at 2x zoom. Do not stack corrections. If a component already trims its text box, the padding rule corrects it twice.

## Touch targets

WCAG 2.2 AA asks for 24 by 24 CSS pixels, or enough space around a smaller target. That is the floor. Use 44 on iOS and 48 on Android for controls a thumb has to hit. Grow the target, not the icon.

## Dialogs and overlays

- Ask for confirmation only when the result is serious and hard to undo. If people see the question every day, they stop reading it. Offer undo where you can.
- Name the thing and the result: "Delete invoice 204?" and "It is removed for everyone in the team". Label the buttons with the action, such as "Delete invoice" and "Keep invoice", not Yes and No. Do not preselect the destructive one.
- The page behind a modal must not scroll. `showModal()` does not stop it. Chrome's guide uses `overscroll-behavior: contain` on `dialog:modal` and on `::backdrop`, with `overflow: hidden` on the backdrop, and advises against `overflow: hidden` on the page. Older browsers are only partly covered, so test in the browsers the project supports.
- Keep Close in view while the content scrolls. After closing, the page is where it was.

## Long lists

| The user wants to                      | Use                          | Because                                                                                |
| -------------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------- |
| Find, compare or return to one item    | Pagination, with filters     | The position can be remembered and linked. Orders and admin tables usually belong here |
| Browse a catalog and reach the footer  | A "Load more" button         | The end stays reachable, and the page loads less at first                              |
| Pass time in a feed with no other goal | Infinite scroll, `feed` role | No interruption. Restore the position after Back, and put footer links somewhere else  |

## Waiting

- React to the press at once, even when the data takes longer.
- Use a skeleton when the shape of the content is known, a progress bar when the length is known, and a spinner only for a short wait with an unknown shape.
- Show the result before the server answers only when the action rarely fails and can be reversed. Put it back and say so when it fails. Never do this for a payment or a deletion.
- Show a cost beside the option before the user commits to it, not on the next step.

## Sources

[NN/g confirmation dialogs](https://www.nngroup.com/articles/confirmation-dialog/) · [NN/g infinite scrolling](https://www.nngroup.com/articles/infinite-scrolling-tips/) · [WCAG 2.2 target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) · [Chrome, page scroll under a modal](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-behaviors/prevent-page-scroll-under-modal-dialog) · Optical formulas: [Ariakit, play icon](https://www.instagram.com/p/DhOccjqCYGy/), [ctrlv.code, button padding](https://www.instagram.com/p/DhHrH9KvyrW/), [build_andlift, icon and text](https://www.instagram.com/p/Dg-6cHVSek-/)
