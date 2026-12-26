---
"@throw-if-null/yesteryear": patch
---

Author the palette roles in OKLCH (D-55): the authored palette-role notation moves from hex to `oklch(L C H)` in `tokens.css` and `retro.css`. All resolved colors are byte-identical to before (canvas-probed, N/N). Consumers reading the internal `--y2-palette-*` custom properties see oklch serialization instead of hex; palette token names are internal per D-38, so this is transparency, not contract. Exported palette API data keeps its hex strings.
