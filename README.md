# @throw-if-null/yesteryear

Design tokens, themes and framework-free HTML components for throw-if-null projects. The markup is
plain HTML, the stylesheet styles it, and small controllers add the few interaction patterns HTML
does not provide. No framework is needed to render it.

The theme is `retro`: windows with colored title bars, outlines, hard offset shadows and accent
colors. It uses Space Mono for titles, labels and buttons, and IBM Plex Sans for body text. It has
three color palettes: 80s pastel (the default), Zine and Vaporwave.

The published Storybook at <https://y2.appsandtools.work> shows every component in every palette.

## Install

The package is private and published to GitHub Packages.

1. Add an `.npmrc` to the consuming project:

   ```ini
   @throw-if-null:registry=https://npm.pkg.github.com
   //npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
   ```

2. Set `NODE_AUTH_TOKEN` to a token with the `read:packages` scope:
   - Locally, with the GitHub CLI: `export NODE_AUTH_TOKEN=$(gh auth token)`. If the token lacks the
     scope, run `gh auth refresh -s read:packages` first.
   - In a CI or build service: a classic personal access token with only `read:packages`. GitHub
     Packages does not accept fine-grained tokens for npm.

3. Install the package.

   ```bash
   npm install @throw-if-null/yesteryear
   ```

## Use

Write the markup, link the stylesheet once, and import only the controllers the page needs:

```html
<button type="button" class="y2-button">Save</button>
<button type="button" class="y2-button y2-toggle" aria-pressed="false">Hide sold</button>
<script type="module">
  import { createToggle } from '@throw-if-null/yesteryear/components/toggle'
  createToggle(document.querySelector('.y2-toggle'))
</script>
```

```html
<html data-palette="pastel">
```

- Retro is the package's only theme
  ([D-39](docs/decisions/D-39-retro-is-the-only-theme.md)): its 80s pastel role values are the root
  tokens, and the `data-theme` attribute is gone. Consumers of 1.x that set `data-theme="retro"`
  drop the attribute; `[data-theme="default"]` restores nothing.
- The palette goes on `<html>`, or on any subtree. Overlays stay in the DOM where they are written, so a
  dialog inside a scoped subtree takes that scope.
- The package root exports every controller; `./components/<family>` loads one family's module graph only.
  `retroPalettes` comes from the root.

  | Attribute | Values | Default |
  |---|---|---|
  | `data-palette` | `pastel`, `zine`, `vaporwave` | `pastel` |

  The palette must be on the same element as the root tokens, because the derived palette tokens
  and the `--y2-color-*` tokens resolve their palette values on the element that declares them.

  ```html
  <html data-palette="zine">
  ```

  `retroPalettes` exports the palette values. A palette defines eight role colors, `bg`, `surface`,
  `border`, `muted`, `text`, `primary`, `accent` and `danger`
  ([D-46](docs/decisions/D-46-eight-role-palettes-and-three-built-ins.md)). The remaining palette
  tokens derive from the roles in `src/tokens/tokens.css` with `color-mix(in oklab, ...)`;
  `DERIVED_TOKENS` lists them and the recipe is beside it in `src/palette/palette.ts`. A palette is
  a complete scheme, so a consumer that wants dark surfaces defines its own dark palette and sets
  `data-palette` from `matchMedia('(prefers-color-scheme: dark)')` - the package keeps no storage
  and no dark axis of its own (D-45). The 2.x `data-mode` attribute and its five palette values
  (`teal`, `blue`, `lavender`, `orange`, `brown`) are removed: replace the palette with `pastel`,
  `zine` or `vaporwave` (or omit it for `pastel`) and remove `data-mode`.

  A custom palette is data: the eight role colors as CSS colors, plus the optional `on-primary`
  key for text on `primary` (it defaults to the palette's `text`). The built-ins author it because
  their `text` does not contrast on `primary`: 80s pastel black, Zine and Vaporwave their `bg`.
  `PALETTE_TOKENS` lists the eight roles. Pass a palette at runtime and save it wherever the
  consumer decides.

  ```js
  import { applyPalette, PALETTE_TOKENS, parsePalette, readPalette, serializePalette } from '@throw-if-null/yesteryear'

  // The consumer owns the storage; the package never reads or writes it.
  const saved = localStorage.getItem('my-palette')
  if (saved) applyPalette(document.documentElement, parsePalette(saved))

  // After an editor changes the palette:
  applyPalette(document.documentElement, palette)
  localStorage.setItem('my-palette', serializePalette(readPalette(document.documentElement)))
  ```

  A palette with a custom `on-primary` passes it as the same object's optional key:
  `{ ...roles, 'on-primary': '#ffffff' }`. `applyPalette` raises a `YesteryearError`
  (`invalid-argument`, `palette/not-an-object`, `palette/missing-token`, `palette/invalid-color`,
  `palette/unknown-token`, `palette/invalid-json`) for an incomplete palette, and leaves the element
  unchanged.
- Importing the JS loads no CSS. Only an explicit stylesheet import does: the complete `styles.css` or the selective files below.
- Selective CSS: `@throw-if-null/yesteryear/styles/foundations.css` carries the tokens, derived and
  semantic mappings, the palettes and the font faces — Space Mono (400, 700) and IBM Plex Sans
  (400, 600), whose woff/woff2 files and SIL Open Font License texts the build ships in
  `dist/fonts/`; load it once before any family stylesheet.
  `@throw-if-null/yesteryear/styles/window-chrome.css` carries the shared `y2-chrome`, title bar,
  overlay and backdrop rules; load it when the markup uses `y2-chrome`, `y2-chrome-titlebar` or
  `y2-chrome-title`. Each `@throw-if-null/yesteryear/components/<family>/style.css` carries one
  family's rules only — one export for each of the 40 families (alert, alert-dialog, article,
  avatar, badge, breadcrumb, button, checkbox, code-block, cover-image, dialog, docked-panel, dropdown-menu, empty-state,
  figure, file-upload, form-field, icon, input, label, markdown-editor, overline, password-input,
  popover, progress, radio-group, scroll-area, select, separator, sheet, skeleton, slider, spinner, tag-input, text,
  textarea, toast, toggle, toggle-group, toolbar, tooltip, window). Selective files are standalone,
  reference the packaged fonts relatively as `../fonts/<file>` and work from any non-root mount
  ([D-50](docs/decisions/D-50-per-family-css-subpath-exports-and-budgets.md)). A new family adds its
  own `./components/<family>/style.css` export.
- Two runnable consumer fixtures live under `examples/`: the HTMX fragment lifecycle
  (`examples/htmx/`) and a React Strict Mode integration (`examples/react/`), each with its own
  adapter and README. `npm run build`, then `npm run test:native`, runs their tests.
- [`docs/migration/guide.md`](docs/migration/guide.md) maps every 0.7 export to its native
  replacement, and shows the patterns roach uses before and after.

### Cascade layers and Tailwind

All package CSS is in the cascade layer `y2`. Unlayered CSS in the consuming project overrides it.
A project that also uses layers must declare `y2` before the layer that should win. With Tailwind
v4, put this first in the main stylesheet so that utility classes override component styles:

```css
@layer theme, base, y2, components, utilities;
@import "tailwindcss";
@import "@throw-if-null/yesteryear/styles.css";
```

The same order applies to selective imports: declare `y2` before the layer that should win, then
import foundations before any family stylesheet. Every selective file starts with `@layer y2;` and
wraps its rules in `@layer y2 { … }`. The complete `./styles.css` remains the one-import path and
needs no selective setup.

```css
@layer theme, base, y2, components, utilities;
@import "tailwindcss";
@import "@throw-if-null/yesteryear/styles/foundations.css";
@import "@throw-if-null/yesteryear/styles/window-chrome.css";
@import "@throw-if-null/yesteryear/components/button/style.css";
```

## Tokens and themes

Tokens are CSS custom properties with the `--y2-` prefix, in two layers:

- **Palette** (`--y2-palette-*`): the eight role colors a palette defines and the tokens derived
  from them.
- **Semantic** (`--y2-color-*`, `--y2-border-width`, `--y2-radius*`, `--y2-shadow*`, `--y2-font-*`,
  `--y2-space-*`, `--y2-control-height*`, `--y2-icon-size`, `--y2-duration`, `--y2-z-*`): what
  components read. Components never read a palette value.

Retro is the only theme ([D-39](docs/decisions/D-39-retro-is-the-only-theme.md)): its 80s pastel
role values are the root tokens, and the palettes override them
([D-46](docs/decisions/D-46-eight-role-palettes-and-three-built-ins.md)). A palette defines only
the eight roles; `src/tokens/tokens.css` derives the other palette tokens with
`color-mix(in oklab, ...)` and maps them to the semantic tokens. In every palette, text meets WCAG
AA contrast (4.5:1), and outlines and focus rings meet 3:1. A consuming project can adjust the
theme by overriding semantic tokens in its own CSS. Storybook's "Foundations/Tokens" page lists
the tokens, and "Foundations/Palettes" shows every palette.

The palette roles are authored in OKLCH ([D-55](docs/decisions/D-55-author-palette-roles-in-oklch.md)):
`tokens.css` and `retro.css` declare each role as `oklch(L C H)`. The resolved colors are
byte-identical to the previous hex authoring, so consumers see no visual change; only the
serialization of the internal `--y2-palette-*` custom properties moves to oklch. Palette token
names are internal ([D-38](docs/decisions/D-38-public-classes-and-the-private-marker.md)); the
exported palette API keeps its hex strings.

## Components

The markup-only families need no JavaScript: `Alert`, `Avatar`, `Button`, `Input`, `InputGroup`, `Label`, `Textarea`,
`Badge`, `Breadcrumb`, `Card`, `Checkbox`, `Progress`, `RadioGroup`, `Separator`, `Text`, `Overline`, `Article`, `Callout`, `Window`, `ScrollArea`, `Icon`, `Figure`, `CoverImage`, `EmptyState`, `FormField`, `Spinner`, `SiteFooter`, `Tag`, `SiteHeader`, `Pagination` and `Skeleton`. The others have a controller:
`Dialog`, `AlertDialog`, `Sheet`, `CodeBlock`, `DockedPanel`, `DropdownMenu`, `FileUpload`, `PasswordInput`, `Select`, `Slider`,
`TagInput`, `Toast`, `Toggle`, `ToggleGroup`, `Toolbar`, `Tooltip` and `MarkdownEditor`.

- Dialogs and sheets are `<dialog>` elements with the window chrome; `createDialog`, `createAlertDialog`
  and `createSheet` open them from their `commandfor` trigger and close them on a backdrop click.
- Menus and selects are popovers; `createDropdownMenu` and `createSelect` add the keyboard navigation,
  focus management, positioning and state that the browser does not.
- `createSlider` keeps a range's filled track at its live value in the engines without a live
  filled-track pseudo-element; the range itself needs no script.
- `createToastManager` creates the viewport and toasts; `createToggle`, `createToggleGroup`,
  `createToolbar` and `createTooltip` own one interaction each.
- DockedPanel's `createDockedPanel` turns Escape inside the panel into a `y2:docked-panel-close-request`.

Each family's page in the Storybook documents its markup, attributes, keyboard, no-JS behavior,
controller and browser caveats. [`docs/migration/guide.md`](docs/migration/guide.md) maps the 0.7 React
exports to this markup.

## Contract

- The public API is the exports of `src/index.ts`, the `./components/<family>` JavaScript subpaths,
  the selective CSS exports (`@throw-if-null/yesteryear/styles.css`, `./styles/foundations.css`,
  `./styles/window-chrome.css` and `./components/<family>/style.css`), the semantic token names, and
  the `data-palette` values. The documented
  `y2-*` classes, configuration attributes and custom properties — the ones each component page's
  Classes and attributes table lists — are public too: changing one afterwards is a deliberate
  contract revision, with a changeset and a migration note. Undocumented classes, internal custom
  properties and keyframe names carry the `y2-__` marker and may change in any release; palette token
  names are internal
  ([D-38](docs/decisions/D-38-public-classes-and-the-private-marker.md)).
- Versions follow semver.
- A controller validates its element, markup and options and raises a `YesteryearError` with a `category` and a
  `code` ([D-07](docs/decisions/D-07-error-model.md)). The consumer renders the error; the library
  never does.
- Trust: the consumer supplies the markup, and the controllers validate what they are given. The
  library renders nothing, makes no network requests, reads no environment or storage, and keeps no
  module-level state.

## Development

```bash
npm ci
npx playwright install chromium   # browser for the story tests and the native tests
npm run storybook                 # the Storybook, http://localhost:6007
npm test                          # every story as a browser test, with accessibility checks
npm run lint
npm run typecheck
npm run build                     # dist/index.js, dist/index.d.ts, dist/styles.css, dist/styles/, dist/components/*/style.css, dist/fonts/
npm run test:native               # the native tests of the built package; run the build first
npm run test:pack                 # the packed package: a clean fixture installs the npm pack tarball and drives it
                                  # in a browser, probes every subpath and builds React in production; run the build first
UI_ENGINES=chromium,firefox,webkit npm run test:native   # the browser tests in three engines, as CI runs them;
                                  # needs npx playwright install firefox webkit
npm run test:native -- --test-shard=1/4   # one shard of the native suite, as a CI matrix job runs it
npm test -- --shard=1/2            # one shard of the story suite (Vitest --shard)
npm run test:deploy               # the deploy script against an HTTP stub
npm run test:visual               # screenshot comparison; skipped unless CI or UI_VISUAL=1 is set
npm run verify                    # the steps of CI's verification jobs, in this checkout (see "Verify locally")
npm run test:mutations -- <component|fixture-folder>   # shows that each test fails when the behavior it checks breaks
npm run test:mutations -- <component> --all            # ignores the cache and runs every entry
npm run test:mutations -- <component> --concurrency 4  # entries at once (default: half the cores, at most 4)
npm run test:mutations -- <component> --manifest <path> # another manifest file than .cache/mutations.json
npm run test:scripts              # the tests of scripts/
npm run arch-check                # the architecture rules ESLint cannot express: import layering, index entries and CSS token discipline
npm run measure                   # the gzip -9 payload of the built package against the D-50, D-43 and D-58 budgets; run the build first
npm run measure -- --check        # the same, failing when a scenario is over its budget (CI runs this)
npm run measure -- --update       # records the current numbers as the approved baseline of D-10's warning
```

The payload numbers are a conservative sum of **separately gzipped modules**: each module is
compressed alone and the sizes are added, so the figure overstates a real network payload, which
compresses one response much better. The combined figure counts each shared module once. A
controller's graph includes the crosscuts it imports. `--check` enforces the hard ceilings of D-50,
D-43 and D-58: the complete stylesheet 16 KB, foundations 3 KB, window chrome 1.5 KB and each
family stylesheet 2 KB, a simple controller 2 KB, a composite or popup one 5 KB, and the combined
set 35 KB. Beside it, the command compares every row with the approved baseline in
`scripts/measure-baseline.json` and warns, without failing, when a row grew by more than both
5 % and 0.5 KB (D-10). A new controller is discovered from the package's `./components/*`
JavaScript exports; its tier is declared in `scripts/measure.mjs`, and measurement fails until it
is. A family stylesheet is discovered from its `./components/<family>/style.css` export.

- [`docs/maintenance.md`](docs/maintenance.md): the legacy 0.7 line, and the browser and dependency
  review cadence.
- [`CONTRIBUTING.md`](CONTRIBUTING.md): the checklist for a native component change.
- The cross-family consumer proofs live in `testing/` and drive the fixture pages served from
  `/ui/`: `css-only.html` (every family without a controller), `lifecycle.html` (the stress
  fixture), `nested.html` (overlays), and the recipe fixtures `blog-auth.html`,
  `blog-account.html` and `blog-editor.html`. UI-106 adds `blog-reading.html` in the parallel
  integration PR; it will need one line here when it lands.

### Verify locally

`npm run verify` runs the steps of CI's verification jobs in `.github/workflows/ci.yml`, in the same order, in
your checkout: the `checks` job (lint, typecheck, the tests of `scripts/`, the documentation check, the architecture
check, build, the size budgets, the packed consumer tests, the deploy tests and the Storybook build), then the
`native` engine matrix and the `stories` suite once each, unsharded (`CI` splits them into shards with
`node --test --test-shard` and Vitest `--shard`). It does not run `npm ci`, so install first. It stops at the first
failing step and ends with one line per step: passed, failed or not run. Run it before you merge a branch. CI stays
the gate on GitHub ([D-16](docs/decisions/D-16-visual-comparison-required-on-main.md),
[D-22](docs/decisions/D-22-verification-split-between-agents-the-maintainer-and-ci.md)). `scripts/verify.mjs` lists
the steps. `verify` itself and `npm run test:scripts`, which CI runs, fail if the list differs from `ci.yml`.

CI also runs the `node` matrix job: the packed import and declaration probes on Node 22 and 24, the supported
lines (D-44). `verify` runs them once, on the Node of your checkout, and does not reproduce the matrix.

What differs from CI:

- **Browsers.** The browser step checks that Playwright's browsers are installed and tells you how to
  install them (`npx playwright install chromium firefox webkit`). It installs nothing, and it does
  not install system libraries (CI's `--with-deps`). Chromium must be installed. A missing Firefox or
  WebKit is a note in the summary, and its tests do not run.
- **Engines.** The native tests run in each engine that starts on your machine. Playwright's WebKit
  needs Ubuntu libraries (`libicu74`, `libjpeg-turbo8`) that Fedora does not have. If WebKit does not
  start, `verify` runs the native tests in Playwright's container image with Podman,
  `mcr.microsoft.com/playwright:v<version>-noble`, where `<version>` is the `playwright` version in
  `package-lock.json`. Pull the image once (`podman pull <image>`, 2.6 GB). Without Podman or the
  image, WebKit is not run, and the summary says so. A pull request is not ready until CI has run it.
- **Screenshots are not compared.** Font rendering differs between machines, so baselines come only
  from CI. The native screenshot comparison, run in the Playwright container with `UI_VISUAL=1`, did
  not match the baselines: 41 of 297 screenshots differed by a few hundred pixels. `verify` therefore
  skips both comparisons. The Visual workflow does them
  ([Visual regression](#visual-regression)).

### Mutation tests

`npm run test:mutations -- <component|fixture-folder>` shows that a component's or fixture's tests fail
when the behavior they check breaks. Run it after you add or change an assertion, and before you merge a
branch that changes them. It reads the named component's `src/components/<component>/<name>.mutations.json`, or, for
a fixture folder under `examples/`, the folder's `*.mutations.json`. Each entry changes one place in the source
(CSS or TypeScript), runs the one test that must notice, and expects it to fail. The command prints a
table with one row per entry, `killed` (the test failed) or `SURVIVED` (it passed, so the test does not
check that behavior), and exits non-zero if any entry survived, its `find` text did not occur exactly
once, its build failed or its test did not run. `--only <id>` runs one entry.

A run that ends green writes `.cache/mutations.json` (ignored by git): one fingerprint per entry,
over the source file it changes, its edits, the test that must notice and that test's file. The next
run reports an entry whose fingerprint is unchanged as `cached` and skips it, so a second run of the
same tree takes seconds; a changed file, test or edit runs again. A red run writes no manifest, so a
survivor runs again next time. `--all` ignores the manifest and runs every entry, and `--manifest
<path>` uses another file. Entries run in parallel workers (`--concurrency <n>`, default half the
cores and at most 4), each in its own copy of the tree; the table and each entry's line stay in list
order whatever order the entries finish in.

```json
{
  "tests": {
    "ghost": { "runner": "story-native", "file": "src/components/toggle/Toggle.stories.ts", "name": "Ghost" },
    "event": { "runner": "node", "file": "src/components/toggle/toggle.test.mjs", "name": "^event: a click writes" }
  },
  "mutations": [
    {
      "id": "press-event-twice",
      "criterion": "toggle-press",
      "file": "src/components/toggle/toggle.ts",
      "find": "text that occurs once in the file",
      "replace": "its replacement",
      "test": "ghost"
    }
  ]
}
```

- `runner` is `story-native` (a story, project `storybook`) or `node` (a `*.test.mjs` file). `name`
  is the story's Vitest test name, such as `Secondary Pressed`, or for `node` a regular expression
  that matches the test name.
- An entry with `edits` (a list of `find` and `replace`) makes several changes to the one file.
- A `node` test reads `dist/`, so the runner rebuilds `dist/styles.css` for a `.css` change and
  `dist/` for any other change before it runs the test.
- Every entry runs in a temporary copy of the working tree (tracked and untracked files that git
  does not ignore, with `node_modules` linked), one copy per worker, so the working tree itself is
  never written, and an interrupted run leaves nothing in it. The runner removes the copies when it
  ends, and on SIGINT, SIGTERM or SIGHUP. Each distinct test also runs once without a change: a test
  that fails or runs no test there cannot show that a change kills it. The Toggle list,
  `src/components/toggle/toggle.mutations.json`, is an example.
- The argument names a component folder under `src/` or a fixture folder under `examples/`;
  `npm run test:mutations -- examples/htmx` runs `examples/htmx/htmx.mutations.json`.
- The pack list of `testing/` runs behind `UI_PACK=1`, which `npm run test:pack` sets:
  `UI_PACK=1 npm run test:mutations -- consumer`.

### Stories and documentation

`.storybook-native/` is the Storybook, built with `@storybook/html-vite`
([D-09](docs/decisions/D-09-documentation-and-test-harness.md)). It loads the `*.stories.ts` files in
`src/` and in `.storybook-native/`, and the MDX pages in `.storybook-native/`. It has a palette
toolbar that sets `data-palette` on `<html>`, and it fails a story on an
accessibility violation anywhere in `<body>`.

- `npm test` runs every story in the Vitest project `storybook`.
- CI builds the Storybook, and the deploy serves it at <https://y2.appsandtools.work>.
- `.storybook-native/ThemeToolbar.stories.ts` tests the theme toolbar.
- `.storybook-native/<Component>.mdx` is the documentation page of a family, from the template in
  [`docs/native-contract.md`](docs/native-contract.md).
- The "Foundations/Tokens" page, `.storybook-native/Tokens.mdx`, renders `src/tokens/TokensContent.mdx`.
- The "Behavior" page, `.storybook-native/Behavior.mdx`, is the behavior catalog generated by
  `scripts/behavior-catalog.mjs`: every criterion name, grouped by family and tier.
- The "Auth recipes" page, `.storybook-native/AuthRecipes.mdx`, documents the auth recipe pack
  (sign-in, sign-up, magic link, OAuth, passkeys, forgot/reset password, session states).
- The "Editor recipes" page, `.storybook-native/EditorRecipes.mdx`, documents the editor workflow recipe pack
  (post metadata, save/autosave status, publish/unpublish).
- The "Account recipes" page, `.storybook-native/AccountRecipes.mdx`, documents the account chrome recipe pack
  (user/account menu, sign-out control/confirmation).
- The "Post list recipes" page, `.storybook-native/PostListRecipes.mdx`, documents the blog post list recipe
  pack (PostCard vertical/horizontal, PostList single column and responsive grid).
- The "Search recipes" page, `.storybook-native/SearchRecipes.mdx`, documents the blog search recipe pack
  (search field variants, results, loading, no-results and error states).

### Visual regression

The Visual workflow compares the screenshots of every story state, rendered without its play function,
with the baselines in `native-visual/__screenshots__/`, using `npm run test:visual`.

It compares on every push to `main`, and on every pull request that changes a file the screenshots
depend on: the package sources and stories, the Storybook configuration, the visual tests and
baselines, a Vite, Vitest or TypeScript configuration, `package.json`, `package-lock.json` or the
workflow itself (`RENDERING_INPUTS` in `.github/workflows/visual.yml`). Any other pull request passes
"Visual / compare" without a comparison
([D-15](docs/decisions/D-15-visual-comparison-only-for-pull-requests-that-change-a-rendering-input.md)).
Branch protection on `main` requires both CI's `check` and "Visual / compare" to pass, each scoped to
its purpose: `check` gates the behavior of every pull request, "Visual / compare" gates the rendering
of the pull requests D-15 scopes it to
([D-37](docs/decisions/D-37-required-checks-on-main-and-the-scoped-admin-bypass.md)).

Each screenshot is taken in each of the three retro palettes, at 800×600. Font
rendering differs between machines, so baselines come only from CI. A screenshot with any mismatched
pixel fails, and so does a screenshot without a baseline. A failed comparison uploads the
`visual-diffs` artifact with the reference, actual and diff images, and the screenshots that have no
baseline. Until the first baselines are merged, the workflow skips the set with a notice. Locally,
`npm run test:visual` with `UI_VISUAL=1` compares against the CI baselines and writes none.

To update the baselines, for a new story or state or an intended visual change, run the Visual
workflow manually on the branch (Actions → Visual → Run workflow). It renders every screenshot in CI
and opens a pull request with them against that branch. Review the images and merge it. GitHub runs no
checks on that pull request, because `GITHUB_TOKEN` opened it, so it never reports the required
checks. The maintainer merges it with the documented bypass of
[D-37](docs/decisions/D-37-required-checks-on-main-and-the-scoped-admin-bypass.md), the same one the
"Version packages" pull request uses (see [Release](#release)).

### Deployment

Three systems share the deployment of the Storybook site:

| System | Owns |
|---|---|
| Proton Pass | Secrets, in the vault `tin`, folder `ui` |
| GitHub | Code, environment variables, image builds and deploys |
| Coolify Cloud | The UpCloud server, the Caddy proxy, TLS, and the app `tin-y2` |

`deploy/.env.production` holds the deploy settings and is committed. A secret in it is a `pass://`
reference, which `pass-cli run` replaces with the value from Proton Pass when the command starts. A
reference names the vault, the item title and the field. It cannot name a folder, so item titles
must be unique in the vault: with two matching titles, Proton Pass uses one of them without an error.

A pull request that changes the image or its inputs (`IMAGE_INPUTS` in `.github/workflows/ci.yml`:
the deploy files that build and serve the image, the image test, everything `storybook-static` is
built from, and the workflow) builds the image and runs `deploy/image.test.mjs` in CI, with no
production secrets and no push to GHCR, so the image no longer builds for the first time only on
`main`.

On every push to `main`, after CI's `check` job passes and this commit's "Visual / compare" has
concluded successfully — the `deploy` job waits for that conclusion, and never builds or pushes an
image for a failing comparison — the CI workflow's `deploy` job:

1. Writes the commit hash to `storybook-static/version.txt` and builds the image
   `ghcr.io/throw-if-null/ui-storybook` from `deploy/Dockerfile`, from the `storybook-static`
   artifact.
2. Runs `deploy/image.test.mjs` against the image.
3. Logs in to Proton Pass and checks that the secrets resolve, before anything is pushed.
4. Pushes the image as `sha-<commit hash>`. Image tags are never moved.
5. Runs `deploy/deploy.sh`, which sets the Coolify app's image tag to `sha-<commit hash>`, asks
   Coolify to deploy it, and waits until the site's `/version.txt` serves the commit hash.

The app's image tag in Coolify always names the deployed build. The deploy sets it, so a tag edited
by hand in Coolify lasts until the next deploy.

To deploy from a machine that is logged in to `pass-cli`, pass a commit whose image is in GHCR:

```bash
pass-cli run --env-file deploy/.env.production -- deploy/deploy.sh <commit hash>
```

To deploy an earlier build, run the Rollback workflow with its full commit hash. It checks that
`sha-<commit hash>` exists in GHCR, then runs the same script. The next push to `main` deploys the
new commit again.

| Secret | Stored in | Scope |
|---|---|---|
| Coolify API token | Proton Pass item `coolify` (folder `ui`), field `ui_deploy_token` | `deploy` and `write` permissions, app `tin-y2` only |
| Proton Pass token `gh-actions-ui` | GitHub secret `PASS_CLI_PAT` | Viewer on the vault `tin` |

GHCR pushes use the workflow's `GITHUB_TOKEN`. Coolify pulls the image with the registry credentials
configured on the server.

One-time setup, for a new server or app:

1. DNS: an `A` record from `y2.appsandtools.work` to the server's IP address, DNS only, so that
   Coolify's Caddy obtains the certificate.
2. Coolify: a Docker Image application with the image `ghcr.io/throw-if-null/ui-storybook`, any
   tag (the first deploy replaces it), exposed port 80 and the domain
   `https://y2.appsandtools.work`. Its UUID goes in `deploy/.env.production`. The server needs
   registry credentials for `ghcr.io`.
3. Coolify: an API token with the `deploy` and `write` permissions, limited to the app. `write`
   lets the deploy set the image tag. Store it in the field `ui_deploy_token` of the Proton Pass
   item `coolify` in the folder `ui`.
4. Proton Pass: a token for GitHub with read access to the vault. A grant on a single item fails
   with `Error decrypting item key` (pass-cli 2.7.1), so the token can read every item in
   `tin`:

   ```bash
   pass-cli personal-access-token create --name gh-actions-ui --expiration 1y
   pass-cli personal-access-token access grant --personal-access-token-name gh-actions-ui \
     --vault-name tin --role viewer
   ```

5. GitHub: store that token with `gh secret set PASS_CLI_PAT`.

Both tokens expire after one year:

- Coolify API token: create a new one with the same scope, and replace the `ui_deploy_token` field
  of the Proton Pass item.
- Proton Pass token: `pass-cli personal-access-token renew --personal-access-token-name gh-actions-ui --expiration 1y`
  issues a new token and invalidates the old one. Store it with `gh secret set PASS_CLI_PAT`.

### Release

1. Add a changeset to each PR that changes the public contract or the styles: `npx changeset`.
2. After the PR is merged, the Release workflow opens or updates the "Version packages" PR.
3. Merging that PR publishes the new version to GitHub Packages.

The Release workflow runs on the push to `main` and first waits for that exact commit's required
checks, `check` and "Visual / compare", to conclude successfully
([D-37](docs/decisions/D-37-required-checks-on-main-and-the-scoped-admin-bypass.md)): a commit whose
checks fail or never finish opens no version pull request and publishes nothing.

The Release workflow opens PRs with `GITHUB_TOKEN`. The repository setting "Allow GitHub Actions to
create and approve pull requests" must be on. GitHub does not run workflows on PRs that
`GITHUB_TOKEN` opens, so CI does not run on the "Version packages" PR, and the required checks never
report on it. The maintainer merges it through the documented bypass of
[D-37](docs/decisions/D-37-required-checks-on-main-and-the-scoped-admin-bypass.md): lift the admin
enforcement, merge, restore it. The same bypass merges the visual-baseline pull requests (see
[Visual regression](#visual-regression)).

```bash
gh api -X DELETE repos/throw-if-null/ui/branches/main/protection/enforce_admins
# ... merge the "Version packages" pull request ...
gh api -X POST repos/throw-if-null/ui/branches/main/protection/enforce_admins
```

#### Legacy 0.x fixes

Once `main` releases 1.x, a 0.x fix ships from the branch `legacy/0.x` under the dist-tag `legacy`
([D-03](docs/decisions/D-03-packaging-release-boundary-and-legacy-line.md)). Publishing under `legacy`
leaves `latest` on 1.x. A consumer that pins `^0.7.0` gets the fix through its version range. The
Release workflow runs only on pushes to `main`, so a maintainer versions and publishes the fix by
hand. While `main` releases 0.x, a 0.x fix follows the steps above.

1. Cut `legacy/0.x` from the last 0.x tag. Later fixes reuse the branch.

   ```bash
   git fetch origin --tags
   git switch -c legacy/0.x "$(git tag --list 'v0.*' --sort=-v:refname | head -n 1)"
   git push -u origin legacy/0.x
   ```

2. Make the fix on a branch from `legacy/0.x`, add a patch changeset with `npx changeset`, and open
   the PR against the legacy branch: `gh pr create --base legacy/0.x`. CI checks the PR.

3. After the PR is merged, version the package on `legacy/0.x`. `changeset version` raises the
   version in `package.json` and writes `CHANGELOG.md`; `npm install --package-lock-only` copies the
   version into `package-lock.json`.

   ```bash
   git switch legacy/0.x
   git pull
   npx changeset version
   npm install --package-lock-only --ignore-scripts
   git commit -am "Version packages"
   git push
   ```

4. Check the package. The output ends with the registry `https://npm.pkg.github.com`, the tag
   `legacy` and the new version.

   ```bash
   npm ci
   npm run build
   npm publish --dry-run --tag legacy
   ```

5. Only after the maintainer approves the release, publish it and push the git tag that
   `changeset publish` creates. Publishing needs a token with the `write:packages` scope. npm reads
   it from `NODE_AUTH_TOKEN` through the `.npmrc` lines from [Install](#install), placed in the user
   `~/.npmrc`.

   ```bash
   gh auth refresh -s write:packages
   export NODE_AUTH_TOKEN=$(gh auth token)
   npm run release -- --tag legacy
   git push origin "v$(node -p "require('./package.json').version")"
   ```

   `npm run release` builds the package and runs `changeset publish`. Without `--tag legacy`,
   Changesets publishes under `latest`, and `latest` moves from 1.x to the 0.x fix.

6. Check the dist-tags with `npm view @throw-if-null/yesteryear dist-tags`: `latest` names the 1.x version
   and `legacy` the new 0.x version.
