# D-51 Built-in icon set API and licensing

- **Date**: 2026-12-24
- **Decision**: Yesteryear ships a built-in icon set as CSS plus canonical, copyable inline SVG markup. The `icon`
  family is CSS-only: it has one public class, `y2-icon`, no controller, no JavaScript module or export, and no
  runtime dependency. Consumers copy the icon SVG from the `Icon` documentation page into their HTML, as they copy
  every other component's markup; there is no root or subpath JavaScript import for icons.
  - **Files and paths.** The family lives at `src/components/icon/`: `icon.css`, `storybook/Icon.stories.ts` and
    `storybook/Icon.mdx`, with `test/icon.mutations.json` for its CSS assertions. It has no `icon.ts`, no entry in
    `src/index.ts`, and no `./components/icon` JavaScript export. Its stylesheet is registered in `src/styles.css`
    and exported as `./components/icon/style.css` per D-50. Because D-50 distinguishes CSS family subpaths from
    JavaScript controller subpaths, `docs-check` requires the standard component page sections for `Icon.mdx` but no
    `## Controller` section; the page states that icons have no controller. The CSS-only consumer proof adds an icon
    example to `testing/data/css-only.html`, its root to `CSS_ONLY_ROOTS` in `testing/consumer.test.mjs`, and a
    mutation entry to `testing/consumer.mutations.json`.
  - **Public class, sizing and color.** The only public selector is `.y2-icon` on the `<svg>`. It sets
    `display: inline-block`, `inline-size` and `block-size` to `var(--y2-icon-size)`, `flex-shrink: 0` and
    `vertical-align: middle`. It sets no `color`, `fill`, `stroke`, background or border. The existing
    `--y2-icon-size` token (1rem) is the default; a consumer can set `--y2-icon-size` on the icon or an ancestor for
    a larger decorative icon. There is no `data-y2-size` modifier in the initial API: control contexts reuse their
    existing sizes (Button `icon`/`icon-sm`, InputGroup, Toggle, Toolbar and the other families' existing `svg`
    rules). All icons draw with `currentColor`, so they inherit text color in every palette and forced-colors mode;
    component CSS reads no palette token.
  - **Markup convention and public attributes.** Line icons use a `0 0 24 24` viewBox, `fill="none"`,
    `stroke="currentColor"`, `stroke-width="2"`, `stroke-linecap="round"` and `stroke-linejoin="round"`, and are
    authored inside a safe inset so they align optically at the default size. Provider marks use the same viewBox
    with `fill="currentColor"` and no stroke. The canonical decorative call is:
    ```html
    <svg class="y2-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
      <path d="…"></path>
    </svg>
    ```
    The markup carries no required `data-y2-icon` name attribute, id or CSS hooks; the icon name is its heading and
    anchor on the `Icon` page. `<svg>` is styled by `.y2-icon`; `aria-hidden` and `<title>` are consumer-owned as
    below. Public attributes documented on the page are `class="y2-icon"`, `aria-hidden="true"`,
    `focusable="false"`, and for a standalone informative icon `role="img"` with `aria-label` or `aria-labelledby`
    pointing at an SVG `<title>` id.
  - **Accessibility.** Decorative icons and icons inside a control that already has an accessible name carry
    `aria-hidden="true"` and no `<title>`. A standalone informative icon carries `role="img"` and either
    `aria-label` or `aria-labelledby` to a `<title>`; a `<title>` alone is not relied on as its accessible name.
    Icon-only controls (Button/Toggle `icon` or `icon-sm`, toolbars, close buttons) get `aria-label` or visible
    text on the control, with `aria-hidden="true"` on the SVG; tooltip descriptions stay on `aria-describedby`.
    Inside InputGroup the icon wrapper is decorative (`aria-hidden="true"` on the wrapper) because the input has its
    own label. Icons add no CSS-generated content, roles or focus stops; keyboard behavior is the containing
    control's. In forced-colors mode the SVG follows `currentColor`; no `forced-color-adjust` is set.
  - **Initial icon set.** The set contains these 29 kebab-case names: `check`, `close` (the x mark), `copy`, `link`,
    `image`, `bold`, `italic`, `heading`, `quote`, `code`, `list`, `list-ordered`, `eye`, `eye-off`, `upload`,
    `menu`, `search`, `chevron-up`, `chevron-down`, `chevron-left`, `chevron-right`, `calendar`, `tag`, `user`,
    `log-out`, `mail`, `key`, `github` and `google`. Names describe the icon's role, use lowercase kebab-case, put
    direction in a suffix (`chevron-*`) and reserve provider names for the OAuth marks. New icons are added in
    follow-up issues with the same naming rule and a copyable snippet on `Icon.mdx`.
  - **Origin and licensing.** Every icon's path data is authored originally for this repository and may be
    redistributed under the package's own terms; no path data is copied from a third-party icon set, so there is no
    extra license file or attribution and no runtime dependency. `github` and `google` are simplified monochrome
    provider marks used only as nominative identifiers in OAuth sign-in entry points with visible provider text or
    an accessible provider name; the marks remain trademarks of their owners and consumers remain responsible for
    following the providers' brand guidelines and not using them as generic icons. No multicolor or exact official
    brand artwork is included. The package adds no icon font, external sprite, CSS mask or network request.
  - **Bundle and architecture consequences.** Icons contribute only `icon.css` to the complete stylesheet and the
    per-family `./components/icon/style.css` budget of D-50; there is no JavaScript graph, tree-shaking step or
    controller-tier measurement. `scripts/architecture-check.mjs` sees the family only through its CSS, which reads
    the semantic `--y2-icon-size` token, and `scripts/docs-check.mjs` sees a component page without a JavaScript
    subpath. Stories show every icon at default and inherited-color contexts, inside Button/InputGroup/Toolbar and in
    a standalone named example, pass the accessibility check and include copyable markup in `Icon.mdx`.
- **Reason**: The design system's contract is plain HTML that the consumer writes and CSS that styles it; shipping
  icon path data as JavaScript constants or React-like helpers would add a JS API and bundling surface for static
  markup. Copyable inline SVG keeps the package dependency-free, tree-shaking irrelevant, and accessible naming on
  the control that owns the action. Original simple geometry avoids third-party icon license obligations while
  documenting the trademark limits of provider marks.
- **Decided by**: Mirza Merdovic
- **Revisit when**: Consumers need a JavaScript rendering helper or sprite lookup, a required icon cannot be
  expressed by the documented line/filled convention, or an official provider brand policy requires different
  artwork or attribution.
- **Issue**: UI-101
