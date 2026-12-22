# Tailwind lint setup

Pick one tool per file type. Point each tool at the main CSS file, so it knows the tokens in `@theme`. Without that, it knows only the default theme.

## @shadcn/lint

Six rules, made for agents. Each error names the fix from your own components, variants and theme. It runs as an ESLint plugin (ESLint 9.30 or later) or an Oxlint JS plugin (Oxlint 1.80 or later). It reads React, Vue and Svelte. It does not read `.astro` files. With Oxlint, it reads only the `<script>` blocks of `.vue` and `.svelte` files, not the markup. Use ESLint for those.

```sh
npm install -D @shadcn/lint eslint @typescript-eslint/parser
```

```js
// eslint.config.mjs
import { plugin as shadcn } from '@shadcn/lint';
import tsParser from '@typescript-eslint/parser';
import { defineConfig } from 'eslint/config';

export default defineConfig([
  {
    files: ['**/*.{js,jsx,ts,tsx}'],
    languageOptions: { parser: tsParser, parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { shadcn },
    rules: {
      'shadcn/no-restyle': ['error', { allow: ['layout'] }],
      'shadcn/no-raw-colors': 'error',
      'shadcn/no-arbitrary-values': 'error',
      'shadcn/no-inline-styles': 'error',
      'shadcn/no-unknown-classes': 'error',
      'shadcn/require-static-classes': 'error',
    },
  },
]);
```

`no-restyle` takes `contracts` per component, for example `{ pattern: "^Button$", allow: ["w-full", "mt-*"] }`. The setup guide for Vue, Svelte and Oxlint is at <https://github.com/shadcn-ui/lint/blob/main/SETUP.md>.

## Biome

Biome 2.5 and later has a `tailwind` lint domain. Every rule in it is in the nursery group, so `"recommended"` turns on none of them. Set the domain to `all`. If `tailwindcss` 4 or later is a dependency, the domain turns on by itself. Most rules report at information level. Set the ones you enforce to `error`.

For `.astro`, `.vue` and `.svelte` templates, turn on full HTML support. Biome calls this support experimental and warns about some false positives.

```json
{
  "$schema": "https://biomejs.dev/schemas/2.6.11/schema.json",
  "html": { "experimentalFullSupportEnabled": true },
  "tailwind": { "stylesheet": "src/styles/global.css" },
  "linter": {
    "domains": { "tailwind": "all" },
    "rules": {
      "style": { "noInlineStyles": "error" },
      "nursery": {
        "noTailwindArbitraryValue": "error",
        "noTailwindRawColors": "error",
        "noTailwindRestyledComponents": "error",
        "useTailwindStaticClassStrings": "error"
      }
    }
  }
}
```

Point `tailwind.stylesheet` at your main CSS file, so the rules know your tokens. Since 2.6.10, Biome reports an error if that file is missing. Rules in the domain:

| Rule                            | Since  | Checks                                                                      |
| ------------------------------- | ------ | --------------------------------------------------------------------------- |
| `useTailwindSortedClasses`      | 2.5.0  | Class order, same order as the official Prettier plugin. Has an unsafe fix. |
| `noTailwindArbitraryValue`      | 2.5.7  | `w-[400px]`, `[color:red]`. Arbitrary variants pass.                        |
| `noTailwindRawColors`           | 2.5.15 | Default palette colors. `black`, `white` and `current` pass by default.     |
| `noTailwindRestyledComponents`  | 2.6.0  | Color, typography, spacing, shape, effects and motion on a component.       |
| `useTailwindStaticClassStrings` | 2.6.0  | Interpolated class strings.                                                 |
| `noTailwindConflictingClasses`  | 2.6.9  | Two classes that set the same property.                                     |
| `noTailwindLegacyImportant`     | 2.6.10 | `!flex` with the v3 leading `!`. v4 writes `flex!`.                         |
| `noTailwindLegacyUtilities`     | 2.6.2  | Utilities that v4 renamed or removed.                                       |
| `noTailwindRestrictedClasses`   | 2.6.8  | A class list you forbid.                                                    |
| `useTailwindShorthandClasses`   | 2.5.9  | `px-2 py-2` becomes `p-2`.                                                  |
| `useTailwindVariablesShorthand` | 2.6.5  | `bg-[var(--x)]` becomes `bg-(--x)`.                                         |

`noTailwindRestyledComponents` checks capitalized names (`Button`) and custom elements (`my-button`). It skips native elements. `useTailwindStaticClassStrings` does not read JS expressions inside Vue bindings or Astro attributes.

## eslint-plugin-better-tailwindcss

Supports Tailwind v3 and v4. Parses `.jsx`, `.tsx`, `.vue`, `.svelte`, `.astro` and `.html`. Runs in ESLint or Oxlint. It has no restyle, raw color or inline style rule. Use `no-restricted-classes` with a pattern list to block palette colors or `-[` values by hand.

```js
import betterTailwindcss from 'eslint-plugin-better-tailwindcss';

export default [
  {
    plugins: { 'better-tailwindcss': betterTailwindcss },
    rules: { ...betterTailwindcss.configs['recommended-error'].rules },
    settings: { 'better-tailwindcss': { entryPoint: 'src/styles/global.css' } },
  },
];
```

The recommended config holds `enforce-consistent-class-order`, `enforce-canonical-classes`, `no-duplicate-classes`, `no-deprecated-classes`, `no-concatenated-classes`, `no-unknown-classes` and `no-conflicting-classes`, with others. Each framework needs its own parser. See <https://github.com/schoero/eslint-plugin-better-tailwindcss>.

## eslint-plugin-tailwindcss

Version 4 supports Tailwind v4 and ESLint 9 or later. Its `no-arbitrary-value` rule is the one Biome copied for `noTailwindArbitraryValue`. If the project already has it, keep it. For a new setup, take one of the tools above.
