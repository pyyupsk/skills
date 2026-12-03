# Responsive layout and contrast

Use this when a page or component needs to work across widths, themes, content lengths, or different placements in the same viewport.

## Choose what fits and what can yield

List the information needed to act before arranging the layout. For an inbox row, the title and status usually carry the decision. Age and repository identify its context. Give essential text room to wrap. Reserve fixed space for comparable values when it helps, and truncate secondary identifiers only if the full value can be reached. Test long titles, long tokens, and empty and selected states. Swap out repeated demo strings for realistic lengths before fixing breakpoints.

Use viewport queries for the page shell and container queries for a component whose available space can change independently of the viewport. Use intrinsic Grid or Flexbox sizing first when the same layout can reflow on its own. Give flexible tracks a shrinkable minimum, such as `minmax(0, 1fr)` or `min-width: 0`, and handle long unbroken values deliberately. Set a readable narrow layout in base CSS, then enhance where the feature is supported. Check browser targets before using newer APIs. [Chrome responsive design](https://developer.chrome.com/docs/modern-web-guidance/guides/css/responsive-design) · [Chrome CSS layout](https://developer.chrome.com/docs/modern-web-guidance/guides/css/css-layout) · [Baseline](https://web.dev/baseline)

## Use the project's visual system

Name tokens for the job the color does in the interface. Reuse the project’s vocabulary when it already expresses the role. When defining new tokens, use a plain pair such as `background` / `foreground` for the page, `card` / `card-foreground` for a card, and `primary` / `primary-foreground` for the main action. Use `secondary`, `tertiary`, or `accent` with the matching `-foreground` token only when the interface distinguishes those roles. Use `border` for dividers and a state name such as `warning` / `warning-foreground` for status. A pair can share values with another role today and still have its own name when the uses differ. Group declarations in reading order: page colors and secondary text, component surfaces and actions, borders, then status colors. Keep each surface next to its foreground, and use the same relative order in theme overrides. Check each foreground on the surface it actually appears on. [shadcn theming](https://ui.shadcn.com/docs/theming)

Keep one semantic layer for a small fixture. Add a shared primitive palette when several roles or themes need the same scales. If a role becomes ambiguous as the system grows, qualify it, for example `action-primary` or `surface-secondary`. Map from palette values to semantic roles, and add component aliases only for a real local override. Keep aliases one-way so theme changes do not create cycles. [DevDocs10 theming](https://devdocs10.com/articles/css/css-tokens-theming) · [ColorArchive naming](https://colorarchive.org/guides/design-token-color-naming/) · [CSS Architecture token layers](https://www.css-architecture.com/design-system-token-fundamentals-naming-conventions/)

Follow the project type scale and use the actual loaded font and fallback. Confirm emphasis with weight, spacing, and placement. Reserve tabular digits for columns of comparable values, and check line-height where titles wrap. [Chrome text layout and legibility](https://developer.chrome.com/docs/modern-web-guidance/guides/visual-design/improve-text-layout-and-legibility)

In Tailwind v4, reuse theme utilities, static class strings, and shared variants. Add a semantic token in the project theme when the design system has a genuine new role. Put a reusable visual variant in the shared component and choose it at the call site. Confirm that the build emits the intended classes and that computed styles match the two themes.

## Verify what users see

1. Capture the same view with realistic content at 320, 390, and 1440 CSS pixels in light and dark. At desktop, also squeeze any narrow sidebar or split pane targeted by the change.
2. Inspect the actual title, status, and action for clipping or unreadable wraps. Whole-page overflow checks can pass while a child silently clips text. Verify the real CTA, and base the acceptance claim on what was checked.
3. Measure foreground contrast on each effective surface. Resolve any alpha against the pixels below before comparing. On gradients, images, or animated surfaces, measure the weakest relevant region or frame. Normal text needs 4.5:1 and large text 3:1 for WCAG AA. Required non-text UI indicators need 3:1 against adjacent colors where WCAG 1.4.11 applies. Preserve status text or another cue where color alone would conceal meaning. [WCAG text contrast](https://www.w3.org/TR/WCAG22/#contrast-minimum) · [WCAG non-text contrast](https://www.w3.org/TR/WCAG22/#non-text-contrast)
4. Report the worst measured pair and state, what was visually inspected, and which browsers ran. Browser support data guides the choice of implementation. It does not replace running the browsers required by the project.

## Try on a local inbox

The fixture deliberately carries a long title, a long repository identifier, a status, and a real **Open issue** action. Its row can expand in a wide container and wrap in a narrow one. The base layout also works in an engine without container queries.

```sh
node <skill-dir>/scripts/check.ts <skill-dir>/assets/inbox.html .design-check/inbox "Open issue" "[data-detail]" --layout
```

`--layout` takes six stills and runs the action checks in both color schemes. The checker verifies page overflow, uncaught page errors, and whether the action reveals the expected result. Inspect the images and measure contrast separately. If a website forces a theme of its own, use its real theme controls for comparison, since a system color preference alone may not change it.
