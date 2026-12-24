# D-48 Article typography contract

- **Date**: 2026-12-24
- **Decision**: The long-form typography family is `article`, with one public class, `y2-article`, on an
  `<article>` wrapper. It is CSS-only, has no controller and no JavaScript export, and styles the plain HTML a
  consumer's Markdown or HTML renderer produces. The package owns no Markdown parser, highlighter or heading-anchor
  generator.
  - **Markup and attributes.** The canonical markup is `<article class="y2-article">…rendered HTML…</article>`.
    `y2-article` is the only public class of the family. There are no configuration attributes and no per-element
    classes: width, background and tone stay consumer-owned, and the article fills its containing block without a
    `max-inline-size` or auto margin. The CSS selects native descendants scoped to `.y2-article`; it adds no roles,
    ids or generated text.
  - **Covered elements.** The family styles these descendants of `.y2-article`:
    `h1`–`h6`, `p`, `a`, `strong`, `em`, `ul`, `ol`, `li` including nested lists, `blockquote`, `table`, `thead`,
    `tbody`, `tr`, `th`, `td`, `caption`, `pre`, `code`, inline `code`, `kbd`, `mark`, `abbr`, `hr`, `img`,
    `picture`, `figure`, `figcaption`, `details` and `summary`. `dl`, `dt`, `dd`, `q`, `cite`, `time`, `small`,
    `sub`, `sup`, `s`, `u`, `video`, `audio`, `iframe`, `svg`, math and form controls are intentionally unstyled
    beyond inheritance.
  - **Root and rhythm.** The root uses `--y2-color-text`, `--y2-font-body`, `--y2-font-size-md`, `line-height: 1.65`
    and `overflow-wrap: break-word`. Block-level descendants (`p`, lists, `blockquote`, `pre`, `table`, `figure`,
    `details`) carry `margin-block: 0 var(--y2-space-4)`. The first child has no top margin and the last child has no
    bottom margin. Headings use `--y2-font-heading`, `--y2-font-weight-bold`, `line-height: 1.2`, a
    `margin-block: var(--y2-space-6) var(--y2-space-3)`, and sizes: `h1` 2.25rem, `h2` 1.75rem, `h3` 1.375rem,
    `h4` 1.125rem, `h5` `--y2-font-size-md`, `h6` `--y2-font-size-sm`. `strong` is bold; `em` is italic.
  - **Lists.** `ul` and `ol` have `padding-inline-start: var(--y2-space-5)`; markers use
    `--y2-color-text-muted`; nested lists have `margin-block: var(--y2-space-2) 0`. `li + li` has
    `margin-block-start: var(--y2-space-2)`.
  - **Links and inline text.** Links use `--y2-color-text` with a 2px underline in `--y2-color-focus`, offset
    `0.15em`; `:focus-visible` uses `outline: 2px solid var(--y2-color-focus)` with `outline-offset: 2px` and
    `border-radius: var(--y2-radius-sm)`. Inline `code` uses `--y2-font-heading` at `0.9em`,
    `--y2-color-surface-raised`, a 1px `--y2-color-border`, `--y2-radius-sm` and `0.1em 0.3em` padding. `kbd`
    uses `--y2-font-heading`, `--y2-font-size-xs`, a 2px `--y2-color-border` and `--y2-color-surface-raised`.
    `mark` uses `--y2-color-highlight` and `--y2-color-highlight-text`; `abbr` has a dotted underline.
  - **Blockquotes, rules and disclosure.** `blockquote` uses zero inline margins, `--y2-space-4` inline padding, a
    4px `--y2-color-border` inline-start border and `--y2-color-text-muted`; paragraphs inside it use the body
    rhythm. `hr` is a 1px `--y2-color-divider` block-start border with `--y2-space-5` block margins. `summary` is
    pointer-responsive and semibold with the link focus ring; `details[open] > summary` has
    `margin-block-end: var(--y2-space-2)`.
  - **Preformatted baseline.** A raw `pre` is a bordered, `--y2-color-surface-raised` block with
    `--y2-border-width`, `--y2-radius`, `--y2-space-4` padding, `--y2-font-heading`, `--y2-font-size-sm`,
    `line-height: 1.5`, `tab-size: 2`, `max-inline-size: 100%` and `overflow-x: auto`. A `pre > code` resets the
    inline code styling and keeps `white-space: pre`.
  - **Tables.** `table` stays `display: table`, `width: 100%`, `border-collapse: collapse`. `caption` is top-aligned,
    start-aligned, `--y2-font-size-sm` and `--y2-color-text-muted` with `--y2-space-2` bottom padding. Cells use 1px
    `--y2-color-border`, `--y2-space-2` `--y2-space-3` padding, `text-align: start`, `vertical-align: top` and
    `overflow-wrap: anywhere` so wide tables wrap instead of overflowing. Header cells use
    `--y2-color-surface-raised` and `--y2-font-weight-semibold`. The browser keeps table semantics; no wrapper
    element is required.
  - **Images and figures.** `img` and `picture` have `max-inline-size: 100%`; `img` is a block with
    `block-size: auto`, so images scale without distortion and never overflow. A raw `figure` has zero inline
    margins and the block rhythm; `figcaption` has `--y2-space-2` top margin, `--y2-font-size-sm` and
    `--y2-color-text-muted`.
  - **Composition.** Independent `y2-code-block`, `y2-figure` and `y2-callout` roots may sit inside `.y2-article`.
    The article gives those roots only its standard bottom block margin. Its raw element rules must not match a
    composition root or any descendant of one (implemented by excluding `.y2-code-block`, `.y2-figure` and
    `.y2-callout` roots and descendants from the element selectors, for example with `:not()` and `:where()`), so
    each sibling family owns its internal `pre`, `code`, `figure`, `figcaption`, `blockquote`, spacing and colors.
    No JS wrapper, extra class or sibling CSS import beyond the package's complete stylesheet or the selective
    theming/family imports of D-50 is required.
  - **Accessibility.** The consumer owns the heading hierarchy, heading ids and anchors, table headers/captions,
    link text and image `alt` text. The stylesheet adds no ARIA roles, no `tabindex`, no heading-anchor links and no
    content that changes the accessible name. Contrast and focus use the semantic tokens of D-02 and D-46;
    `:focus-visible` is never removed. In forced-colors mode native text, borders and focus indicators remain;
    decorative backgrounds may fall back to system colors.
  - **Out of scope.** Markdown rendering, syntax highlighting, heading-anchor links, scroll-spy, table-of-contents,
    lightbox/zoom, image optimization, `CodeBlock`, `Figure`, `CoverImage`, `Callout` and form-control styling are
    separate issues or families.
- **Reason**: A Markdown renderer produces ordinary semantic HTML, so styling descendants of one wrapper gives
  consumers readable long-form content without per-element classes or a renderer owned by the package. Keeping the
  root width- and tone-free lets it fill any article layout and preserves low specificity through `:where()` and
  the `y2` cascade layer. Excluding composition roots keeps the raw-element baseline independent of the richer
  blog families.
- **Decided by**: Mirza Merdovic
- **Revisit when**: A consumer needs an article width, tone or per-element variant the single class cannot express,
  or a new block-level HTML element needs a default treatment.
- **Issue**: UI-098
