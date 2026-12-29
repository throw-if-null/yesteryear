# Agent working guidelines

These are the working rules for agents building in this repository, each distilled from a recorded
failure. The [decision log](../DECISIONS.md) records *what* was decided; this file records *how to
work* so those decisions hold. Load it before you change code. When a rule here and a decision file
disagree, the decision wins and this file gets fixed.

## 1. Authority: some calls are never an agent's

- **Budgets, tiers and ceilings are decisions** (D-36, D-43, D-54). A budget crossing is a
  stop-and-report event with the measured number — never a bump. *Born from: two agents raised
  D-36's combined ceiling inside component PRs, the second after the first's correction; the
  maintainer then chose the number (D-54) and the ceiling became explicitly off-limits.*
- **The public contract changes only through a maintainer-approved decision**: exports, documented
  classes, tokens, event names. Propose with evidence; never decide silently. An agent that needs a
  contract change writes the proposal, not the change.
- **When a check fails for a reason outside your task's scope** (a pre-existing latent violation,
  a broken list entry), fix it as a clearly-attributed part of the change or stop and report —
  never quietly reshape the scope to make the check pass. *Born from: a PR that deleted documented
  classes from a table to satisfy the class-contract guard, hiding a real rendering bug.*

## 2. The Classes-and-attributes table is a styling contract

- **Every table row is a class the family's CSS selects.** If the package paints nothing on it, it
  is not a table row. *Born from: `y2-tag-input-hidden`/`-label` and four file-upload classes —
  documented-but-unstyled "marker" classes that broke the guard.*
- **Controller binding is structural, not a class**: bind by element type
  (`input[type="hidden"]`, `progress`), by native attributes, or by documented structure, and
  document it in the Controller section's prose. Toggle binds `aria-pressed` buttons and
  DropdownMenu binds `popovertarget` ids — neither is a table row. Never invent a marker class
  whose job is to be found.
- **Before merging any family PR, run `node --test src/index.test.mjs`.** The class-contract guard
  runs in CI only when `src/themes` changes, so family PRs own this check locally.
  *Born from: two latent contract violations shipped through exactly this blind spot.*

## 3. Tests assert outcomes at boundaries

- Assert what a consumer can observe: the accessibility tree, geometry, requests, events, errors,
  the built artifact. **Never assert source text.** *Born from: a test named "the fill resolves to
  the accent token" that regex-matched the CSS source — a tautology that would have entered the
  behavior catalog as a fake guarantee.*
- Where nothing behavioral is assertible (engine pseudo-elements), either omit the mutation entry
  or write an artifact-level shipping check against the **built** output — named as exactly what it
  is, never in behavioral language. *Born from: the `engine-fills` shipping contract.*
- **Outcomes over state.** A computed style is a means; assert the rendered result. *Born from: the
  framed figure whose caption was fully clipped while every `object-fit`/padding assertion passed.*
- A mutation entry must be killable by a behavior change, and the kill must mean the tested
  behavior broke. A mutation whose replacement is a no-op (equal values) is not a mutation —
  pick a replacement that actually changes the outcome. *Born from: a warning-color mutation
  swapping two identical tokens, which would have survived forever.*

## 4. Criteria are written for a non-frontend reader

- Trigger → outcome at the boundary, no internals — the behavioral-verification protocol's
  constraint #4. The criterion prefix before the colon is the machine handle (mutation lists match
  on it); the sentence after it is the maintainer's review surface. *Born from: "copy: minimal
  block uses code textContent" — readable only to the engineer who wrote it.*

## 5. Value-preserving changes and the visual gate

- A change claimed value-identical needs a **byte-level probe at every layer it touches**. Roles
  being byte-identical does not make derived values identical: `color-mix` at engine precision
  amplifies sub-8-bit differences, and single channel steps appear at rounding boundaries.
  *Born from: the OKLCH notation swap — 24/24 roles identical, 6 derived tokens one step off.*
- When the premise is value-identity and the Visual compare diffs: **stop, measure the blast
  radius, report.** Never silently re-baseline; a diff means the premise is false and the
  maintainer decides with the full table.
- The visual harness pauses and rewinds infinite animations to their first frame; a family that
  animates forever renders deterministically in baselines — rely on it, do not avoid animation.

## 6. Parallel lanes and the integration recipe

Families that share no dependencies can be built simultaneously: one agent per git worktree, a
symlinked `node_modules`, and the git-ignored `vitest.worktree.config.ts` (Vite refuses to serve
the linked `node_modules` without it). The second PR to merge gets the integration recipe:

- **Content files conflict → union both sides** (README lists, mutation entries, `COMPONENTS`).
- **Generated files conflict → regenerate from the merged tree, never hand-merge**: the measure
  baseline (restore a parseable base first — the measure script parses the old baseline and
  crashes on conflict markers), the behavior catalog, the otel catalog.
- **The union-arithmetic trap**: when both branches change the same line to the same intermediate
  value ("All 14 controllers"), git auto-merges a result that is wrong for the combined tree —
  recompute counts against the merged state. *Born from: a merged count asserting 14 controllers
  where the tree had 15.*
- Pull the remote branch before merging `main` into it — baseline PRs merge on GitHub and the
  local branch is behind.

## 7. Conventions for family briefs (whoever writes them)

- No marker classes (§2). Compose through documented markup and classes only; never import a
  sibling family's TS.
- Assign the D-43 tier by the controller's shape, report the measured number against it, and stop
  on any crossing (§1).
- Every new family regenerates the behavior catalog; every PR body carries a plain-language
  `## Behavioral guarantees` section.
- Style states by keying CSS on native and ARIA state (`aria-pressed`, `:indeterminate`,
  `data-y2-*` written by controllers), scope custom paints in `(forced-colors: none)` with a
  `FALLBACK(forced-colors)` marker when the native control must return, and stop every animation
  under `prefers-reduced-motion` with a visible static cue.
- Controller listeners go through `lifecycle.listen` — architecture-check forbids raw
  `addEventListener` in family controllers (D-57); the wrapper makes the forgotten `signal:`
  unwritable.
- The token pipeline's OKLCH/OKLab notation and the components' no-literal-colors rule are
  statically enforced (D-55) — an unsanctioned color fails architecture-check with the decision
  cited.

## 8. The review gate — whoever presents a PR as ready

A builder's report is a claim, not evidence. Coral's rules bind the code; nothing binds the
orchestrator who reviews the report — except this gate. Before presenting any PR as merge-ready:

- **Scope purity first**: the diff touches only its own family plus the shared registration
  files. Any other family's files in the diff is a stop, whatever the stated reason.
- **Walk the anti-pattern catalog**: marker classes in a table, a budget or ceiling bumped, a
  source-text assertion, a mutation whose replacement is a no-op, a cross-family "fix" that makes
  a check pass, behavioral language on a structural claim.
- **The guards ran and are named**: `node --test src/index.test.mjs`, arch-check, fallbacks —
  with results in the report, not implied by silence.
- **The arithmetic holds**: catalog and controller counts match the combined tree, measure
  numbers are stated against their tier, and any value-identity claim carries its byte-probe or
  pixel evidence.
- **The guarantees section survives scrutiny**: every plain-language line maps to an assertion a
  test actually makes. *Born from: every anti-pattern above was caught at this gate during the
  v3 build — the gate's job is that none of them ever reaches a maintainer's merge button.*

## 9. The image smoke's story probes are a contract

- `deploy/image.test.mjs` opens specific Slider, Sheet and DockedPanel stories in the built
  Storybook image and probes each for one piece of content it must render. **A story edit that
  removes or renames what a probe selects fails the image job**, and nothing local catches it: the
  local story tests select by role, and an id is not pixels, so the visual compare stays green
  too. *Born from: the docked-panel story rework that dropped `#inside` from the escape story —
  compare, stories and natives all passed while the image job failed twice on the same missing
  id.*
- When a story of those three families is added or its markup reworked, read the probe list in
  the same change: a new story gets a row, a renamed selector gets the probe's update. The probes
  run one story per page, so ids repeated across a family's stories are safe there.

## 10. Refreshing visual baselines — whoever lands a rendering change

A red `Visual / compare` on a pull request that changes a rendering input (`RENDERING_INPUTS`
in `.github/workflows/visual.yml`, D-15) is one of two things, and only one of them is fixed by
refreshing the baselines:

- **The pull request's own intended rendering change** — new or reworked stories, changed
  markup or styles. A new story fails compare until its first baseline exists, so the refresh
  is a closing step of the change, not an exception.
- **A diff the pull request does not intend.** §5 applies: stop, measure the blast radius from
  the `visual-diffs` artifact, report. Never refresh past an unexpected diff — the refreshed
  baseline hides a regression or a false value-identity premise, and history keeps no record
  that anything moved.

The refresh runs only through CI. Baselines come from no other source (D-09, D-14): never edit
`native-visual/__screenshots__/` by hand, never commit a locally rendered PNG, never run
`--update` outside the workflow. Local `npm run test:visual` with `UI_VISUAL=1` compares and
writes none. A dispatch that changes nothing reports "the generated baselines equal the
committed ones" and opens no pull request: the branch's baselines already match its stories.

The procedure (README's [Visual regression](../README.md#visual-regression) owns the details):

1. Finish the branch's rendering edits first: the dispatch regenerates every story, and any
   later rendering edit re-reddens the compare and needs another dispatch.
2. Run the Visual workflow manually **on the branch** (Actions → Visual → Run workflow).
   `generate` re-renders every story in the three palettes from an empty folder — a removed
   story loses its screenshots — and `propose` opens `visual-baselines/<run id>` against the
   branch. It must be a branch dispatch; the job skips a tag or a SHA.
3. Audit the baseline pull request's image diff: it is the blast-radius report. Every changed
   image either maps to a change the pull request's body declares, or is pixel-identical to
   the eye — D-33's measured antialiasing jitter (≤ 64 pixels) passes compare already, so a
   visible difference is never jitter. A visible difference outside the declared scope is a
   stop-and-report, not a merge.
4. Merge the baseline pull request with the documented bypass (D-37), the one the
   "Version packages" pull request uses. It carries no checks by design — GitHub runs no
   workflow on a pull request `GITHUB_TOKEN` opens — so nothing re-dispatched will add them,
   and no other route around the missing checks exists.
5. Merging it into the branch changes `native-visual/`, itself a rendering input, so the
   feature pull request's compare re-runs against the merged baselines and passes.
6. Report in the feature pull request's body: the baseline pull request's link, the image
   categories (added, changed, removed), and the audit's result. §8's gate reads this section
   like any guarantee: an image in the diff that no line of the report explains fails the
   gate.

A story whose pre-play render is byte-identical to another story's never enters the matrix:
add it to `EXCLUDED_STORIES` in `native-visual/visual.test.ts` with its reason (UI-076). It
needs no baseline, and compare does not miss it.

