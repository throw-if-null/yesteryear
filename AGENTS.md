# AGENTS.md

## Project overview

`@throw-if-null/yesteryear` is a design system package: CSS design tokens, themes and framework-free HTML
components. The markup is plain HTML, the stylesheet styles it, and small controllers add the few
interaction patterns HTML does not provide. `README.md` describes the public contract and how
consumers install and use the package.

Layout:

- `src/index.ts`: the public export list, the entry of the package. `npm run build` writes it to
  `dist/`, one module per source module. Its modules are the `.ts` files it imports: no JSX, no
  React or Base UI, and relative imports end in `.js`. The `*.test.mjs` files beside them test
  `dist/` with `node --test`. Every controller follows `docs/controller-lifecycle.md`.
  `docs/native-contract.md` holds the markup contract and the template of a family's documentation.
- `src/yesteryear-error/`: the crosscut `YesteryearError`, the error model (`DECISIONS.md` D-07).
- `src/realm/`: the crosscut that resolves and validates the document and window of the element a
  controller controls, so a controller works in a same-origin iframe or shadow root and rejects any
  other realm (`DECISIONS.md` D-42).
- `src/controller-lifecycle/`, `src/positioning/`: internal crosscuts. The lifecycle owns the
  one-controller mark, the listener group, the destroyed guard and idempotent `destroy()`; the
  positioning module places popups for the menu, select and tooltip.
- `src/styles.css`: the package stylesheet. It imports every CSS file into the cascade layer `y2`.
- `src/tokens/`: palette and semantic tokens with the root values of the one theme.
- `src/themes/`: the palette overrides of the one theme, under `[data-palette=…]`.
- `src/components/<component>/`: one folder per family: `<name>.css`, `<Name>.stories.ts`, its `storybook/<Component>.mdx` page and, when the family
  needs behavior HTML does not provide, `<name>.ts` with its controller, `*.test.mjs` and its consumer page (`<name>.html`, `<name>-consumer.test.mjs`).
- `src/window-chrome/`: the frame, title bar and overlay styles that every window-like family shares.
- `testing/`: the cross-family consumer proofs (UI-018, UI-040): `consumer-support.mjs`, the
  shared server that serves the fixture pages and `dist/` from the non-root mount `/ui/`, the
  fixture pages that span families in `data/` (`css-only.html` holds every family without a
  controller, `lifecycle.html` the stress, `nested.html` the overlays), their tests in
  `consumer.test.mjs`, and the packed-consumer trial in `pack.test.mjs`, with the mutation lists
  beside them. A family's own page and consumer test sit in its folder
  (`test/<family>.html`, `test/<family>-consumer.test.mjs`). `npm run build` first;
  `pack.test.mjs` runs behind `UI_PACK=1`, which `npm run test:pack` sets.
- `examples/`: the consumer fixtures outside the package (UI-041, UI-042): the HTMX fragment
  lifecycle and the React integration. Each owns its adapter, its `README.md` and the test
  `npm run test:native` runs; `npm run build` first. The adapters are consumer-owned example code,
  not library API: the package core imports neither HTMX nor React.
- `deploy/`: the Storybook image and the Coolify deploy script, outside the package. README's
  "Deployment" section describes the flow.
- `.storybook-native/`: the Storybook configuration (`@storybook/html-vite`, `DECISIONS.md` D-09)
  with the theme toolbar and the accessibility check; a component's MDX page sits in its family
  folder, and only the non-component pages (Tokens, Observability, Behavior) stay here. README's "Stories and
  documentation" section describes it.
- `scripts/`: `verify.mjs`, `measure.mjs` and `test-mutations.mjs`, plain Node, with
  `scripts.test.mjs`. README's "Verify locally", "Mutation tests" and "Development" describe them.
- `native-visual/`: the screenshots of every story, outside the package. README's "Visual
  regression" section describes how to refresh them.
- `docs/`: the contract (`native-contract.md`, `controller-lifecycle.md`), the plan
  (`framework-independent-migration.md`), the migration evidence (`migration/`) and the decision
  log (`decisions/`, indexed by `DECISIONS.md`).

Rules for this package:

- Component CSS reads only semantic tokens, never `--y2-palette-*`. A new visual property that
  palettes or modes must control becomes a semantic token in `src/tokens/tokens.css` and in every
  palette and mode.
- Component CSS keys on native and ARIA state (`[aria-pressed="true"]`, `:disabled`, `[open]`,
  `:popover-open`), never on a state hook of a framework that no longer renders the markup.
- A new component gets its own folder. Register its CSS in `src/styles.css` and its exports in
  `src/index.ts`.
- A story imports only from `../index` and uses no React or Base UI. A story is the component's
  test: give interactive behavior a `play` function. Every story must pass the accessibility check.
- Every workflow sets `defaults.run.shell` to `bash --noprofile --norc -euo pipefail {0}`, so a
  `run` step stops at the first failing command, failing pipe stage or unset variable. GitHub's
  implicit `bash -e` ignores a failure on the left of a pipe.
- Every export in `src/index.ts` and every `./components/*` subpath is semver contract. A PR that
  changes the contract or the styles adds a changeset (`npx changeset`).
- An agent runs only the checks of the code it changed: lint, typecheck, build, and the story and
  `*.test.mjs` tests of the component it changed (`DECISIONS.md` D-22). CI runs the full suite and the
  screenshot comparison, and branch protection requires both `check` and `compare` to pass, each
  scoped to its purpose (`DECISIONS.md` D-37). A pull request that adds or changes a controller also runs
  `npm run measure -- --check` and reports its graph's size against the D-34 budgets. For each new
  or changed assertion, add an entry to the component's or fixture's mutation list
  (`src/components/<component>/<name>.mutations.json`, or `<fixture>/*.mutations.json` for a fixture folder under
  `examples/`) and run `npm run test:mutations -- <component|fixture-folder>`. The pack list of
  `testing/` runs behind `UI_PACK=1`, which `npm run test:pack` sets. Do not break and restore
  code by hand. README's "Mutation tests" describes the format.

Commands: `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:deploy`, `npm run build`,
`npm run test:native`, `npm run test:pack`, `npm run storybook`, `npm run test:visual`,
`npm run verify`, `npm run test:mutations`, `npm run test:scripts`, `npm run measure`,
`npm run measure -- --check`. `npm run verify` is for the maintainer: it runs CI's `check` job.
`npm test` and `npm run test:native` need Playwright's Chromium: `npx playwright install chromium`.
`npm run test:native` and `npm run test:pack` need `npm run build` first.

## Coral

Load `CORAL-CONTRACT.md` before you change code. It holds every `[auto]` and `[review]` Coral
rule that applies to this project, plus the project's accepted exceptions and extensions. It is
generated. Do not edit it.

Read `DECISIONS.md` before you change code. It indexes the project's decisions, one file each in
`docs/decisions/`. A decision recorded there is settled: apply it and cite its ID in the commit
message.

Load https://coral.appsandtools.work/guides/deciding-and-escalating before you change code. It is
the protocol for which decisions are yours, which you verify first, and which a human makes. It
defines no rule.

Load the behavioral verification protocol,
<https://coral.appsandtools.work/guides/behavioral-verification>, before you write or change a
test. It states how an acceptance criterion is written and how expected behavior changes. It
defines no rule.

Load the haddock `doc-maintenance` skill,
<https://raw.githubusercontent.com/throw-if-null/haddock/v0.5.0/skills/doc-maintenance/SKILL.md>,
before you change code or documentation. It is the procedure for code comments and
documentation. It defines no rule.

Load `docs/agent-guidelines.md` before you change code. It holds the working rules for agents in
this repository, each distilled from a recorded failure: the classes-table styling contract, the
authority over budgets and ceilings, boundary assertions, the value-identity probes, and the
parallel-lane integration recipe.

When you change code, follow the contract and the two protocols above where they differ from this
file, from your global instructions, or from the patterns in the existing code.
