# D-55 Author the palette roles in OKLCH

- **Date**: 2026-12-26
- **Decision**: The authored palette roles — the eight roles in the `:root` block of
  `src/tokens/tokens.css` and the `pastel`, `zine` and `vaporwave` blocks of `src/themes/retro.css`,
  including their `on-primary` values — are written in `oklch(L C H)` notation. The conversion from
  the previous hex spellings is value-identical: every converted value was verified byte-identical
  against its hex original with a canvas pixel probe (N/N). The derivations stay `color-mix(in oklab, ...)`
  and the two polarity picks stay `oklch(from ...)`; neither the derivation space nor the polarity
  picks change. The exported palette API data (`src/themes/retro.ts`, `src/palette/palette.ts`) keeps
  its hex strings — those strings are exported API data and strict-equality consumers depend on their
  spelling. A consumer reading the internal `--y2-palette-*` custom properties now sees `oklch(...)`
  serialization instead of hex; the palette token names are internal per D-38, so this is
  transparency rather than contract.
- **Reason**: One color language for the authored pipeline. OKLCH makes each role's lightness and
  chroma explicit and numeric, so palette tuning reads as numbers instead of opaque hex. The
  derivations remain in OKLab and the polarity picks in `oklch(from ...)`: switching the derivation
  space was evaluated and deferred (GitHub issue #358, post-v3, because the contrast margins at
  4.71 and 4.92 are thin). The exported palette API keeps hex because its strings are API data.
- **Decided by**: Mirza Merdovic
- **Revisit when**: Issue #358 decides the derivation space, or a future palette is authored and the
  notation needs revisiting.
- **Issue**: Post-v3 planning
