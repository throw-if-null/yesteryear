---
"@throw-if-null/yesteryear": major
---

`data-mode` and the `ColorMode` export are removed: a palette is the only color axis, and a palette
is a complete scheme (D-45). A consumer that used `data-mode="dark"` supplies its own dark palette.
Custom palettes can be applied at runtime with the new `applyPalette`, `readPalette`,
`serializePalette` and `parsePalette` exports; the package stores nothing, so the consumer decides
where a serialized palette lives.
