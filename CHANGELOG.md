# @throw-if-null/ui

## 3.4.0

### Minor Changes

- ab8e8f7: Document and polish `<input type="date">` under the `y2-input` class: the Input page
  covers the date type, its ISO value and validation contract and the engine picker, and
  the calendar-picker indicator takes the pointer cursor.

## 3.3.0

### Minor Changes

- 6e663ac: Add the `combobox` family: a filterable text input with an accessible listbox.
- 53cb26c: Add the `popover` family: a generic anchored popover with CSS and a controller.

## 3.2.0

### Minor Changes

- 5b3389d: Add the CSS-only `breadcrumb` family: an accessible hierarchical trail using `nav > ol`, with CSS-drawn separators and current-page state.
- fef65d0: Add the CSS-only `y2-callout` family: note/tip/warning/danger callouts with an optional icon, title
  and free body content for use inside `y2-article`, plus its `./components/callout/style.css` export.
- cad1344: Add the CSS-only `y2-card` family: a retro surface container with media, body, header, title and footer slots, horizontal/vertical layouts, and whole-card link and stretched-link patterns, plus its `./components/card/style.css` export.
- 7ed95a1: Add the CSS-only `empty-state` family: a centered empty, no-results or error state with optional icon, title, description and action slot.
- fad5b51: Add the CSS-only `pagination` family: accessible previous/next and numbered page navigation with current page, disabled steps as text, ellipsis and responsive wrapping.
- 3dcaf2f: Add the CSS-only `site-footer` family: footer landmark with brand/copyright, link columns and an optional newsletter/action slot.
- 64c0eba: Add the CSS-only `y2-site-header` family: a blog header bar with brand, primary navigation (including current-page state) and an actions area, plus its `./components/site-header/style.css` export.
- f917200: Add the CSS-only `y2-skeleton` family: loading placeholder blocks, lines, avatar and media shapes with a shimmer animation that stops under `prefers-reduced-motion`, forced-colors support, and its `./components/skeleton/style.css` export.
- 6b749c2: Add the `table-of-contents` family: CSS for a nested in-page TOC and an optional controller (`createTableOfContents`) that highlights the active section as the reader scrolls.
- ba1c862: Add the CSS-only `y2-tag` family: an interactive tag chip for filtering/navigation links and buttons, plus the `y2-tag-list` wrapping layout, with selected/current state hooks, and its `./components/tag/style.css` export.

## 3.1.1

### Patch Changes

- 38956b4: The heading font token drops the inert `y2-monospace` family: no face ever registered that name, so the observable fallback stays the system monospace.
- 8520a3b: The sheet's title bar now sits on the anchored edge with the close button inside it. The browser's own `<dialog>` padding previously inset the title bar from the edge and left the close button riding above it, and padded every section a second time.

## 3.1.0

### Minor Changes

- f0d6638: Add the CSS-only `y2-alert` family: info/success/warning/danger banners with an optional icon slot, title, description and actions, plus live-region guidance and its `./components/alert/style.css` export.
- cace742: Add the CSS-only `y2-article` article typography family per D-48, its `./components/article/style.css` export, and the composition exclusion for `y2-code-block`/`y2-figure`/`y2-callout`.
- 5b87ef2: Add the CSS-only `y2-avatar` family: image and initials avatars with `sm`/`md`/`lg` sizes, the accessible-naming rules, and its `./components/avatar/style.css` export.
- 8aa7118: Add the CSS-only `y2-checkbox` family: a styled native checkbox with checked/indeterminate rim and dash, disabled, invalid and focus states, the forced-colors native fallback, and its `./components/checkbox/style.css` export.
- 4bb4bb0: Add the `code-block` family per D-49: the styled code block with build-time highlight tokens, line
  numbers, highlighted lines, wrap toggle and copy controller with status feedback; the new
  `createCodeBlock` export and the `./components/code-block` JS subpath; the
  `./components/code-block/style.css` export.
- e044cb4: Add the CSS-only `y2-cover-image` family: hero and thumbnail cover crops with `--y2-cover-image-focal-point` and `--y2-cover-image-ratio`, optional caption and credit, plus its `./components/cover-image/style.css` export.
- c9dfb4a: Add the CSS-only `y2-figure` family: responsive `<picture>`/`<img>`, caption and credit, the `--y2-figure-focal-point` focal point and the `frame` variant, plus its `./components/figure/style.css` export.
- 4af7a32: Add the file-upload family: pick/drop image upload control with preview, progress and error states, alt and caption fields.
- 842fc04: Add the CSS-only `y2-field` family: label/hint/error layout with ARIA wiring, the required marker, the invalid accent and the fieldset/legend group recipe; its `./components/form-field/style.css` export; and new danger-contrast coverage in the palette story.
- e355778: Add the semantic syntax-highlight tokens `--y2-color-code-keyword`, `--y2-color-code-string`,
  `--y2-color-code-number`, `--y2-color-code-comment`, `--y2-color-code-function`,
  `--y2-color-code-type` and `--y2-color-code-punctuation`. They derive from the eight palette roles
  in every built-in and custom palette and meet WCAG AA text contrast on the code surface (D-49,
  D-53).
- 850a7a7: Add the built-in icon set (D-51): the CSS-only `y2-icon` family and its `./components/icon/style.css`
  export, plus 29 originally-authored inline SVG icons documented as copyable markup on the Icon page.
  ---
- 4930f69: Add the markdown editor family.
- 234359c: Add the password-input family: a password field with a show/hide toggle controller.
- 01174da: The CSS-only `y2-progress` family: a styled native progress bar with a determinate fill, an animated indeterminate stripe with a reduced-motion static fallback, a forced-colors native fallback, and its `./components/progress/style.css` export.
- d8dee24: Add the CSS-only `y2-radio-group` family: styled native radios grouped by `<fieldset>`/`<legend>`, with vertical/horizontal orientation, checked/disabled/invalid/focus states, the forced-colors native fallback, and its `./components/radio-group/style.css` export.
- eb25f15: The package now publishes selective CSS exports beside the complete `./styles.css`: a shared
  `./styles/foundations.css` with the tokens, palettes and font faces, a shared
  `./styles/window-chrome.css`, and `./components/<family>/style.css` for every component family
  (D-50). Each selective file is standalone, minified and wrapped in the cascade layer `y2`, and
  foundations references the packaged fonts relatively as `../fonts/<file>` so the files work from
  any non-root mount. Load foundations first, window chrome when the markup uses the shared chrome
  classes, then only the families the page uses. The complete stylesheet remains the one-import
  path; its gzip budget is raised to 16 KB, with 3 KB for foundations, 1.5 KB for window chrome and
  2 KB per family stylesheet.
- a8cce07: Add the CSS-only `y2-spinner` family: a currentColor half-ring arc spinner sized by `--y2-icon-size`, with a `prefers-reduced-motion` static fallback, accessible-naming rules, and a `./components/spinner/style.css` export.
- 723045c: Add the tag input family (UI-119).

### Patch Changes

- fb5ed39: Author the palette roles in OKLCH (D-55): the authored palette-role notation moves from hex to `oklch(L C H)` in `tokens.css` and `retro.css`. All resolved colors are byte-identical to before (canvas-probed, N/N). Consumers reading the internal `--y2-palette-*` custom properties see oklch serialization instead of hex; palette token names are internal per D-38, so this is transparency, not contract. Exported palette API data keeps its hex strings.

## 3.0.0

### Major Changes

- a9030be: A palette now defines eight role colors (`bg`, `surface`, `border`, `muted`, `text`, `primary`,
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
- aeffee9: `data-mode` and the `ColorMode` export are removed: a palette is the only color axis, and a palette
  is a complete scheme (D-45). A consumer that used `data-mode="dark"` supplies its own dark palette.
  Custom palettes can be applied at runtime with the new `applyPalette`, `readPalette`,
  `serializePalette` and `parsePalette` exports; the package stores nothing, so the consumer decides
  where a serialized palette lives.

## 2.2.0

### Minor Changes

- 7107b87: The package requires Node 22.12 or newer. Node 20 reached end of life in April 2026 and is no
  longer supported (`DECISIONS.md` D-44). Node 22 (maintenance LTS until April 2027) and Node 24
  (active LTS) are tested in CI.

## 2.1.0

### Minor Changes

- 0eb070b: Controllers now accept elements from any same-origin document or shadow root and use that element's own document and window for listeners, geometry, active-element tracking, focus return and positioning; a document whose window is inaccessible or missing raises `invalid-markup` `yesteryear/unsupported-realm` (D-42). After creation, changing children, labels, selected values or disabled states requires `destroy()` and a new `create*` call, except DropdownMenu's items, which remain dynamic.

## 2.0.0

### Major Changes

- e5b5bdc: Retro is the package's only theme (D-39): its teal light-mode values are now the root semantic tokens, and the `data-theme` attribute leaves the public contract — no theme attribute exists and no `[data-theme="default"]` restore exists, so the stylesheet reads no theme attribute at all. The `data-palette` (`teal`, `blue`, `lavender`, `orange`, `brown`) and `data-mode` (`light`, `dark`) axes keep their names, values and defaults, and `retroPalettes`, `RetroPalette` and `ColorMode` are unchanged. Pages that rendered `data-theme="retro"` render identically with the attribute dropped.
  
  **Migration:** remove `data-theme` from your markup — a page that set `data-theme="retro"` (with any palette and mode) renders pixel-identical without it, and a page that relied on the default theme now renders retro. `[data-theme="default"]` no longer restores a second theme inside a subtree; scope color with `data-palette` and `data-mode` on the subtree element instead.
- b9461d7: The package renames to `@throw-if-null/yesteryear` and the shipped namespace becomes `y2-` (D-40): classes are `y2-*`, custom properties `--y2-*`, the cascade layer is `y2`, custom events are `y2:*` with their TypeScript declarations, private-only selectors carry `y2-__*`, and the error export is the full word `YesteryearError` with the categories and codes unchanged. The documented configuration attributes take the prefix in the same break: `data-variant`, `data-size`, `data-tone`, `data-side`, `data-type` and `data-value` become `data-y2-variant`, `data-y2-size`, `data-y2-tone`, `data-y2-side`, `data-y2-type` and `data-y2-value`.
  
  **Migration:** the guide's "The y2- namespace" table maps every name mechanically — classes, tokens, layer, events, error names, attributes and import specifiers. `data-palette` and `data-mode` are unchanged, the `./components/*` subpaths keep their shape, and `styles.css` keeps its filename. The old `@throw-if-null/ui` name keeps serving the legacy 0.7 React line and will carry a deprecation pointer to this package.

### Minor Changes

- 87d1b13: `createSlider` keeps the filled part of a `ui-slider` range's track at its live value in the engines that have no live filled-track pseudo-element, writing the inline `--ui-slider-sync` custom property on every `input` event; the handle's `sync()` moves the fill after a value changed in script or by a form reset. The stylesheet no longer derives the fill from the `value` attribute with typed `attr()`, which the D-02 support floor engines do not parse and which went stale after keyboard or pointer interaction: Firefox paints its native live fill through `::-moz-range-progress` without any script, and an explicit `--ui-slider-fill` still takes the fill over on every engine. The entry exports `createSlider`, and the `./components/slider` subpath loads its module graph.

### Patch Changes

- d4b17a9: The public class contract is now explicit (D-38): the `ui-*` classes, configuration attributes and custom properties each component page documents are public; undocumented selectors carry the `ui-__` marker and may change in any release; palette token names are internal. The stylesheet's internal selectors are marked on landing — the hidden form input the select controller writes becomes `ui-__select-input`, the docked panel's keyframes become `ui-__docked-panel-in-left/right`, and the slider's internal gradient custom property becomes `--ui-__slider-gradient`. No documented hook changed, and a build-level test now protects every documented hook against the built stylesheet in both directions.
- 3a85fd9: A toast added to a manager with `limit: 0` no longer runs a hidden timer: the manager started the new toast's timeout even though the limit held it, so a toast that was never shown removed itself when its timeout elapsed. A held toast's timer now starts only when the toast is shown, as documented; at `limit: 0` a held toast stays live and hidden until it is closed explicitly or the manager is destroyed.
- ac37511: A Toolbar item with a native `disabled` attribute is now skipped by the roving focus: the arrow keys step over it in both directions and around the wrap, Home and End go to the first and last item without the attribute, and it never holds the tab stop. The source documentation previously promised that such an item stays focusable, which a disabled button cannot be. An item with `aria-disabled="true"` keeps its behavior: it joins the roving focus, can hold the tab stop, and the controller cancels its activation.

## 1.0.0

### Major Changes

- fd8a165: The package is framework-free HTML, CSS and controllers. The React components, their prop types and the React and Base UI dependencies are removed; `src/index.ts` exports the controllers, and the `./components/*` subpaths load one family's module graph. `@throw-if-null/ui/styles.css` keeps its path, and the 0.7 React line stays available from the `legacy` dist-tag.

## 0.7.9

### Patch Changes

- 07c6cfa: The native DockedPanel gains its close-request controller: Escape with focus inside the panel dispatches
  `ui:docked-panel-close-request` with `detail: { reason: 'escape' }`, and an Escape a nested popup already
  handled (its keydown is default-prevented) dispatches nothing. The consumer performs the close. No stylesheet
  rule changes; the emitted native modules do.
- bd0c0cb: Select: form participation for the custom tier and a styled native `<select class="ui-select">` tier.
- 87e045e: Add the native Toolbar controller (`createToolbar`), its stylesheet pairing, and native story.

## 0.7.8

### Patch Changes

- aba54e1: The AlertDialog migration (UI-030) adds the native `<dialog>` rules beside the Base UI popup rules in
  `alert-dialog.css`: the dialog's position and closed-state hiding, its entry transition through
  `@starting-style`, its exit transition behind `@supports (overlay: auto)` (D-05), and the scroll lock
  behind an open modal dialog. Every rule styles only the native markup and reads semantic tokens; the
  legacy rendering is unchanged. The backdrop keeps the shared `dialog.ui-chrome::backdrop` of
  `window-chrome.css`.
- 2b0d642: The native DropdownMenu controller owns the radio items (`UI-032.2`): a `<button role="menuitemradio">`
  with a `value` and an initial `aria-checked` is managed like the other items, and activating it makes it
  its group's only checked item — the group is the item's nearest `role="group"` ancestor inside the menu,
  or the menu. Because the checked state is state the controller owns and the platform has no event for it,
  the controller dispatches `ui:dropdown-menu-change` on the menu after it applied the state, with
  `detail: { value }`, the checked value (D-01, D-24 — the existing `change` transition; the event and its
  detail shape are proposed in the pull request). The handle exposes that state as `value`, and a new
  `closeOnClick` option (default `true`, the legacy behavior) keeps the menu open on activation when set to
  `false`. The stylesheet shows the always-present radio dot only inside an item with
  `aria-checked="true"`. The emitted native modules change — the menu module grows — and no legacy rule
  does.
- 854a2ad: The package stylesheet styles the native select: the trigger, the option highlight paired with
  Base UI's `[data-highlighted]` as `:focus` (D-13), the disabled option paired with
  `[aria-disabled="true"]`, the always-present selection indicator shown only inside the option with
  `aria-selected="true"`, the placeholder value matched with `:has()` on the `ui-select-root`
  wrapper, and the popup-only popover rules, which the legacy markup never matches. The native
  select consumes the `src/positioning/` crosscut unchanged (D-28). The emitted native modules
  change: the new `select.js` controller joins the graphs of `createSelect`, alongside the shared
  `positioning.js`, `controller-lifecycle.js` and `ui-error.js`.
- 482ee4b: Sheet migrates to the native markup (UI-031): a full-height modal `<dialog class="ui-chrome
  ui-sheet" data-side>` styled at its side. The new `createSheet` controller (D-21's model, with the
  sheet's own mark and error codes) opens the sheet from its `show-modal` trigger buttons and closes
  it on a backdrop click; Escape, focus, inertness, the scroll lock and the `method="dialog"` close
  button stay native. `sheet.css` gains native-only rules for the `<dialog>`: the browser's modal
  centering and size limits give way to the side anchoring and full height, the entry slide runs from
  `@starting-style` and the exit slide where the browser supports `overlay`, the page behind an open
  modal sheet does not scroll, and `prefers-reduced-motion: reduce` turns the slide-in off. Every new
  rule matches only the native markup, so the legacy rendering is unchanged.
- 84fde6f: The native Toast manager announces every toast through a live region it creates with the viewport:
  a polite `status` region, and an assertive `alert` region for a `priority: 'high'` toast (D-05).
  A region persists and its content is replaced, so a screen reader announces the newest message and
  never re-reads an older one, and the manager never moves focus. The regions are visually hidden
  (the new `.ui-toast-announce` class in the stylesheet); the viewport, the toasts and the legacy
  rendering are unchanged. The manager also removes the regions in `destroy()`.
- 0d866a9: The native Toast and DropdownMenu controllers consume the `src/controller-lifecycle/` crosscut
  (D-30) like the other controllers do: the mark, the already-enhanced check, the listener group,
  the idempotent `destroy()` and the destroyed guard are the crosscut's, and each controller passes
  its cleanup through the crosscut's `onDestroy` hook. The codes stay; the two lifecycle messages
  become the crosscut's generated wording, which `ui-error.ts` allows in any release. The emitted
  native modules change — the two controller modules shrink and `controller-lifecycle.js` joins
  their graphs — and no stylesheet rule does.
- 4b10a5e: The native Tooltip controller lands (UI-033): `createTooltip` shows a `<div popover="manual"
  role="tooltip">` while the pointer hovers or the keyboard focus rests on a trigger `<button
  aria-describedby="…">`, with the hover and focus timing, Escape, the persistence while the pointer
  is over the tooltip (WCAG 1.4.13) and the positioning of the `src/positioning/` crosscut, consumed
  unchanged (D-28). `createTooltipGroup` is the caller-created timing scope that replaces
  `TooltipProvider`'s shared `delay` (D-08: no module state). The controller consumes the
  `src/controller-lifecycle/` crosscut (D-30), dispatches no `ui:` event (D-24), and adds no markup
  while the tooltip is closed. `tooltip.css` gains the native popover rules beside the legacy
  selectors, which keep the legacy rendering unchanged. The emitted modules change: `tooltip.js`
  joins `dist/native/` and its graph carries `positioning.js` and `controller-lifecycle.js`.

## 0.7.7

### Patch Changes

- d5746d5: The package stylesheet styles the native dropdown menu: the menu is the popover itself, positioned
  by the new `src/positioning/` crosscut (D-28) with the `--available-height`, `--anchor-width` and
  `--transform-origin` custom properties and the `data-side`/`data-align` attributes the CSS reads.
  The menu enters with `@starting-style` and leaves with `overlay` and `allow-discrete` where the
  browser supports them. The item highlight rule pairs the native `:focus` with Base UI's
  `[data-highlighted]` and the disabled rule pairs the native `:disabled` with `[data-disabled]`,
  each native selector first and the legacy selector after it, both with the same specificity, which
  the DOM capture pairs exactly; the legacy rendering is unchanged. The popover-only rules
  (`position: fixed`, the item reset for the real `<button>` items) key on `[popover]`, which the
  legacy markup never matches.
- 4bbd89e: The package stylesheet styles the native toast manager: the viewport it creates or the caller
  supplies is a `<div class="ui-toast-viewport" role="region" aria-label="Notifications"
  tabindex="0">`, and each toast it creates is the window chrome with the title, a ghost icon-sm
  Close button and the description, with `data-type="error"` giving the title bar the danger colors.
  A toast the manager holds over the limit or closes gets `hidden`, from which it fades out while
  `display` waits for the transition (the close works without the transition where the browser does
  not keep the element rendered); a newly shown toast fades in from `@starting-style`, and
  `prefers-reduced-motion: reduce` turns the exit transition off. Every new rule matches only the
  native markup, so the legacy rendering is unchanged. Swipe dismissal, `data-limited` and the F6
  shortcut stay with the legacy markup (D-05); the live-region announcements are UI-039.2.
- 47186c7: The native ToggleGroup controller makes the toggles of a group share one value: a `<button
  class="ui-button ui-toggle">` with `aria-pressed` and a non-empty `value` inside an element with
  `role="group"` joins the group, pressing one releases the others, the `multiple: true` option keeps
  several pressed, and `aria-disabled="true"` on the group disables every toggle. The controller owns
  the toggles' `aria-pressed`, their one roving tab stop and the `disabled` it applies, and reports
  the value in `ui:toggle-group-change` on the group. The lifecycle skeleton the three controllers
  share (the mark, the already-enhanced check, the listener group, the idempotent destroy and the
  destroyed guard) moves into the new `src/controller-lifecycle/` crosscut, so the emitted native
  modules change and no stylesheet rule does.

## 0.7.6

### Patch Changes

- dcd6cad: The native ScrollArea markup is one `<div class="ui-scroll-area">` that scrolls itself: it gains
  `overflow: auto`, `overscroll-behavior: contain`, `scrollbar-width: thin` and a scrollbar thumb in
  the border color. Every legacy ScrollArea root contains a viewport, so no legacy markup matches the
  new rule and `ScrollArea` renders as before; its focus-ring rule now also lists the native scroll
  element, which the legacy markup never matches.
- 9f0e41e: The package stylesheet styles the native single-thumb slider: `<input type="range" class="ui-slider">`
  with `min`, `max`, `step` and `value`, the browser's keyboard and disabled behavior, and the engine
  pseudo-elements for the track and the thumb. The filled part of the track is a gradient sized by
  `--ui-slider-fill`, which the stylesheet derives from the value, min and max attributes where the
  browser parses typed `attr()`; a consumer sets `--ui-slider-fill` to keep the fill with a value that
  changes. The disabled rule lists the native `:disabled` first and keeps Base UI's
  `[data-disabled]` on the control after it, which the DOM capture pairs exactly, so the legacy
  rendering is unchanged. The multi-thumb slider stays with Base UI until UI-036.

## 0.7.5

### Patch Changes

- c6a9587: The horizontal style of `.ui-separator` also applies to `:not([aria-orientation="vertical"])` and its vertical
  style to `[aria-orientation="vertical"]`, not only to Base UI's `data-orientation`. An `<hr class="ui-separator">`
  gets its default margin reset. `Separator` renders as before: Base UI sets `data-orientation` together with
  `aria-orientation`.

## 0.7.4

### Patch Changes

- 12fff74: The published tarball now includes the native staging build (`dist/native/`), outside the `exports`
  map, for the packed-consumer trial of the framework-free API. It is not part of the public contract
  until 1.0.0.

## 0.7.3

### Patch Changes

- 40970d3: The stylesheet styles a native modal `<dialog class="ui-chrome ui-dialog">`: it keeps the dialog's position and size, hides it while it is closed, fades it and its `::backdrop` in when it opens and, where the browser supports `overlay`, out when it closes. The backdrop is `--ui-color-overlay`, and the page behind an open modal `ui-dialog` does not scroll. The new rules match only a `<dialog>` element, so `Dialog` renders as before.

## 0.7.2

### Patch Changes

- af81b2e: The disabled style of `.ui-button` also applies to `:disabled` and `aria-disabled="true"`, not only to Base UI's `data-disabled`. `.ui-button` has no text decoration, so a link styled as a button is not underlined. A file input that is a direct child of a `.ui-button` is visually hidden and stays focusable, and the `.ui-button` shows the focus ring while the input has keyboard focus. `Button` renders as before: Base UI sets `data-disabled` together with `disabled` or `aria-disabled="true"`.

## 0.7.1

### Patch Changes

- 5b562ab: The pressed style of `.ui-toggle` also applies to `aria-pressed="true"`, not only to Base UI's `data-pressed`. `Toggle` renders as before: Base UI sets both attributes together.

## 0.7.0

### Minor Changes

- 220f447: Add `ToastProvider` and `createToastManager`: toasts in the bottom-right corner, shown as small windows with a close button. `type: 'error'` colors the title bar with the danger color. Add the `--ui-z-toast` token.

## 0.6.0

### Minor Changes

- 5f540f4: - Add `Toolbar` and `ToolbarButton`: a framed row of controls with arrow-key focus.
  - Add `showIcon` to `SelectTrigger`. `false` hides the chevron.
  - Add the `--ui-color-divider` and `--ui-font-weight-semibold` tokens.
  - `DockedPanel` has a plain header in the page's colors, at title bar height, and the raised surface as its background.
  - `Separator` and the menu and select separators are 1px lines in `--ui-color-divider`, lighter than outlines.
  - `Label` uses the body font, semibold.
  - Ghost buttons take the text color of what they sit on.

## 0.5.0

### Minor Changes

- 53be773: Add `DockedPanel`, a non-modal panel attached to the left or right edge of its parent. It has a title bar with an optional close button, takes the parent's height, and scrolls its body. Escape inside the panel closes it.

### Patch Changes

- 53be773: Close buttons and other ghost buttons on a title bar take the title bar's text color. The close buttons of `Dialog` and `Sheet` also take its hover and focus colors. Before, they used the page text color, which fails contrast on the retro title bars.

## 0.4.0

### Minor Changes

- 56527f3: Add color palettes and a dark mode to the retro theme.
  
  - `data-palette` selects `teal` (the default), `blue`, `lavender`, `orange` or `brown`.
  - `data-mode` selects `light` (the default) or `dark`.
  - Put both attributes on the same element as `data-theme`.
  - `retroPalettes` exports the palette values. `RetroPalette` and `ColorMode` are their types.
  - In every palette and mode, text meets WCAG AA contrast (4.5:1), and outlines and focus rings meet 3:1.
  
  `InputGroup`'s icon cell uses the surface color and muted text instead of the accent color.

## 0.3.0

### Minor Changes

- ae20527: Add `Text` (body text with `size` and `tone`) and `Overline` (small uppercase label in the heading font).

## 0.2.0

### Minor Changes

- f144a2d: Make the retro theme easier on the eyes, and add Select, Toggle and ToggleGroup.
  
  - Retro palette: grey-green surfaces, teal title bars, dark slate text and outlines instead of near-black, orange kept as the accent, lighter shadows.
  - Retro body text uses IBM Plex Sans (bundled, OFL). Titles, labels and buttons keep Space Mono.
  - New semantic tokens `--ui-color-titlebar-hover` and `--ui-color-titlebar-focus`. Inside a title bar, `--ui-color-surface-hover` and `--ui-color-focus` take these values.
  - New components: `Select` (`SelectTrigger`, `SelectValue`, `SelectContent`, `SelectItem`, `SelectSeparator`), `Toggle`, `ToggleGroup`.

## 0.1.0

### Minor Changes

- 7b24cb5: Add the design system's first release:
  
  - Design tokens as CSS custom properties, in a palette layer and a semantic layer.
  - The default theme, and the `retro` light theme (`data-theme="retro"`): peach and cream surfaces, orange title bars, ink outlines, hard offset shadows, Space Mono.
  - Components on Base UI: AlertDialog, Badge, Button, Dialog, DropdownMenu, Input, InputGroup, Label, ScrollArea, Separator, Sheet, Slider, Textarea, Tooltip, Window.
