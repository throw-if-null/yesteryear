# D-49 CodeBlock markup, highlight tokens and copy/wrap contract

- **Date**: 2026-12-24
- **Decision**: The `code-block` family owns the styled code-block presentation and the small copy/wrap
  controller. Highlighting stays build-time: the consumer's Markdown or HTML pipeline emits spans, and the package adds
  no highlighter, runtime dependency or dark mode. The required features are a styled `<pre>` baseline, copy button,
  language label, optional line numbers, optional filename/title bar, highlighted lines and a line-wrap toggle.
  Diff-line styling is out of scope.
  - **Public markup and classes.** The root is an element with `y2-code-block`. Its public parts are
    `y2-code-block-header`, `y2-code-block-title`, `y2-code-block-language`, `y2-code-block-actions`,
    `y2-code-block-copy`, `y2-code-block-wrap`, `y2-code-block-status`, `y2-code-block-pre`, `y2-code-block-code` and
    `y2-code-block-line`. A minimal block is
    `<div class="y2-code-block"><pre class="y2-code-block-pre"><code class="y2-code-block-code">…</code></pre></div>`.
    The canonical complete markup is:
    ```html
    <div class="y2-code-block" data-y2-line-numbers>
      <div class="y2-code-block-header">
        <span class="y2-code-block-title">example.ts</span>
        <span class="y2-code-block-language">TypeScript</span>
        <div class="y2-code-block-actions">
          <button type="button" class="y2-button y2-code-block-wrap" data-y2-variant="ghost" data-y2-size="sm" aria-pressed="false">Wrap</button>
          <button type="button" class="y2-button y2-code-block-copy" data-y2-variant="ghost" data-y2-size="sm">Copy</button>
          <span class="y2-code-block-status" role="status" aria-live="polite" aria-atomic="true"></span>
        </div>
      </div>
      <pre class="y2-code-block-pre"><code class="y2-code-block-code"><span class="y2-code-block-line"><span data-y2-token="keyword">const</span> x = <span data-y2-token="number">1</span></span>
<span class="y2-code-block-line"><span data-y2-token="keyword">const</span> y = <span data-y2-token="number">2</span></span></code></pre>
    </div>
    ```
    The header, title, language, actions, status and both buttons are optional as a group: omit the header and
    controls for the plain baseline, or include only the parts needed. Line spans are required for line numbers and
    highlighted lines; plain code without line spans uses the raw `pre` baseline. The root carries
    `data-y2-wrap` when wrapping is enabled and `data-y2-line-numbers` to show line numbers; both are boolean
    attributes. Optional chrome is expressed by omitting markup, with no separate hide-chrome attribute.
    `data-y2-highlight` on a `.y2-code-block-line` marks a highlighted line. `data-y2-token` values are
    `keyword`, `string`, `number`, `comment`, `function`, `type` and `punctuation`; unknown values inherit the code
    text color.
  - **CSS presentation.** The root uses `--y2-border-width` in `--y2-color-border`, `--y2-radius`, `--y2-color-surface-raised`
    background with `--y2-color-text`; the header uses `--y2-color-surface` with a bottom border and wraps its parts
    at narrow widths. The pre uses zero margin, `--y2-space-4` padding, `--y2-font-heading`,
    `--y2-font-size-sm`, `line-height: 1.5`, `tab-size: 2`, `white-space: pre` and `overflow-x: auto`. With
    `data-y2-wrap` the pre switches to `white-space: pre-wrap`, `overflow-wrap: anywhere` and keeps a readable
    inline measure; code and line spans inherit the code font. Line spans are block-level. With
    `data-y2-line-numbers`, the code resets a CSS counter and each line gets a `::before` number in
    `--y2-color-text-muted` using `counter-increment` and `content: counter(...) / ""`, right-aligned in a
    non-selectable gutter. Generated line numbers and the title/language header never enter copied text. A
    highlighted line uses `--y2-color-highlight` with `--y2-color-highlight-text` and a 2px inline-start marker in
    `--y2-color-focus`. Syntax spans read only the semantic tokens below; component CSS reads no palette token
    (D-38, D-45, D-46).
  - **Highlight tokens.** `src/tokens/tokens.css` declares these semantic tokens in the `:root, [data-palette]`
    block, derived from the eight palette roles so every built-in and custom palette re-resolves them:
    - `--y2-color-code-keyword`: `color-mix(in oklab, var(--y2-palette-primary) 70%, var(--y2-palette-text))`
    - `--y2-color-code-string`: `color-mix(in oklab, var(--y2-palette-accent) 65%, var(--y2-palette-text))`
    - `--y2-color-code-number`: `color-mix(in oklab, var(--y2-palette-danger) 85%, var(--y2-palette-text))`
    - `--y2-color-code-comment`: `var(--y2-color-text-muted)`; rendered italic by the component
    - `--y2-color-code-function`: `color-mix(in oklab, color-mix(in oklab, var(--y2-palette-primary), var(--y2-palette-accent)) 75%, var(--y2-palette-text))`
    - `--y2-color-code-type`: `color-mix(in oklab, var(--y2-palette-border) 60%, var(--y2-palette-text))`
    - `--y2-color-code-punctuation`: `var(--y2-color-text)`
    Each token must meet WCAG 2.2 AA text contrast (4.5:1) against the code background
    `--y2-color-surface-raised` in `pastel`, `zine` and `vaporwave`; UI-104 adds the tokens, documents them in
    `Tokens.mdx` and adds the contrast coverage. The build pipeline maps its own class names to spans such as
    `<span data-y2-token="keyword">const</span>`; the package requires no highlighter class names and runs no
    highlighter in the browser.
  - **Controller and options.** Export `createCodeBlock(root)` (no options) from `code-block/code-block.ts`, the
    package root and the `./components/code-block` subpath. `root` is an element with `y2-code-block`; the controller
    requires `.y2-code-block-pre > .y2-code-block-code`. It is a simple controller within D-43's 2 KB gzip tier and
    follows `docs/controller-lifecycle.md`, D-08, D-30 and D-42 (same-origin realms, validation before any DOM
    change, one controller per root, idempotent `destroy()` and post-destroy guards).
  - **Copy behavior.** The copy control is a `<button type="button">` named `y2-code-block-copy`; it never submits or
    navigates. Its click copies the exact source text with the realm window's `navigator.clipboard.writeText()`. If
    line spans are present, the source is their text content joined by `"\n"`; otherwise it is the code element's
    exact text content. Highlight token spans contribute their text; line numbers, status, header, title and language
    never contribute. There is no `execCommand` fallback. On success the controller writes `Copied` into the
    `.y2-code-block-status` region; on a missing Clipboard API or a rejected write it writes `Copy failed` without
    throwing or logging. A new copy replaces any pending message and timer; the message clears after 2000 ms using the
    element realm's window timer, and `destroy()` clears the timer and restores the status element's original text.
    The status region must already be in the markup (`role="status"`, `aria-live="polite"`, `aria-atomic="true"`)
    when a copy button is present; a copy whose promise settles after `destroy()` writes nothing. The copy button's
    accessible name is the consumer's text or `aria-label`; the controller does not rename it.
  - **Wrap behavior.** The wrap control is a `<button type="button">` named `y2-code-block-wrap` with
    `aria-pressed="true"` or `"false"`. A click flips `aria-pressed` and adds or removes `data-y2-wrap` on the root.
    The controller dispatches no custom event: the native button click and `aria-pressed` expose the transition, and
    persistence is the app's responsibility. `setWrapped(wrapped)` writes the state programmatically without an
    event and raises `invalid-argument` for a non-boolean. The handle exposes `wrapped: boolean` and `destroy()`; both
    throw `invalid-state` `code-block/destroyed` after destroy. `destroy()` leaves `aria-pressed` and
    `data-y2-wrap` at their current values, clears the copy timer and status text, removes listeners and the
    lifecycle mark.
  - **Errors.** All validation runs before mutation:
    - `invalid-markup` `code-block/not-a-code-block`: `root` is not an element carrying `y2-code-block`.
    - `invalid-markup` `code-block/missing-code`: the required `.y2-code-block-pre > .y2-code-block-code` part is missing.
    - `invalid-markup` `code-block/not-a-button`: a copy or wrap control is not a `<button type="button">`.
    - `invalid-markup` `code-block/missing-status`: a copy button is present without `.y2-code-block-status`.
    - `invalid-markup` `code-block/invalid-pressed`: a wrap button's `aria-pressed` is missing or neither `true` nor
      `false`.
    - `invalid-markup` `yesteryear/unsupported-realm`: the element belongs to an unsupported realm (D-42).
    - `invalid-argument` `code-block/not-a-boolean`: `setWrapped()` gets a non-boolean.
    - `invalid-state` `code-block/already-enhanced`: the root already has a controller.
    - `invalid-state` `code-block/destroyed`: a handle method or property is used after `destroy()`.
  - **Without JavaScript and browser caveats.** A raw `pre` remains visible and scrolls horizontally without the
    controller; line numbers, highlighted lines and initial `data-y2-wrap` are CSS-only. Copy and wrap buttons render
    as normal buttons and do nothing without the controller; consumers may omit them for a no-JS-only page. The
    Clipboard API is secure-context-only, so an insecure page gets the failure feedback rather than a fallback; a
    rejected write also happens when the browser denies clipboard permission. `::before` line numbers use CSS
    counters and the `content: counter(...) / ""` alt-text form in the D-02 floor; the web platform handles the
    disclosure, no runtime highlighter or polyfill is required.
- **Reason**: Build-time highlighting keeps the package free of dependencies and lets the blog's Markdown pipeline
  choose its highlighter while emitting one small, renderer-neutral `data-y2-token` contract. A single semantic token
  set derived from D-46's eight roles works in every palette and custom palette. CSS counters keep line numbers out
  of copied source, and the copy/wrap controller stays a small lifecycle-compliant enhancement over native buttons
  and `pre`.
- **Decided by**: Mirza Merdovic
- **Revisit when**: A highlighter needs a token category the seven tokens cannot map, a consumer needs a runtime
  highlight or copy fallback, or the controller crosses D-43's simple tier.
- **Issue**: UI-099
