# D-50 Per-family CSS subpath exports and budgets

- **Date**: 2026-12-24
- **Decision**: The package publishes the complete `./styles.css` unchanged and adds selective CSS exports: a shared
  foundations stylesheet, a shared window-chrome stylesheet and one stylesheet per component family. Family
  stylesheets are standalone rules only; the consumer imports foundations first, window-chrome when its markup uses
  the shared chrome classes, and the family files it uses. Each selective CSS export has its own gzip budget, and the
  complete stylesheet budget is raised from D-35's 6.5 KB to **16 KB gzip**, superseding D-35. The controller tiers
  of D-43 and the combined controller ceiling of D-36 are unchanged.
  - **Exact export keys and paths.** `package.json` `exports` carries these CSS entries as string targets
    (`import` only, no types):
    - `"./styles.css": "./dist/styles.css"` — the complete stylesheet, existing target and behavior unchanged.
    - `"./styles/foundations.css": "./dist/styles/foundations.css"` — tokens, derived and semantic token mappings, the
      retro palettes and the font-face declarations from `src/tokens/tokens.css` followed by `src/themes/retro.css`, in
      that order. It does not include window chrome or any component family.
    - `"./styles/window-chrome.css": "./dist/styles/window-chrome.css"` — `src/window-chrome/window-chrome.css`, the
      shared `.y2-chrome`, title bar, overlay and backdrop rules.
    - `"./components/<family>/style.css": "./dist/components/<family>/style.css"` for every component family in
      `src/components/<family>/<family>.css`. The current families are `alert-dialog`, `badge`, `button`, `dialog`,
      `docked-panel`, `dropdown-menu`, `input`, `label`, `overline`, `scroll-area`, `select`, `separator`, `sheet`,
      `slider`, `text`, `textarea`, `toast`, `toggle`, `toggle-group`, `toolbar`, `tooltip` and `window`; each new
      family adds the same key in its implementation issue. The `./components/<family>` JavaScript subpaths and
      `src/index.ts` exports are unchanged; a controller family has both `./components/<family>` and
      `./components/<family>/style.css`.
  - **Source and build emission.** `src/styles.css` keeps the same cascade-layer declaration and import order
    (`tokens`, `themes/retro`, `window-chrome`, then every family), and `dist/styles.css` is produced from it as
    today. `vite.styles.config.ts` also emits the selective files: foundations combined from
    `src/tokens/tokens.css` and `src/themes/retro.css`, window-chrome from its source file, and one file per family
    from `src/components/<family>/<family>.css`. Every selective output is minified, starts with `@layer y2;` and
    wraps all its rules in `@layer y2 { … }`, so it stays in the package layer when loaded alone or beside consumer
    layers. Family files carry no `@import` of foundations, themes, window chrome or a sibling family and do not
    duplicate those rules. The build emits the font files and license texts once to `dist/fonts/`; foundations
    references them relatively as `../fonts/<file>` (and the complete stylesheet keeps `./fonts/<file>`), so both work
    from any non-root mount. `npm run build` emits all files in one command.
  - **Selective consumer usage.** A selective consumer loads `styles/foundations.css` once before any family
    stylesheet, because family CSS reads the semantic tokens and uses the theme fonts. It loads
    `styles/window-chrome.css` when its markup uses `y2-chrome`, `y2-chrome-titlebar` or `y2-chrome-title`
    (`alert-dialog`, `dialog`, `docked-panel`, `dropdown-menu`, `select`, `sheet`, `toast`, `toolbar` and `window`
    use them in their canonical markup), then only the family stylesheets it needs. A CSS bundler can import the
    package specifiers directly:
    ```css
    @layer theme, base, y2, components, utilities;
    @import "@throw-if-null/yesteryear/styles/foundations.css";
    @import "@throw-if-null/yesteryear/styles/window-chrome.css";
    @import "@throw-if-null/yesteryear/components/button/style.css";
    ```
    README's "Cascade layers and Tailwind" section documents the same order for selective imports: the consumer
    declares `y2` before the layer that must win (Tailwind v4: `@layer theme, base, y2, components, utilities;` before
    `@import "tailwindcss"` and the package imports), and unlayered CSS overrides `y2`. The complete
    `./styles.css` remains the one-import path and needs no selective setup.
  - **Packed-consumer resolution.** The tarball contains every emitted CSS file and the font files it references.
    `testing/pack.test.mjs` reads the installed package's `exports` map and resolves each CSS export key to an
    existing file in the tarball, serves the installed package under the non-root `/ui/` mount on the local origin,
    loads a selective page with only `styles/foundations.css`, `styles/window-chrome.css` and the needed family
    `style.css` files, and asserts the styles apply, the fonts load from the local origin, no request is a 404 and no
    request leaves the origin. It also asserts the complete `./styles.css` still loads. New assertions are added to
    `testing/pack.mutations.json`.
  - **Payload budgets.** `scripts/measure.mjs` measures every selective CSS export as one minified file, gzip -9:
    - complete `dist/styles.css` (`id: stylesheet`): **16 KB gzip** (16384 bytes), replacing D-35's 6.5 KB.
    - `dist/styles/foundations.css` (`id: foundations`): **3 KB gzip** (3072 bytes).
    - `dist/styles/window-chrome.css` (`id: window-chrome`): **1.5 KB gzip** (1536 bytes).
    - every `dist/components/<family>/style.css` (`id: css:<family>`): **2 KB gzip** (2048 bytes) each.
    The controller graph rows and the combined row keep D-43's simple/composite tiers (2 KB/5 KB) and D-36's 20 KB
    combined ceiling. D-10's regression warning (growth over both 5 % and 0.5 KB against
    `scripts/measure-baseline.json`) applies to every row. `scripts/measure.mjs` adds the CSS budgets to `BUDGETS`,
    discovers CSS family exports from the `exports` map separately from JavaScript controller subpaths so the two
    discovery functions never treat a CSS key as a controller, reports the new rows with `--check` failing when any
    is over budget, and records them with `--update`. `scripts/measure-baseline.json` gains the new row ids through
    the `--update` flow; `scripts/scripts.test.mjs` covers the CSS discovery, budgets and report rows. The
    `controllerSubpaths`/`controllerGaps` filters also accept only JavaScript family subpaths, not
    `./components/<family>/style.css`, so `docs-check` does not demand a controller page for a CSS export.
  - **Naming and markers.** D-38's public-class and `y2-__` private-marker rules and D-40's `y2-` namespace are
    unchanged. The added CSS export keys are semver contract; UI-103 adds the changeset for them. No source family
    CSS changes its selectors for this packaging change.
- **Reason**: The complete stylesheet was budgeted for the v1-v2 family set; adding the v3 blog families would
  exceed 6.5 KB, while most pages need only a few families. A foundations file plus optional window chrome plus
  per-family files gives a selective consumer the tokens, palettes and fonts exactly once and no sibling CSS, while
  keeping the complete stylesheet as the zero-configuration path. Separate family files keep each budget focused on
  one family and make a CSS-only family cheap to ship. Layering every selective output in `y2` preserves Tailwind and
  unlayered-override behavior independent of load order.
- **Decided by**: Mirza Merdovic
- **Revisit when**: The complete stylesheet crosses 16 KB, a family stylesheet genuinely needs more than 2 KB, the
  foundations or window-chrome shared files cross their budgets, or the selective import shape needs another
  foundation file.
- **Issue**: UI-100
