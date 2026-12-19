# Maintenance

`@throw-if-null/ui` 1.0.0 is the current line. The 0.7 React line is legacy.

## The 0.7 legacy line

- **No new features.** 0.7.x receives none. The native API is the product.
- **No support window is promised.** roach, the only consumer, keeps using the version it has
  until it migrates to the native API; that migration is roach's own work. The `legacy` dist-tag
  stays installable meanwhile, and 0.7 fixes are best-effort.
- **A fix goes through `legacy/0.x`.** README's "Legacy 0.x fixes" describes the branch and the
  manual publish under the `legacy` dist-tag, so `latest` stays on 1.x.
- **Nothing legacy is deleted without approval.** The 0.7 source lives on `legacy/0.x` and in
  published tarballs. `CHANGELOG.md`, the decision files and the captured evidence under
  `docs/migration/dom-baseline/` are historical records and stay as they are.

## Browser support review

Twice a year, in January and July, and whenever a component needs a feature above the floor:

1. Run `npx browserslist` on the query of D-02 (`baseline 2024`) and note the versions.
2. Check the features the package relies on: `<dialog>` with `showModal()`, the Popover API,
   `:has()`, `:modal`, `inert`, `@starting-style` and `transition-behavior`. Check whether a
   component wants another feature, and whether it is available at the floor.
3. Run `UI_ENGINES=chromium,firefox,webkit npm run test:native` and `npm test`, and read each
   component page's "Browser caveats" for a claim that no longer holds. Check the Playwright
   version in `package-lock.json`.
4. Decide: keep D-02, or record a new decision that raises the floor, with the reason and the
   affected components.

Record the versions checked, the decision and the tests run in a maintenance issue or the pull
request.

- The fallbacks kept at the floor are marked `FALLBACK(<capability>)` in `src/`, and
  `npm run fallbacks` lists them by capability.

## Dependency review

Monthly:

1. `npm ls --omit=dev` must be empty. A proposed runtime dependency is a decision under D-04, not
   a routine update.
2. Run `npm outdated` and `npm audit`. Review the dev dependencies by group: Vite, TypeScript and
   ESLint, Storybook, Vitest and Playwright, fonts. Remove a dependency nothing uses.
3. Upgrade in a pull request, then run `npm run build`, `npm run test:native`, `npm test`,
   `npm run test:pack` and `npm run measure -- --check`. Run the Visual workflow when a rendering
   input changed.
4. The pull request states the old and new versions, what was skipped and why, and whether any
   output changed.

## Tracking

There is no scheduler in the repository. A maintainer opens a maintenance issue with the
`maintenance` label at the start of January and July (browser review) and each month (dependency
review), and an agent may run the checks and draft the result. The issue records the outcome.

## Contributing

[`CONTRIBUTING.md`](../CONTRIBUTING.md) holds the checklist for a native component change.
