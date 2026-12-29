# Decisions

The project follows [Coral](https://github.com/throw-if-null/coral), a set of rules for organising code in a
repository. `CORAL.md` records the Coral version (0.8.0) and the scopes the project adopts; `CORAL-CONTRACT.md`
lists every rule in force. An ID in brackets, such as `[ERR-1]`, names a Coral rule.

This file and `docs/decisions/` are the project decision log of Coral's
[*Deciding and escalating*](https://coral.appsandtools.work/guides/deciding-and-escalating) protocol. Each decision
is one file, `docs/decisions/D-NN-<title>.md`, and one row in the table below. A decision file is not edited after it
is merged: a reversed or narrowed decision gets a new file that names the one it changes, and the row of the earlier
decision lists the new one. A new decision takes the next free ID. Read the log after `CORAL-CONTRACT.md` and
`CORAL.md`. A decision recorded here is settled.

D-01 to D-10 decide the native migration planned in
[`docs/framework-independent-migration.md`](docs/framework-independent-migration.md), on the evidence in
[`docs/migration/`](docs/migration/). The backlog is the GitHub Project
[throw-if-null/ui — Native Web Migration](https://github.com/orgs/throw-if-null/projects/7).

| ID | Decision | Date | Refined or superseded by |
|---|---|---|---|
| D-01 | [Public markup, state and event contract](docs/decisions/D-01-public-markup-state-and-event-contract.md) | 2026-11-29 | D-13, D-38, D-39 |
| D-02 | [Browser and accessibility support](docs/decisions/D-02-browser-and-accessibility-support.md) | 2026-11-29 |  |
| D-03 | [Packaging, release boundary and legacy line](docs/decisions/D-03-packaging-release-boundary-and-legacy-line.md) | 2026-11-29 | D-40 |
| D-04 | [Runtime dependency policy](docs/decisions/D-04-runtime-dependency-policy.md) | 2026-11-29 |  |
| D-05 | [Feature parity boundaries](docs/decisions/D-05-feature-parity-boundaries.md) | 2026-11-29 | D-13, D-21 |
| D-06 | [Planning artifacts](docs/decisions/D-06-planning-artifacts.md) | 2026-11-29 |  |
| D-07 | [Error model](docs/decisions/D-07-error-model.md) | 2026-11-29 |  |
| D-08 | [Controller lifecycle and ownership](docs/decisions/D-08-controller-lifecycle-and-ownership.md) | 2026-11-29 |  |
| D-09 | [Documentation and test harness](docs/decisions/D-09-documentation-and-test-harness.md) | 2026-11-29 |  |
| D-10 | [Payload budgets](docs/decisions/D-10-payload-budgets.md) | 2026-11-29 | D-26 |
| D-11 | [Native staging build and error-model API](docs/decisions/D-11-native-staging-build-and-error-model-api.md) | 2026-11-30 | D-25 |
| D-12 | [Legacy baseline harness and visual regression](docs/decisions/D-12-legacy-baseline-harness-and-visual-regression.md) | 2026-11-30 | D-15, D-16 |
| D-13 | [Native selector map, dual-selector CSS and focus model](docs/decisions/D-13-native-selector-map-dual-selector-css-and-focus-model.md) | 2026-12-03 |  |
| D-14 | [Native story harness and native visual regression](docs/decisions/D-14-native-story-harness-and-native-visual-regression.md) | 2026-12-03 |  |
| D-15 | [Visual comparison only for pull requests that change a rendering input](docs/decisions/D-15-visual-comparison-only-for-pull-requests-that-change-a-rendering-input.md) | 2026-12-04 |  |
| D-16 | [Visual comparison required on main](docs/decisions/D-16-visual-comparison-required-on-main.md) | 2026-12-04 | D-37 |
| D-17 | [One file per decision](docs/decisions/D-17-one-file-per-decision.md) | 2026-12-04 |  |
| D-18 | [Native foundations: palette data, ported stories and Tokens page](docs/decisions/D-18-native-foundations-palette-data-ported-stories-and-tokens-page.md) | 2026-12-04 | D-19 |
| D-19 | [Native Button, Input and Label](docs/decisions/D-19-native-button-input-and-label.md) | 2026-12-05 | D-21 |
| D-20 | [Native Toggle](docs/decisions/D-20-native-toggle.md) | 2026-12-05 |  |
| D-21 | [Native Dialog](docs/decisions/D-21-native-dialog.md) | 2026-12-05 |  |
| D-22 | [Verification split between agents, the maintainer and CI](docs/decisions/D-22-verification-split-between-agents-the-maintainer-and-ci.md) | 2026-12-05 | D-37 |
| D-23 | [Local verification and mutation runner](docs/decisions/D-23-local-verification-and-mutation-runner.md) | 2026-12-06 | D-29 |
| D-24 | [Native custom event naming](docs/decisions/D-24-native-custom-event-naming.md) | 2026-12-06 |  |
| D-25 | [Native staging build in the packed tarball](docs/decisions/D-25-native-staging-build-in-the-packed-tarball.md) | 2026-12-06 |  |
| D-26 | [Payload budgets from the vertical slice](docs/decisions/D-26-payload-budgets-from-the-vertical-slice.md) | 2026-12-07 | D-31, D-35 |
| D-27 | [No lifecycle crosscut for the vertical slice](docs/decisions/D-27-no-lifecycle-crosscut-for-the-vertical-slice.md) | 2026-12-07 |  |
| D-28 | [Popup positioning: a local module for the menu, select and tooltip](docs/decisions/D-28-popup-positioning-local-module.md) | 2026-12-09 |  |
| D-29 | [Mutation lists cover the consumer fixtures](docs/decisions/D-29-mutation-lists-cover-the-consumer-fixtures.md) | 2026-12-10 |  |
| D-30 | [The controller lifecycle crosscut](docs/decisions/D-30-the-controller-lifecycle-crosscut.md) | 2026-12-10 |  |
| D-31 | [Controller graph budgets by kind](docs/decisions/D-31-controller-graph-budgets-by-kind.md) | 2026-12-12 | D-32 |
| D-32 | [Popup budget at 4 KB, combined ceiling at 16 KB, peer-referenced](docs/decisions/D-32-popup-budget-at-4-kb-combined-ceiling-at-16-kb-peer-referenced.md) | 2026-12-12 | D-34 |
| D-33 | [Visual comparison tolerates antialiasing jitter, capped at 64 pixels](docs/decisions/D-33-visual-comparison-tolerates-antialiasing-jitter.md) | 2026-12-12 |  |
| D-34 | [Popup tier at 4.5 KB, and Toolbar is a composite controller](docs/decisions/D-34-popup-tier-at-4-5-kb-and-toolbar-composite.md) | 2026-12-13 | D-36, D-43 |
| D-35 | [Stylesheet budget at 6.5 KB](docs/decisions/D-35-stylesheet-budget-at-6-5-kb.md) | 2026-12-14 | D-50 |
| D-36 | [Combined ceiling at 20 KB](docs/decisions/D-36-combined-ceiling-at-20-kb.md) | 2026-12-17 | D-54 |
| D-37 | [Required checks on main, and the scoped admin bypass](docs/decisions/D-37-required-checks-on-main-and-the-scoped-admin-bypass.md) | 2026-12-18 |  |
| D-38 | [Public classes and the `<prefix>__` private marker](docs/decisions/D-38-public-classes-and-the-private-marker.md) | 2026-12-18 |  |
| D-39 | [Retro is the only theme](docs/decisions/D-39-retro-is-the-only-theme.md) | 2026-12-17 | D-45 |
| D-40 | [The package is yesteryear, with the y2- namespace](docs/decisions/D-40-the-package-is-yesteryear-with-the-y2-namespace.md) | 2026-12-18 |  |
| D-41 | [Retain the Baseline 2024 floor and mark every fallback](docs/decisions/D-41-retain-baseline-2024-and-mark-fallbacks.md) | 2026-12-19 |  |
| D-42 | [Controller realm and dynamic DOM mutation contract](docs/decisions/D-42-controller-realm-and-dom-mutation-contract.md) | 2026-12-19 |  |
| D-43 | [Simple tier at 2 KB, composite tier at 5 KB](docs/decisions/D-43-simple-tier-at-2-kb-and-composite-tier-at-5-kb.md) | 2026-12-19 |  |
| D-44 | [Node 22.12 is the minimum](docs/decisions/D-44-node-22-12-is-the-minimum.md) | 2026-12-21 |  |
| D-45 | [A palette is the only color axis](docs/decisions/D-45-a-palette-is-the-only-color-axis.md) | 2026-12-23 | D-46 |
| D-46 | [Eight role palettes and three built-ins](docs/decisions/D-46-eight-role-palettes-and-three-built-ins.md) | 2026-12-23 |  |
| D-47 | [v3.0 release contract and no planned breaking changes](docs/decisions/D-47-v3-release-contract-and-no-planned-breaking-changes.md) | 2026-12-24 |  |
| D-48 | [Article typography contract](docs/decisions/D-48-article-typography-contract.md) | 2026-12-24 |  |
| D-49 | [CodeBlock markup, highlight tokens and copy/wrap contract](docs/decisions/D-49-code-block-markup-highlight-tokens-and-copy-wrap-contract.md) | 2026-12-24 | D-53 |
| D-50 | [Per-family CSS subpath exports and budgets](docs/decisions/D-50-per-family-css-subpath-exports-and-budgets.md) | 2026-12-24 |  |
| D-51 | [Built-in icon set API and licensing](docs/decisions/D-51-built-in-icon-set-api-and-licensing.md) | 2026-12-24 |  |
| D-52 | [Auth UI boundary and recipe deliverables](docs/decisions/D-52-auth-ui-boundary-and-recipe-deliverables.md) | 2026-12-24 |  |
| D-53 | [Adjust code highlight string and function recipes for contrast](docs/decisions/D-53-adjust-code-highlight-string-and-function-recipes-for-contrast.md) | 2026-12-24 |  |
| D-54 | [Raise the combined controller ceiling for the v3 family set](docs/decisions/D-54-raise-the-combined-controller-ceiling-for-the-v3-family-set.md) | 2026-12-26 | D-58 |
| D-55 | [Author the palette roles in OKLCH](docs/decisions/D-55-author-palette-roles-in-oklch.md) | 2026-12-26 |  |
| D-56 | [Popup positioning: side placements for the Popover family](docs/decisions/D-56-popup-positioning-side-placements.md) | 2026-12-29 |  |
| D-57 | [Register controller listeners through the lifecycle door](docs/decisions/D-57-listeners-through-the-lifecycle-door.md) | 2026-12-26 |  |
| D-58 | [Raise the combined controller ceiling to 35 KB](docs/decisions/D-58-raise-the-combined-controller-ceiling-to-35-kb.md) | 2026-12-29 |  |
