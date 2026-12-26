# D-55 Author the palette roles in OKLCH

- **Date**: 2026-12-26
- **Decision**: The authored palette roles — the eight roles in the `:root` block of
  `src/tokens/tokens.css` and the `pastel`, `zine` and `vaporwave` blocks of `src/themes/retro.css`,
  including their `on-primary` values — are written in `oklch(L C H)` notation. The 24 role values
  are value-identical to the previous hex spellings: a canvas pixel probe compared every converted
  value against its hex original and all 24/24 pairs are byte-identical. The derivation space stays
  `color-mix(in oklab, …)` and the two polarity picks stay `oklch(from …)`; neither changes. The
  exported palette API data (`src/themes/retro.ts`, `src/palette/palette.ts`) keeps its hex strings.
  A consumer reading the internal `--y2-palette-*` custom properties now sees `oklch(...)` serialization
  instead of hex; the palette token names are internal per D-38, so this is transparency rather than
  contract.

  The conversion is byte-identical at the role layer but **not** at the derived layer: six derived
  colors shift by one step in one channel when rendered through `color-mix(in oklab, …)` at engine
  precision, because the high-precision representation of an oklch color differs from that of the
  original hex and the mix amplifies it. The six are `--y2-color-divider` (pastel),
  `--y2-color-surface-raised`/`--y2-color-tooltip-text` (zine), `--y2-palette-purple-600` (zine),
  `--y2-color-accent-hover` (vaporwave), `--y2-color-code-string` (vaporwave) and
  `--y2-palette-red-200` (vaporwave). The maintainer approved these shifts with the measured impact:
  no enforced contrast pair crosses its threshold, the largest ratio move is ~0.1 in the safer
  direction, and the headline ratios (4.71 / 4.92 / 7.44 / 6.16) are untouched. The derivation space
  stays OKLab; switching it is deferred as GitHub issue #358 (post-v3).
- **Reason**: One color language for the authored pipeline. OKLCH makes each role's lightness and
  chroma explicit and numeric, so palette tuning reads as numbers instead of opaque hex. The
  derivations remain in OKLab and the polarity picks in `oklch(from ...)`: switching the derivation
  space was evaluated and deferred (GitHub issue #358, post-v3, because the contrast margins at
  4.71 and 4.92 are thin). The exported palette API keeps hex because its strings are API data.
  The one-step derived shifts are an accepted consequence of authoring the roles in oklch while the
  derivation space stays OKLab; they are sub-perceptual and do not affect any enforced contrast pair.
- **Decided by**: Mirza Merdovic
- **Revisit when**: Issue #358 decides the derivation space, or a future palette is authored and the
  notation needs revisiting.
- **Issue**: Post-v3 planning
