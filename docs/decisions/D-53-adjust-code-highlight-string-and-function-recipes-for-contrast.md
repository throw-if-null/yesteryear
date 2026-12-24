# D-53 Adjust code highlight string and function recipes for contrast

- **Date**: 2026-12-24
- **Decision**: D-49's syntax-highlight token recipes are refined so every token meets WCAG 2.2 AA text
  contrast (4.5:1) against `--y2-color-surface-raised` in `pastel`, `zine` and `vaporwave`.
  `--y2-color-code-string` mixes `var(--y2-palette-accent)` at **55%** with `var(--y2-palette-text)`
  instead of 65%, and `--y2-color-code-function` mixes the primary/accent composite at **65%** with
  `var(--y2-palette-text)` instead of 75%. The token names, the other five recipes and the code-block
  presentation and controller contract of D-49 are unchanged.
- **Reason**: With D-49's literal percentages, the string token measured 3.97:1 and the function token
  4.19:1 in the default `pastel` palette, below the 4.5:1 requirement in the same decision; `zine` and
  `vaporwave` passed. At 55% and 65% the default palette reaches 4.92:1 and 5.01:1, and the other
  built-ins remain well above 4.5:1 through the same `color-mix(in oklab, ...)` recipes. Rejected:
  keeping the literal recipes and lowering the threshold, which would fail D-49's accessibility
  requirement; changing the code background or palette roles, which is outside the code-block contract.
- **Decided by**: Mirza Merdovic
- **Revisit when**: A palette role or the code-block background changes, or a new palette or syntax
  token category makes the 4.5:1 contrast requirement unreachable with the current recipes.
- **Issue**: UI-104
