# Compare designs

## Capture a fair comparison

1. Define the task, desired outcome, and visual intent before editing. For a working screen, name the decision the layout should make easier. For a landing page, name the claim visitors should grasp and the evidence they should find.
2. Capture the same route and state before and after. Hold viewport, zoom, theme, content, fonts, and test data constant unless one is deliberately changing. Match scroll position and motion state. If you change copy or use a different state, record the difference. For a new surface, compare with the brief or a working alternative and label it accordingly.
3. Check at desktop and mobile sizes. Include the focused control, open dialog, or other state the change affects. Use a recording to evaluate timing and a still to evaluate composition.

Pair matching PNGs from the browser check, or use captures made with the host browser. Each directory must contain the same PNG names and each pair must have equal pixel dimensions.

```sh
node <skill-dir>/scripts/compare.ts <capture-a> <capture-b> <comparison.html>
```

The report works offline and uses neutral A/B labels. Inspect it at the displayed size for composition and download individual images to inspect their original size. Review images for private data before sharing the report.

## Review the design independently

Give a reviewer the user task, intended visual direction, and matched captures. Keep the revision order private and vary it when asking multiple reviewers. Request evidence by viewport and state. Use a 1–10 scale if the user requested a numeric threshold. Anchor 5 to a visible issue that interferes with the task, 8 to a clear treatment with a specific weakness, and 10 to a treatment that fulfills the brief with no visible issue in the reviewed state.

| Criterion             | What to look for                                           |
| --------------------- | ---------------------------------------------------------- |
| Composition           | Alignment, spacing, and how the layout adapts to width     |
| Hierarchy             | Where the eye lands and whether the main action follows    |
| Typography            | Reading size, weight, line lengths, and awkward wraps      |
| Color and surfaces    | Legibility, focus of accents, and fit to the brief         |
| Details               | Control alignment, states, and consistent treatment        |
| Motion, when observed | Timing, continuity, and whether movement explains a change |

Ask for the preferred version, the weakest criterion, and one concrete change. Review disagreements against the brief and images. Fix the issue that most affects the task, recapture the affected states, and use the same criteria to review again. Record any views or states unavailable to the reviewer.

## Check behavior in the browser

Record pass, fail, or untested for each relevant viewport and state. Check the primary outcome, keyboard path, overflow, readable contrast, and reduced motion as applicable. State what each check exercised and keep the results separate from visual ratings.

When you need to know whether people can complete a task, run a usability test with representative participants. Give them a realistic goal without naming the control to use. Record whether they completed it without help, where they hesitated, and what happened when they took a wrong turn. If comparing versions, vary the order to reduce learning effects. Report participant count and observations. Label feedback from agents or colleagues as design review unless they actually participated in the usability study.
