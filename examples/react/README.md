# React integration fixture

Consumer-owned example code that integrates the native controllers with React 19. Nothing here is
published or exported by the package: `files` ships only `dist`, and the React adapters of this
folder are example code, not library API. Keeping them outside `src/` is the point — React-specific
code must not enter the native core's module graph
([framework-independent-migration.md](../../docs/framework-independent-migration.md) 5.4, D-03).

## What it proves

The fixture mounts a Toggle and a Dialog whose components create the native controllers after the
DOM commits and destroy them on unmount, under `createRoot` and `StrictMode`:

- **Strict Mode.** A development build invokes every effect as setup, cleanup, setup. The wrapper
  destroys the controller in the cleanup, so the second setup creates a fresh controller on the
  same element instead of raising `invalid-state` `toggle/already-enhanced` (D-08). One click is
  one `y2:toggle-change` event (D-24), not two.
- **Remount and props.** A real unmount and mount (the Remount button changes the component's
  key) starts a fresh controller on a fresh element; the app re-applies its data through
  `setPressed`, which writes `aria-pressed` and dispatches no event. The controller owns the
  interaction state on the element, the app owns the data, and React never rewrites an attribute
  the controller owns.
- **No React in the core.** `src/native.test.mjs` asserts that the `dist/` modules import
  no React, React DOM or Base UI (`native-output-framework-free`), and `src/consumer/pack.test.mjs`
  asserts that the tarball packs exactly those modules. The manifest keeps the React peers of the
  legacy React API by design until cutover (D-03).
- **Observability.** `src/otel.ts` is a consumer-owned OpenTelemetry bridge of the design system's
  events (UI-089): one span per `y2:` transition with `y2.component`, `y2.transition` and one
  `y2.detail.<field>` attribute per detail field, nested through the dispatch context, an error
  span with `y2.category` and `y2.code` for a caught `YesteryearError`, and a toast span carrying
  the `y2.trigger` that announced it. The package imports no OTel module and registers no provider;
  `@opentelemetry/api` and `@opentelemetry/sdk-trace-base` are dev dependencies of the root, and the
  fixture's in-memory exporter is how its test reads the spans. The published page is
  `.storybook-native/Observability.mdx`, with the catalog generated from the declarations.

## How to run it

```sh
npm run build
npx playwright install chromium
npm run test:native
```

`npm run test:native` runs `examples/react/react-fixture.test.mjs` with the package's native
tests. The test builds this folder with Vite in development mode — Strict Mode replays effects
only in a development build — serves the output beside the package's `dist/`, and drives the page
with Playwright. `UI_ENGINES=chromium,firefox,webkit` runs it in each listed engine, as CI does.

To open the app in a browser instead: `npm run build && npx vite` in this folder. The page links
the package stylesheet from `/ui/styles.css`, which the test's server provides; an installed
consumer serves the stylesheet it ships beside its app. Until cutover the native entry is outside
the package's `exports` (D-25), so the fixture's [vite config](vite.config.ts) aliases
`@throw-if-null/yesteryear` to the repo's `dist/index.js`; an installed consumer maps the
same specifier to the package's file.
