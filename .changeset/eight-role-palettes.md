---
"@throw-if-null/yesteryear": major
---

A palette now defines eight role colors (`bg`, `surface`, `border`, `muted`, `text`, `primary`,
`accent`, `danger`), and all other palette tokens derive from them in CSS with
`color-mix(in oklab, ...)` (D-46). `PALETTE_TOKENS` lists the eight roles and `DERIVED_TOKENS`
lists the derived tokens; the palette API (`applyPalette`, `readPalette`, `serializePalette`,
`parsePalette`) works on those eight, with `on-primary` accepted as the one optional key and
defaulting to `text`. Invalid palettes raise the documented `YesteryearError` codes and leave the
element unchanged. The package still stores nothing.

The built-in palettes are now `pastel` (80s pastel, the default and the root tokens), `zine`
(Zine) and `vaporwave` (Vaporwave, with dark surfaces). Each authors `on-primary` where its `text`
does not contrast on `primary` (80s pastel black, Zine and Vaporwave their `bg`).
`retroPalettes` is `['pastel', 'zine', 'vaporwave']`.

**Migration from 2.x:** Remove `data-mode` and the `ColorMode` export; a palette is a complete
scheme (D-45), so use `data-palette="vaporwave"` for dark surfaces or define a custom palette.
Replace `data-palette="teal"`, `"blue"`, `"lavender"`, `"orange"` or `"brown"` with `pastel`,
`zine` or `vaporwave`, or drop the attribute for the default `pastel`; the old values are no
longer recognized. A custom palette built from the 2.x 18 palette tokens is rejected as
`palette/unknown-token`: supply the eight role colors instead, and pass an optional
`on-primary` key in the same palette object when needed.
