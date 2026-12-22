---
name: tailwind-rules
description: Rules for writing and reviewing Tailwind CSS v4 classes the design-system way, in React, Vue, Svelte, Astro or plain HTML. Keep shared UI components free of restyles. Use theme tokens, not raw palette colors or arbitrary values. Add tokens in `@theme`. Write no inline styles, no unknown classes and only whole static class names. Also covers GSAP tweens that fight a CSS transition and Astro whitespace that glues words together. Use it when you write or change `className`, `class`, `:class`, `cn()`, `cva()` or `@theme`. Use it when you review a UI diff or set up Tailwind lint (shadcn lint, Biome, eslint-plugin-better-tailwindcss). Only for projects that use Tailwind. Trigger words are "Tailwind", "Tailwind token", "Tailwind variant", "arbitrary value", "raw color", "class name not working" and "missing space in Astro".
license: MIT
---

# Tailwind rules

A design system holds its looks in two places: tokens in `@theme`, and variants inside shared components. A page picks from those. It does not invent a color, a size or a look on the spot. These rules keep every class on that path. They come from the six rules of `@shadcn/lint` and apply in any framework, also where no linter runs.

## The six rules

1. No restyle. Outside the shared UI folder (`components/ui/` in shadcn projects), give a shared component only layout classes: margin, width, position, grid or flex placement, transform. Padding, color, radius, typography and size come from its own props (`variant`, `size`, `tone`). If the design needs a new look, add a variant inside the component. A one-off look gets its own component, not a pile of classes on a shared one.

   ```tsx
   <Button size="lg" className="mt-4 w-full" />        // ok: layout only
   <Button className="h-12 rounded-full bg-black px-6" /> // no: add a variant
   ```

2. No raw colors. Use only theme tokens (`bg-surface`, `text-muted-foreground`). An opacity modifier on a token is fine (`bg-foreground/85`). No default palette (`bg-pink-500`), no token that `@theme` does not declare, no hex in `fill` or `stroke`. In SVG, use `currentColor` (`fill-current`) or `var(--color-*)`.

3. No arbitrary values. No `p-[13px]`, `text-[1.75rem]`, `bg-[#333]`. Use the scale or add a token. In v4 every spacing utility takes any multiple of 0.25 out of the box: `p-13`, `w-29.5`, `mt-3.25` are `calc(var(--spacing) * n)`. Other scales are open too: `grid-cols-15`, `scale-97`, `z-60`. Arbitrary variants are fine (`[&_svg]:size-4`, `data-current:opacity-100`). So is the variable shorthand `bg-(--x)`, which is `bg-[var(--x)]`.

4. No inline styles. No `style` attribute and no `<style>` block. The one exception is a CSS custom property that carries a runtime value, read by a class:

   ```tsx
   <div style={{ '--panel-width': `${width}px` }} className="w-(--panel-width)" />
   ```

5. No unknown classes. Every class must produce CSS. A typo (`rounded-huge`) or a token that does not exist fails without a warning in the browser. After a build, search the output CSS for each new class.

6. Static classes. Tailwind reads source files as plain text. It finds only class names written out in full. Pick between complete strings, never build one.

   ```tsx
   const tone = { ok: "bg-success text-success-foreground", bad: "bg-danger text-danger-foreground" }
   <span className={tone[status]} />          // ok: whole names in a map
   <span className={`bg-${status}`} />        // no: Tailwind never sees bg-ok
   ```

   A class that only exists at runtime (from a CMS, from a database) goes in `@source inline("...")`. A package that ships Tailwind classes in `node_modules` goes in `@source "../node_modules/pkg"`.

## Add a token instead of an arbitrary value

Each `@theme` variable creates utilities from its namespace. Put the token in the main CSS file, after `@import "tailwindcss"`.

```css
@import 'tailwindcss';

@theme {
  --color-surface: oklch(0.98 0 0);
  --color-brand: oklch(0.62 0.19 255);
  --text-display: 3.5rem;
  --text-display--line-height: 1.05;
  --radius-panel: 1.25rem;
  --shadow-raised: 0 1px 2px oklch(0 0 0 / 8%), 0 8px 24px oklch(0 0 0 / 10%);
  --ease-snappy: cubic-bezier(0.2, 0, 0, 1);
}
```

This gives `bg-surface`, `text-brand`, `text-display`, `rounded-panel`, `shadow-raised` and `ease-snappy`. Other namespaces: `--font-*`, `--font-weight-*`, `--tracking-*`, `--leading-*`, `--breakpoint-*`, `--container-*`, `--blur-*`, `--aspect-*`, `--animate-*`.

- Use `@theme` for a value that needs a utility. Use `:root` for a plain variable with no utility.
- A token that points at another variable goes in `@theme inline` (`--color-background: var(--background)`). Without `inline`, the `var()` resolves at `:root`, and a dark theme set lower in the tree has no effect.
- To allow only your own colors, start with `--color-*: initial;` in `@theme`. Then `bg-red-500` no longer exists.
- Give each token a name that says its role (`--radius-panel`), not its value. If a change needs many new tokens, ask the user first.

## Variants for component looks

A shared component lists its looks in one place. Use `cva` (class-variance-authority) or `tv` (tailwind-variants). The page picks a variant by name.

```ts
const button = cva('inline-flex items-center gap-2 rounded-md font-medium', {
  variants: {
    variant: { solid: 'bg-brand text-white', ghost: 'hover:bg-foreground/5' },
    size: { sm: 'h-8 px-3 text-sm', lg: 'h-11 px-5' },
  },
  defaultVariants: { variant: 'solid', size: 'sm' },
});
```

Pass the caller's layout classes through `cn()`, which is `twMerge(clsx(...))`. Use `cn()` for conditional or merged classes only. A plain static string needs no helper. tailwind-merge drops the earlier of two conflicting classes. It sorts a custom token into its default theme groups. A custom font size such as `text-display` then counts as a text color, and `text-foreground` removes it. Register custom scales:

```ts
const twMerge = extendTailwindMerge({
  extend: { theme: { text: ['display'], radius: ['panel'] } },
});
```

## GSAP and CSS transitions

GSAP and CSS never move the same property on the same element. GSAP sets a new value on every frame, and a CSS `transition` restarts its ease toward that value each time. The motion lags and ends late. Tailwind `transition` covers opacity and transform, so a tween on `opacity` or `x` of an element with `transition` breaks. A common result: a button that stays at opacity 0.

- Tween a wrapper element, and keep `transition` on the inner element for hover.
- Or use `transition-colors` on the element, which leaves opacity and transform alone.
- Set every transform of a tweened element with GSAP, including the start value. Do not mix Tailwind `translate-*`, `rotate-*` or `scale-*` with a GSAP transform on the same element.

## Astro and JSX whitespace

Since Astro 7, `compressHTML` defaults to `"jsx"`. Astro then follows the JSX whitespace rules of React. A line break between text and an inline element or an `{expression}` removes the space. A formatter that rewraps prose then glues words together (`read theguide`).

```astro
<p>
  Read the docs in{" "}
  <a href="/docs">the guide</a>{" "}
  before you start.
</p>
```

- Write the space as `{" "}` next to every inline link, span or expression inside prose that wraps.
- Spaces on one line stay. Only spaces that hold a line break go away.
- Do not use `<pre>` for markup that a formatter touches. It shows every indent. Use `<code class="block">` with `whitespace-pre` on each line.

## Check before you hand over

1. Shared components get layout classes only. A new look is a new variant.
2. No palette color, no hex, no undeclared token. Search: `rg "(bg|text|border|fill|stroke|ring)-(red|blue|gray|slate|zinc|neutral|pink|green)-[0-9]"`.
3. No `-[` value classes, except arbitrary variants. Search: `rg -- '-\[[^&]'`.
4. No `style` except a custom property read by a class.
5. Each new class is in the built CSS.
6. No class built from a template string or concatenation.
7. No tweened element with `transition` or `animate-*` on the same property.
8. In `.astro` and `.tsx` prose, a `{" "}` wherever text meets a tag across a line break.
9. The lint run is clean. Setup for each tool is in `references/tooling.md`.

## Which tool checks which rule

| Rule                | `@shadcn/lint`                  | Biome (`tailwind` domain)       | eslint-plugin-better-tailwindcss |
| ------------------- | ------------------------------- | ------------------------------- | -------------------------------- |
| No restyle          | `shadcn/no-restyle`             | `noTailwindRestyledComponents`  | none                             |
| No raw colors       | `shadcn/no-raw-colors`          | `noTailwindRawColors`           | `no-restricted-classes` by hand  |
| No arbitrary values | `shadcn/no-arbitrary-values`    | `noTailwindArbitraryValue`      | `no-restricted-classes` by hand  |
| No inline styles    | `shadcn/no-inline-styles`       | `noInlineStyles` (style group)  | none                             |
| No unknown classes  | `shadcn/no-unknown-classes`     | none                            | `no-unknown-classes`             |
| Static classes      | `shadcn/require-static-classes` | `useTailwindStaticClassStrings` | `no-concatenated-classes`        |
| Class order         | none                            | `useTailwindSortedClasses`      | `enforce-consistent-class-order` |
| Conflicts           | none                            | `noTailwindConflictingClasses`  | `no-conflicting-classes`         |

`@shadcn/lint` reads React, Vue and Svelte, through ESLint or Oxlint. It does not read `.astro` files. For Astro, use Biome with full HTML support, or eslint-plugin-better-tailwindcss, which parses `.astro`. No tool checks the GSAP or the whitespace rule. Check those by eye.

## Sources

- Tailwind theme variables: <https://tailwindcss.com/docs/theme>
- Spacing scale in v4: <https://tailwindcss.com/blog/tailwindcss-v4> and <https://tailwindcss.com/docs/padding>
- Arbitrary values and `bg-(--x)`: <https://tailwindcss.com/docs/adding-custom-styles>
- Dynamic class names and `@source`: <https://tailwindcss.com/docs/detecting-classes-in-source-files>
- `@shadcn/lint`: <https://github.com/shadcn-ui/lint>
- Biome Tailwind domain: <https://biomejs.dev/linter/domains/>
- eslint-plugin-better-tailwindcss: <https://github.com/schoero/eslint-plugin-better-tailwindcss>
- tailwind-merge: <https://github.com/dcastil/tailwind-merge>
- cva: <https://cva.style/docs>
- GSAP common mistakes: <https://gsap.com/resources/mistakes/>
- Astro `compressHTML`: <https://docs.astro.build/en/reference/configuration-reference/>
