---
name: design-director
description: Design, redesign, or refine web interfaces with product-specific art direction and browser evidence. Use for landing pages, app screens, or visual UI changes that need a coherent design system, a working primary action, and desktop and mobile before-and-after review.
license: MIT
compatibility: The bundled scripts need Node.js 24.3 or later (it runs .ts files directly). check.ts and record.ts also need Playwright with Chromium.
---

# Design Director

Take a web interface from the user's brief to a working, verified design. Use the existing product, its real content, and its visual system as design inputs. A strong page directs attention toward a task and gives that task a recognizable visual identity.

## Use companion skills when available

For substantial design work, check the agent's available skills after reading the brief. Load the relevant companion instructions through the host's skill loader or read the installed `SKILL.md`. Give each companion a specific job and use its findings in the design decision or verification. Use the bundled workflows when a companion is unavailable. Keep multiple design reviews focused on distinct questions.

Match the skill's source and frontmatter `name` before loading it. Use the host's install source or the local checkout's upstream to identify the copy. If the host shows only a display name and the origin is unclear, use the bundled workflow or give the user the upstream install command below.

| Task                                           | Skill and upstream                                                                                                                                   | Install in the agent running Design Director                                           |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Critique or refine an existing UI              | [`impeccable` from `pbakaus/impeccable`](https://github.com/pbakaus/impeccable/blob/main/plugin/skills/impeccable/SKILL.md)                          | `npx impeccable install` ([upstream instructions](https://impeccable.style/docs))      |
| Art-direct a new brand-led landing page        | [`design-taste-frontend` from `Leonxlnx/taste-skill`](https://github.com/Leonxlnx/taste-skill/blob/main/skills/taste-skill/SKILL.md)                 | `npx skills add https://github.com/Leonxlnx/taste-skill --skill design-taste-frontend` |
| Measure contrast on actual surfaces            | [`contrast-in-context`](https://github.com/pyyupsk/skills/tree/main/skills/contrast-in-context)                                                      | `npx skills add pyyupsk/skills --skill contrast-in-context`                            |
| Choose motion timing or easing                 | [`motion-curves`](https://github.com/pyyupsk/skills/tree/main/skills/motion-curves)                                                                  | `npx skills add pyyupsk/skills --skill motion-curves`                                  |
| Storyboard and render an authored video        | [`motion-graphics`](https://github.com/pyyupsk/skills/tree/main/skills/motion-graphics)                                                              | `npx skills add pyyupsk/skills --skill motion-graphics`                                |
| Record a live page with controlled scroll      | [`site-recorder`](https://github.com/pyyupsk/skills/tree/main/skills/site-recorder)                                                                  | `npx skills add pyyupsk/skills --skill site-recorder`                                  |
| Study whether people can complete a task       | [`usability-test`](https://github.com/pyyupsk/skills/tree/main/skills/usability-test)                                                                | `npx skills add pyyupsk/skills --skill usability-test`                                 |
| Measure edges, gaps, centers and nested radii  | [`alignment` from `raphaelsalaja/skills`](https://github.com/raphaelsalaja/skills/blob/main/skills/alignment/SKILL.md)                               | `npx skills add raphaelsalaja/skills --skill alignment`                                |
| Show a whole flow as a map of real screenshots | [`ui-journey-review` from `OffloopHQ/ui-journey-review`](https://github.com/OffloopHQ/ui-journey-review/blob/main/skills/ui-journey-review/SKILL.md) | `npx skills add OffloopHQ/ui-journey-review --skill ui-journey-review`                 |
| Extend a Tailwind v4 design system             | [`tailwind-rules`](https://github.com/pyyupsk/skills/tree/main/skills/tailwind-rules)                                                                | `npx skills add pyyupsk/skills --skill tailwind-rules`                                 |

Taste Skill's folder is named `taste-skill`, while its current declared name is `design-taste-frontend`. Its browser checker needs Node 22+ and Chrome, Edge, or Chromium. It also declares a `Stop` hook that can run its build gate for up to 10 minutes when a turn ends. Tell the user before they install it. Impeccable's installer also offers a design hook on supported hosts. `alignment` runs only when the user calls it by name. Follow the upstream instructions for the mode you use. These commands are setup options for the user. Load already-installed companions during design work.

## 1. Read the surface

- Identify the user, what they came to do, and which action should be easiest to find. Choose the visual language and examples from the current project’s audience, domain, and content. Use bundled fixtures as practice cases.
- Read the workspace instructions, product and design notes, and the components and tokens the surface already uses. Trace the main action to its real destination or state change.
- Inspect the current interface at desktop and mobile sizes before editing. Save a baseline with the same data, theme, viewport and state you will use after editing. For a new surface, record the starting point and review the first build against the brief.
- Read supplied references for a specific decision, such as hierarchy, type, material, or interaction. Record what you observed separately from what you infer. Keep user-approved decisions as constraints until the user changes them.

## 2. Choose a direction

Use [the evidence-to-brief workflow](references/brief.md) when refining an existing surface, exploring an open direction, or adapting an external design reference. Start with the user’s sources and consult the [reference library](references/reference-library.md) for closely related patterns.

Describe what the user should notice first, what proves the product claim, and what they can do next. If the brief leaves room for exploration, compare two viable treatments of the same content and pick the one with the clearest task and strongest fit.

- **Landing pages:** show the product, work, or service with evidence specific to it. Keep the primary action close to the claim it fulfills. Before styling the opening, use the brief’s evidence check to decide what deserves the most space.
- **Working interfaces:** put the decision next to the information it depends on. Use layout, type, and consistent states to support repeated scanning and action.
- Give any border, accent, shadow, or motion a purpose. Review at normal reading size and zoomed out. If every card competes for attention, change the hierarchy before adding decoration.
- Set hierarchy through size, weight, alignment, and spacing. Reserve monospace for values or identifiers that benefit from it. Fit actual long content on a narrow screen and check that secondary text remains legible.

## 3. Build through the real entry point

For responsive layout and typography work, follow [the layout and contrast workflow](references/responsive-layout.md). For spacing, borders, optical centering, lists, waiting states and the wording of a confirmation, use [the interface details](references/interface-details.md). For menus, dialogs, and split controls, follow [the keyboard-first interaction workflow](references/web-interactions.md). For interface animation or product demos, follow [the web motion workflow](references/web-motion.md). For storyboards, browser recordings, and video handoff, follow [the motion preview workflow](references/motion-preview.md).

Use the project's existing tokens and accessible primitives. Connect the primary action to its normal destination. Check normal, loading, empty, error, disabled, hover, and focus states where they exist. Use responsive layout changes when the task needs them. Preserve successful existing interactions and honor reduced-motion preferences for newly introduced motion.

## 4. Verify and iterate

Follow the [design review workflow](references/design-review.md) to compare matched captures, request independent visual feedback, and report browser results.

Use the host browser tools when available. For a repeatable still and primary-action check, run the bundled script with Node 24.3+, Playwright, and Chromium. Playwright may resolve from the current workspace or the script's installation. The script opens a fresh browser context for each viewport. Use the host browser for pages that require an existing signed-in session.

```sh
node <skill-dir>/scripts/check.ts <url-or-html-file> <output-directory> <action-label> <result-selector>
```

The script captures 1440×900 and 390×844 viewport PNGs, checks for horizontal overflow and uncaught page exceptions, activates the named link or button, and requires the result selector to become visible after activation. Choose a selector for a result that is hidden or absent at first. Run it before and after the change using separate output directories. If the current action is broken, keep the baseline images and record the failed check.

Inspect the PNGs for hierarchy, edges, line breaks and control placement. Exercise keyboard focus and any states specific to the change in the browser. Point out the concrete improvement, the most important issue still present, and which checks were not run. Iterate on real findings and offer the result for user review. A script pass verifies its checks, while visual judgment comes from looking at the rendered page.

### Try the workflow

`assets/landing.html` is a local fixture with one weak hierarchy and a working **Start a draft** action. Capture the baseline with `[data-draft]` as the result selector, copy the fixture into a temporary workspace, and improve its hierarchy without changing the action. Run the same check on the revised page and compare both viewports. Use the fixture only when trying the skill outside a real project.
