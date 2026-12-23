# D-45 A palette is the only color axis

- **Date**: 2026-12-23
- **Decision**: `data-mode` and the `ColorMode` export are removed, with the dark values of the retro
  theme. `data-palette` is the only color attribute the stylesheet reads. A palette is a complete
  scheme: a consumer that wants dark surfaces defines a dark palette. A custom palette can be
  applied at runtime through the palette API (`applyPalette`, `readPalette`, `serializePalette`,
  `parsePalette`), and the package stores nothing: where the serialized palette lives is the
  consumer's decision. Supersedes D-39's `data-mode` clause.
- **Reason**: Two orthogonal axes gave ten visual combinations for five palettes, and the mode axis
  only re-mapped the same palette values onto the semantic tokens. Flattening it into palettes makes
  what a consumer selects exactly what was designed, and the custom-palette API keeps the
  flexibility without the package owning a storage decision it cannot see.
- **Decided by**: Mirza Merdovic
- **Revisit when**: A consumer needs an automatic light/dark switch that a palette list cannot
  express.
- **Issue**: UI-094
