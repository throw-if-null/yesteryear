# D-41 Retain the Baseline 2024 floor and mark every fallback

- **Date**: 2026-12-19
- **Decision**: The browser floor stays the browserslist query `baseline 2024` of D-02: Chrome and Edge 130,
  Firefox 132, Safari and iOS Safari 18.2 (browserslist 4.29.6, baseline-browser-mapping 2.11.40). Baseline 2025
  and 2026 capabilities, and the limited-availability ones, stay enhancement-only behind feature detection, with
  the current fallbacks intact; the floor rises only when consumer analytics or a required component behavior
  justifies the coverage and testing cost. Every fallback site carries a searchable marker at the point where the
  fallback is chosen: `FALLBACK(<capability>)` followed by a short reason, in TS line comments and CSS block
  comments. A capability name is lowercase kebab-case and is reused verbatim for the same capability, so
  `grep -rn "FALLBACK(" src/` and `npm run fallbacks` list every site; a malformed marker fails the script.
- **Reason**: The issue's evidence table: on 2026-12-15, Browserslist estimated 88.05% global coverage at
  `baseline 2024`, against 88.78% for the moving `baseline widely available`, 83.58% for `baseline 2025` and
  55.66% for `baseline 2026`. The required feature set already works at Baseline 2024 (`<dialog>`, Popover,
  `:has()`, `:modal`, `inert`, `@starting-style`, `transition-behavior`), and raising the floor would not remove
  the fallbacks: invoker commands (Baseline 2025), anchor positioning (Baseline 2026), `dialog[closedby]`,
  customizable `<select>` and `interestfor` still need them, and `overlay` is Chromium-only. The maintainer asked
  for the fallback inventory to be visible in the code, hence the marker convention.
- **Decided by**: Mirza Merdovic
- **Revisit when**: Consumer analytics justify a higher floor, a required component behavior needs a feature
  outside Baseline 2024, or a consumer reports users below the floor; the January and July maintenance review
  weighs fresh Browserslist data and actual consumer evidence.
- **Issue**: UI-066
