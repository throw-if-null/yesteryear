# D-46 Eight role palettes and three built-ins

- **Date**: 2026-12-23
- **Decision**: A palette defines exactly eight role colors: `bg`, `surface`, `border`, `muted`,
  `text`, `primary`, `accent` and `danger`. `PALETTE_TOKENS` lists those eight;
  `applyPalette`, `readPalette`, `serializePalette` and `parsePalette` work on them, with
  `on-primary` accepted as the one optional key. `on-primary` defaults to the palette's `text`;
  Vaporwave authors its `bg`. A palette error
  (`palette/not-an-object`, `palette/missing-token`, `palette/invalid-color`,
  `palette/unknown-token`, `palette/invalid-json`) leaves the element unchanged. The other
  palette tokens derive in `src/tokens/tokens.css` from the roles with `color-mix(in oklab, ...)`,
  declared in the `:root, [data-palette]` block so a subtree palette re-resolves:
  `neutral-0` = `bg`, `neutral-50` = mix(`bg`, `surface`), `neutral-100` = `surface`,
  `neutral-200` = mix(`surface`, `border`), `neutral-300` = `border`, `neutral-400` =
  mix(`border`, `muted`), `neutral-600` = `muted`, `neutral-700` = mix(`muted`, `text`),
  `neutral-800` = `text`, `primary-light` = 20% `primary` + `bg`, `accent-hover` = 85% `accent` +
  `text`, `red-200` = 60% `danger` + `bg`, `red-300` = `danger`, `paper` = `bg`, `purple-600` =
  mix(`primary`, `accent`); the recipe is documented beside `DERIVED_TOKENS` in
  `src/palette/palette.ts`. The semantic layer resolves text on `accent` and `danger` to the more
  contrasting of black and white with relative color syntax, which is in the D-02 floor, so the
  adopted role values pass the contrast story. The `on-primary` key is the palette's text color
  for `primary` (the title bar and its focus ring); it defaults to the palette's `text`, and a
  built-in authors it when `text` fails contrast on `primary`: 80s pastel authors black, Zine and
  Vaporwave author their `bg`. `applyPalette` always writes `on-primary` (the authored color or
  the default `text`) so a custom palette on the root keeps its default rather than the pastel
  root's black; `readPalette` reports `on-primary` when it differs from `text`. The built-ins are
  `retroPalettes = ['pastel', 'zine', 'vaporwave']`:
  80s pastel (`pastel`, the default and the root tokens), Zine (`zine`) and Vaporwave
  (`vaporwave`). Each `[data-palette]` block in `src/themes/retro.css` sets the eight roles and its
  `on-primary`. The palette API stores nothing; consumer documentation shows
  persisting `serializePalette`'s text itself. The change is a major release because the shipped
  2.x `data-palette` values are public contract (D-01). Supersedes the palette list and the
  18-token list of D-45.
- **Reason**: A palette with 18 raw values duplicated every derived shade and made a custom palette
  a large, fragile object; eight roles are the colors a designer chooses, and CSS `color-mix`
  derives the intermediate values consistently in every built-in and custom palette. Three
  complete schemes replace five palettes combined with the removed mode axis, and an optional
  `on-primary` lets a light `primary` keep accessible text without adding a ninth role.
- **Decided by**: Mirza Merdovic
- **Revisit when**: A consumer needs a role that the eight cannot express, or a built-in needs a
  derived shade that `color-mix` cannot produce accessibly.
- **Issue**: UI-096
