// Feature: the local verification scripts. Boundary: the functions that the scripts under
// scripts/ export. `npm run test:scripts` runs it, and `npm run verify` checks the first test
// before it runs a step.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { checkArchitecture, notationProblems, listenerProblems } from './architecture-check.mjs'
import { applyEdit, classify, defaultConcurrency, entryFingerprint, entryKey, listFolder, loadManifest, nextManifest, parseList, partitionCached, runPool, saveManifest } from './test-mutations.mjs'
import { assertStepsMatchCi, ciJobCommands, JOBS, SETUP, STEPS } from './verify.mjs'
import { BUDGETS, controllerSubpaths, cssFamilySubpaths, formatKib, gzipSize, measure, moduleGraph, overBudget, regressionWarnings } from './measure.mjs'
import { brokenLinks, controllerGaps, markdownTables, markupGaps, missingSections, missingTokens, staleWording } from './docs-check.mjs'
import { findFallbacks, formatSites, groupByCapability, parseFallbacks } from './fallbacks.mjs'
import { checkGate } from './gate.mjs'
import { FLOOR, formatReport } from './browser-floor.mjs'
import { catalogGaps, errorCatalog, eventCatalog } from './otel-catalog.mjs'
import { behaviorCatalog, browserCriteria, CATALOG_END, CATALOG_START, generatedRegion, groupSource, nodeCriteria, renderCatalog } from './behavior-catalog.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))

// A child `node --test` refuses to run inside this test runner's context, so the integration
// tests that spawn the mutation runner start it with a clean one.
const childEnv = (() => {
  const { NODE_TEST_CONTEXT, NODE_OPTIONS, ...env } = process.env
  void NODE_TEST_CONTEXT
  void NODE_OPTIONS
  return env
})()

test('verify-matches-ci: the steps of verify are the run commands of the verification jobs, in order', () => {
  assertStepsMatchCi()
})

// A ci.yml of the verification jobs: each job's setup commands and its steps, in order.
function syntheticCi({ extra = '', replace = [], drop = { job: '', command: '' } } = {}) {
  let yaml = `jobs:\n`
  for (const job of JOBS) {
    const commands = [...SETUP[job], ...STEPS.filter(step => step.job === job).map(step => step.ci)]
      .filter(command => !(job === drop.job && command === drop.command))
      .map(command => (command === replace[0] ? replace[1] : command))
    if (job === 'checks' && extra) commands.push(extra)
    yaml += `  ${job}:\n    steps:\n${commands.map(command => `      - run: ${command}`).join('\n')}\n`
  }
  yaml += '  deploy:\n    steps:\n      - run: npm run not-in-check\n'
  return yaml
}

test('verify-matches-ci: a step added to, removed from or changed in ci.yml is reported', () => {
  assertStepsMatchCi(syntheticCi())
  assert.deepEqual(ciJobCommands(syntheticCi({ extra: 'npm run extra' }), 'checks').slice(-1), ['npm run extra'])
  assert.throws(() => assertStepsMatchCi(syntheticCi({ extra: 'npm run extra' })), /differ/)
  assert.throws(() => assertStepsMatchCi(syntheticCi({ replace: ['npm run lint', 'npm run lint --fix'] })), /differ/)
  assert.throws(() => assertStepsMatchCi(syntheticCi({ replace: ['UI_ENGINES=${{ matrix.engine }} npm run test:native -- --test-shard=${{ matrix.shard }}/2', 'npm run test:native'] })), /differ/)
  // A job that loses its setup, here the build before the native tests, is reported too.
  assert.throws(() => assertStepsMatchCi(syntheticCi({ drop: { job: 'native', command: 'npm run build' } })), /no longer runs/)
})

test('verify-matches-ci: a multi-line run is refused', () => {
  assert.throws(() => ciJobCommands('  native:\n    steps:\n      - run: |\n          npm run lint\n', 'native'), /multi-line/)
})

test('verify-matches-ci: a job that is not in the workflow is reported', () => {
  assert.throws(() => ciJobCommands('jobs:\n  checks:\n    steps:\n', 'native'), /no job "native"/)
})

test('mutation-find: the find text must occur exactly once', () => {
  assert.equal(applyEdit('a b c', 'b', 'x'), 'a x c')
  assert.throws(() => applyEdit('a b c', 'z', 'x'), /not found/)
  assert.throws(() => applyEdit('a b b', 'b', 'x'), /more than once/)
  assert.throws(() => applyEdit('a b', '', 'x'), /non-empty/)
})

test('gate-verdict: a required check passes only when its latest run concluded successfully', () => {
  const run = (name, status, conclusion, at = '2026-12-18T00:00:00Z') => ({ name, status, conclusion, started_at: at, completed_at: at })
  // Every required check concluded successfully.
  assert.deepEqual(
    checkGate([run('check', 'completed', 'success'), run('compare', 'completed', 'success')], ['check', 'compare']),
    { verdict: 'pass' },
  )
  // A missing or unconcluded check keeps the gate waiting.
  assert.equal(checkGate([run('compare', 'completed', 'success')], ['check', 'compare']).verdict, 'wait')
  assert.equal(checkGate([run('check', 'in_progress', null)], ['check']).verdict, 'wait')
  // Any other conclusion fails at once.
  assert.equal(checkGate([run('check', 'completed', 'failure')], ['check']).verdict, 'fail')
  assert.equal(checkGate([run('check', 'completed', 'cancelled')], ['check']).verdict, 'fail')
  // A re-run decides: the latest of two runs of one name wins.
  const reRun = [
    run('check', 'completed', 'failure', '2026-12-18T00:00:00Z'),
    run('check', 'completed', 'success', '2026-12-18T00:01:00Z'),
  ]
  assert.deepEqual(checkGate(reRun, ['check']), { verdict: 'pass' })
  assert.deepEqual(checkGate([...reRun].reverse(), ['check']), { verdict: 'pass' })
})

test('mutation-list-folder: a component folder resolves under src/components/, a path argument as given', () => {
  const root = fileURLToPath(new URL('..', import.meta.url))
  assert.equal(listFolder('toggle'), join(root, 'src', 'components', 'toggle'))
  assert.equal(listFolder('examples/htmx'), join(root, 'examples', 'htmx'))
})

test('measure-gzip: the gzip -9 size is deterministic and smaller than repetitive input', () => {
  const data = Buffer.from('x'.repeat(10_000))
  assert.equal(gzipSize(data), gzipSize(Buffer.from('x'.repeat(10_000))))
  assert.ok(gzipSize(data) < data.length)
})

test('measure-format: bytes format as the one-decimal KB the payload tables use', () => {
  assert.equal(formatKib(1024), '1.0 KB')
  assert.equal(formatKib(1536), '1.5 KB')
})

test('measure-graph: a module graph is the entry and the modules its relative imports reach', () => {
  const dist = mkdtempSync(join(tmpdir(), 'y2-measure-'))
  try {
    mkdirSync(join(dist, 'components', 'toggle'), { recursive: true })
    mkdirSync(join(dist, 'yesteryear-error'), { recursive: true })
    mkdirSync(join(dist, 'components', 'themes'), { recursive: true })
    writeFileSync(join(dist, 'yesteryear-error', 'yesteryear-error.js'), 'export class YesteryearError {}\n')
    writeFileSync(join(dist, 'components', 'toggle', 'toggle.js'), 'import { YesteryearError } from "../../yesteryear-error/yesteryear-error.js"\nexport const mark = Symbol.for("@throw-if-null/yesteryear:toggle")\n')
    writeFileSync(join(dist, 'components', 'themes', 'retro.js'), 'export const retroPalettes = {}\n')
    const graph = moduleGraph(join(dist, 'components', 'toggle', 'toggle.js'))
    assert.equal(graph.length, 2)
    assert.match(graph[0], /toggle[\\/]toggle\.js$/)
    assert.match(graph[1], /yesteryear-error[\\/]yesteryear-error\.js$/)
  } finally {
    rmSync(dist, { recursive: true, force: true })
  }
})

test('measure-report: the report carries the stylesheet, the controller graphs and the fonts', () => {
  const dist = mkdtempSync(join(tmpdir(), 'y2-measure-'))
  try {
    mkdirSync(join(dist, 'components', 'toggle'), { recursive: true })
    mkdirSync(join(dist, 'components', 'dialog'), { recursive: true })
    mkdirSync(join(dist, 'components', 'alert-dialog'), { recursive: true })
    mkdirSync(join(dist, 'components', 'code-block'), { recursive: true })
    mkdirSync(join(dist, 'components', 'toggle-group'), { recursive: true })
    mkdirSync(join(dist, 'components', 'toast'), { recursive: true })
    mkdirSync(join(dist, 'components', 'dropdown-menu'), { recursive: true })
    mkdirSync(join(dist, 'components', 'file-upload'), { recursive: true })
    mkdirSync(join(dist, 'components', 'select'), { recursive: true })
    mkdirSync(join(dist, 'components', 'sheet'), { recursive: true })
    mkdirSync(join(dist, 'components', 'slider'), { recursive: true })
    mkdirSync(join(dist, 'components', 'tag-input'), { recursive: true })
    mkdirSync(join(dist, 'components', 'markdown-editor'), { recursive: true })
    mkdirSync(join(dist, 'components', 'tooltip'), { recursive: true })
    mkdirSync(join(dist, 'components', 'toolbar'), { recursive: true })
    mkdirSync(join(dist, 'components', 'docked-panel'), { recursive: true })
    mkdirSync(join(dist, 'components', 'password-input'), { recursive: true })
    mkdirSync(join(dist, 'components', 'table-of-contents'), { recursive: true })
    mkdirSync(join(dist, 'positioning'), { recursive: true })
    mkdirSync(join(dist, 'realm'), { recursive: true })
    mkdirSync(join(dist, 'controller-lifecycle'), { recursive: true })
    mkdirSync(join(dist, 'yesteryear-error'), { recursive: true })
    mkdirSync(join(dist, 'fonts'), { recursive: true })
    writeFileSync(join(dist, 'styles.css'), '@layer y2 {}\n')
    writeFileSync(join(dist, 'yesteryear-error', 'yesteryear-error.js'), 'export class YesteryearError {}\n')
    writeFileSync(join(dist, 'controller-lifecycle', 'controller-lifecycle.js'), 'import { YesteryearError } from "../yesteryear-error/yesteryear-error.js"\n')
    writeFileSync(join(dist, 'components', 'toggle', 'toggle.js'), 'import { createControllerLifecycle } from "../../controller-lifecycle/controller-lifecycle.js"\n')
    writeFileSync(join(dist, 'components', 'dialog', 'dialog.js'), 'import { createControllerLifecycle } from "../../controller-lifecycle/controller-lifecycle.js"\n')
    writeFileSync(join(dist, 'components', 'alert-dialog', 'alert-dialog.js'), 'import { createControllerLifecycle } from "../../controller-lifecycle/controller-lifecycle.js"\n')
    writeFileSync(join(dist, 'components', 'code-block', 'code-block.js'), 'import { createControllerLifecycle } from "../../controller-lifecycle/controller-lifecycle.js"\n')
    writeFileSync(join(dist, 'components', 'toggle-group', 'toggle-group.js'), 'import { createControllerLifecycle } from "../../controller-lifecycle/controller-lifecycle.js"\n')
    writeFileSync(join(dist, 'components', 'toast', 'toast.js'), 'import { YesteryearError } from "../../yesteryear-error/yesteryear-error.js"\nimport { createControllerLifecycle } from "../../controller-lifecycle/controller-lifecycle.js"\n')
    writeFileSync(join(dist, 'components', 'dropdown-menu', 'dropdown-menu.js'), 'import { YesteryearError } from "../../yesteryear-error/yesteryear-error.js"\nimport { positionPopup } from "../../positioning/positioning.js"\nimport { createControllerLifecycle } from "../../controller-lifecycle/controller-lifecycle.js"\n')
    writeFileSync(join(dist, 'components', 'file-upload', 'file-upload.js'), 'import { createControllerLifecycle } from "../../controller-lifecycle/controller-lifecycle.js"\nimport { YesteryearError } from "../../yesteryear-error/yesteryear-error.js"\n')
    writeFileSync(join(dist, 'components', 'select', 'select.js'), 'import { YesteryearError } from "../../yesteryear-error/yesteryear-error.js"\nimport { positionPopup } from "../../positioning/positioning.js"\nimport { createControllerLifecycle } from "../../controller-lifecycle/controller-lifecycle.js"\n')
    writeFileSync(join(dist, 'components', 'sheet', 'sheet.js'), 'import { createControllerLifecycle } from "../../controller-lifecycle/controller-lifecycle.js"\n')
    writeFileSync(join(dist, 'components', 'slider', 'slider.js'), 'import { createControllerLifecycle } from "../../controller-lifecycle/controller-lifecycle.js"\n')
    writeFileSync(join(dist, 'components', 'tag-input', 'tag-input.js'), 'import { createControllerLifecycle } from "../../controller-lifecycle/controller-lifecycle.js"\nimport { YesteryearError } from "../../yesteryear-error/yesteryear-error.js"\n')
    writeFileSync(join(dist, 'components', 'markdown-editor', 'markdown-editor.js'), 'import { createControllerLifecycle } from "../../controller-lifecycle/controller-lifecycle.js"\nimport { YesteryearError } from "../../yesteryear-error/yesteryear-error.js"\n')
    writeFileSync(join(dist, 'components', 'tooltip', 'tooltip.js'), 'import { YesteryearError } from "../../yesteryear-error/yesteryear-error.js"\nimport { positionPopup } from "../../positioning/positioning.js"\nimport { createControllerLifecycle } from "../../controller-lifecycle/controller-lifecycle.js"\n')
    writeFileSync(join(dist, 'components', 'toolbar', 'toolbar.js'), 'import { createControllerLifecycle } from "../../controller-lifecycle/controller-lifecycle.js"\n')
    writeFileSync(join(dist, 'components', 'docked-panel', 'docked-panel.js'), 'import { createControllerLifecycle } from "../../controller-lifecycle/controller-lifecycle.js"\n')
    writeFileSync(join(dist, 'components', 'password-input', 'password-input.js'), 'import { createControllerLifecycle } from "../../controller-lifecycle/controller-lifecycle.js"\n')
    writeFileSync(join(dist, 'components', 'table-of-contents', 'table-of-contents.js'), 'import { createControllerLifecycle } from "../../controller-lifecycle/controller-lifecycle.js"\nimport { controllerRealm } from "../../realm/realm.js"\nimport { YesteryearError } from "../../yesteryear-error/yesteryear-error.js"\n')
    writeFileSync(join(dist, 'positioning', 'positioning.js'), 'export const place = () => {}\n')
    writeFileSync(join(dist, 'realm', 'realm.js'), 'export const controllerRealm = () => {}\n')
    mkdirSync(join(dist, 'styles'), { recursive: true })
    writeFileSync(join(dist, 'styles', 'foundations.css'), '@layer y2;@layer y2{}\n')
    writeFileSync(join(dist, 'styles', 'window-chrome.css'), '@layer y2;@layer y2{}\n')
    const exportsMap = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).exports
    const cssFamilies = cssFamilySubpaths(exportsMap)
    for (const family of cssFamilies) {
      const target = exportsMap[`./components/${family}/style.css`].replace(/^\.\/dist\//, '')
      mkdirSync(dirname(join(dist, target)), { recursive: true })
      writeFileSync(join(dist, target), '@layer y2;@layer y2{}\n')
    }
    writeFileSync(join(dist, 'fonts', 'space-mono-latin-400-normal.woff2'), 'w')
    writeFileSync(join(dist, 'fonts', 'space-mono-latin-ext-400-normal.woff2'), 'w')
    const displayName = family => family.split('-').map(part => part[0].toUpperCase() + part.slice(1)).join('')
    const report = measure(dist)
    assert.deepEqual(report.rows.map(row => row.scenario), [
      'dist/styles.css (tokens, all palettes, all components)',
      'dist/styles/foundations.css (tokens, palettes and fonts)',
      'dist/styles/window-chrome.css (shared window chrome)',
      ...cssFamilies.map(family => `dist/components/${family}/style.css (${displayName(family)} styles)`),
      'AlertDialog graph (alert-dialog.js, controller-lifecycle.js, yesteryear-error.js)',
      'CodeBlock graph (code-block.js, controller-lifecycle.js, yesteryear-error.js)',
      'Dialog graph (dialog.js, controller-lifecycle.js, yesteryear-error.js)',
      'DockedPanel graph (docked-panel.js, controller-lifecycle.js, yesteryear-error.js)',
      'DropdownMenu graph (dropdown-menu.js, controller-lifecycle.js, positioning.js, yesteryear-error.js)',
      'FileUpload graph (file-upload.js, controller-lifecycle.js, yesteryear-error.js)',
      'MarkdownEditor graph (markdown-editor.js, controller-lifecycle.js, yesteryear-error.js)',
      'PasswordInput graph (password-input.js, controller-lifecycle.js, yesteryear-error.js)',
      'Select graph (select.js, controller-lifecycle.js, positioning.js, yesteryear-error.js)',
      'Sheet graph (sheet.js, controller-lifecycle.js, yesteryear-error.js)',
      'Slider graph (slider.js, controller-lifecycle.js, yesteryear-error.js)',
      'TableOfContents graph (table-of-contents.js, controller-lifecycle.js, realm.js, yesteryear-error.js)',
      'TagInput graph (tag-input.js, controller-lifecycle.js, yesteryear-error.js)',
      'Toast graph (toast.js, controller-lifecycle.js, yesteryear-error.js)',
      'Toggle graph (toggle.js, controller-lifecycle.js, yesteryear-error.js)',
      'ToggleGroup graph (toggle-group.js, controller-lifecycle.js, yesteryear-error.js)',
      'Toolbar graph (toolbar.js, controller-lifecycle.js, yesteryear-error.js)',
      'Tooltip graph (tooltip.js, controller-lifecycle.js, positioning.js, yesteryear-error.js)',
      'All 18 controllers, shared modules once',
    ])
    assert.deepEqual(report.rows.map(row => row.id).slice(0, 3 + cssFamilies.length), [
      'stylesheet', 'foundations', 'window-chrome', ...cssFamilies.map(family => `css:${family}`),
    ])
    assert.equal(report.rows[1].budget, BUDGETS.foundations)
    assert.equal(report.rows[2].budget, BUDGETS.windowChrome)
    assert.ok(cssFamilies.length > 0)
    assert.ok(report.rows.slice(3, 3 + cssFamilies.length).every(row => row.budget === BUDGETS.familyCss))
    const { fonts } = report
    assert.equal(fonts.all.files.length, 2)
    assert.equal(fonts.latin.files.length, 1)
    // The combined row counts every shared module once: eighteen graphs whose union is twenty-two
    // modules (eighteen controller entries, the lifecycle, ui-error, the menu and select's shared
    // positioning, and the table-of-contents' realm).
    assert.equal(report.rows.at(-1).files.length, 22)
  } finally {
    rmSync(dist, { recursive: true, force: true })
  }
})


test('docs-tables: a Markdown table is found, an HTML table and prose are not', () => {
  assert.deepEqual(markdownTables('intro\n\n| Key | What |\n|---|---|\n| Tab | moves |\n'), [3])
  assert.deepEqual(markdownTables('<table>\n  <tr><td>Tab</td></tr>\n</table>\n'), [])
  // A row line without its delimiter is prose, not a table.
  assert.deepEqual(markdownTables('| Key | What |\n| Tab | moves |\n'), [])
})

test('docs-stale: each placeholder and pre-release phrase is reported with its line', () => {
  const files = [
    { path: 'A.mdx', text: 'ok\n- Import: `from \'<entry>\'`\n' },
    { path: 'B.mdx', text: 'The entry is not published before 1.0.0 (D-03).\n' },
    { path: 'C.mdx', text: 'import { x } from \'…/native.js\'\n' },
    { path: 'D.mdx', text: 'It stays out of package.json `exports`.\n' },
  ]
  assert.deepEqual(staleWording(files).map(({ path, line }) => [path, line]), [['A.mdx', 2], ['B.mdx', 1], ['C.mdx', 1], ['D.mdx', 1]])
  assert.deepEqual(staleWording([{ path: 'E.mdx', text: 'The package is published since 1.0.0 (D-03).\n' }]), [])
})

test('docs-links: a missing relative target is broken, an absolute URL and an existing file are not', () => {
  const files = [{
    path: '/site/page.mdx',
    text: '[a](../docs/A.md) [b](https://example.com/B.md) [c](C.mdx#anchor) [d](#local)\n',
  }]
  const exists = path => path === '/docs/A.md' || path === '/site/C.mdx'
  assert.deepEqual(brokenLinks(files, exists), [])
  assert.deepEqual(brokenLinks(files, () => false).map(({ target }) => target), ['../docs/A.md', 'C.mdx#anchor'])
})

test('docs-sections: the required headings are reported when absent', () => {
  const page = '## Markup\n\n## Classes and attributes\n'
  assert.deepEqual(missingSections(page, ['## Markup', '## Classes and attributes', '## Browser caveats']), ['## Browser caveats'])
  assert.deepEqual(missingSections(page, ['## Markup']), [])
})

test('docs-markup: the first fence of the Markup section must be html', () => {
  assert.deepEqual(markupGaps([{ page: 'A.mdx', text: '## Markup\n\n```html\n<input>\n```\n' }]), [])
  assert.deepEqual(markupGaps([{ page: 'A.mdx', text: '## Markup\n\n```ts\ninput\n```\n' }]).map(({ page }) => page), ['A.mdx'])
  assert.deepEqual(markupGaps([{ page: 'A.mdx', text: '## Markup\n\nno fence\n' }]).length, 1)
  // A page without a Markup section is missingSections' report, not this one's.
  assert.deepEqual(markupGaps([{ page: 'A.mdx', text: '## Other\n' }]), [])
})

test('docs-controllers: every component subpath needs a matching page with a Controller section', () => {
  const pages = [
    { page: 'Toggle.mdx', text: '## Controller\n' },
    { page: 'ToggleGroup.mdx', text: '## Controller\n' },
    { page: 'Slider.mdx', text: 'no controller section\n' },
  ]
  assert.deepEqual(controllerGaps(['./components/toggle', './components/toggle-group'], pages), [])
  assert.deepEqual(controllerGaps(['./components/toggle', './components/toggle/style.css'], pages), [])
  assert.deepEqual(controllerGaps(['./components/toggle', './components/slider', './components/toast'], pages), [
    { family: 'slider', error: 'its page Slider.mdx has no Controller section' },
    { family: 'toast', error: 'has no page' },
  ])
})

test('docs-tokens: a semantic token must be named exactly or through a documented prefix glob', () => {
  const css = ':root {\n  --y2-color-bg: red;\n  --y2-font-size-md: 1rem;\n  --y2-palette-primary: blue;\n}\n'
  assert.deepEqual(missingTokens(css, '`--y2-color-bg` and `--y2-font-size-*`'), [])
  // Palette tokens are raw values and need no entry of their own.
  assert.deepEqual(missingTokens(css, '`--y2-color-bg` `--y2-font-size-*`'), [])
  assert.deepEqual(missingTokens(css, '`--y2-color-bg`'), ['--y2-font-size-md'])
})

// A source tree under a temporary root. The default entry and token file keep a fixture about one
// rule: a test that provides its own index or tokens overrides them.
function architectureFixture(files) {
  const root = mkdtempSync(join(tmpdir(), 'y2-arch-'))
  const tree = { 'src/index.ts': '', 'src/tokens/tokens.css': ':root { --y2-color-bg: oklch(0.5 0 0); }\n', ...files }
  for (const [path, text] of Object.entries(tree)) {
    mkdirSync(join(root, dirname(path)), { recursive: true })
    writeFileSync(join(root, path), text)
  }
  return root
}

function architectureProblems(files) {
  const root = architectureFixture(files)
  try {
    return checkArchitecture(root).problems
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

test('arch-import-graph: a family importing another family is reported with both modules', () => {
  const problems = architectureProblems({
    'src/toggle/toggle.ts': "import { createDialog } from '../dialog/dialog.js'\nexport const createToggle = () => createDialog()\n",
    'src/dialog/dialog.ts': 'export const createDialog = () => {}\n',
  })
  assert.deepEqual(problems.map(({ rule, file, line }) => [rule, file, line]), [['import-graph', 'src/toggle/toggle.ts', 1]])
  assert.match(problems[0].message, /family toggle/)
  assert.match(problems[0].message, /family dialog/)
})

test('arch-crosscut-direction: a crosscut importing a family is reported', () => {
  const problems = architectureProblems({
    'src/realm/realm.ts': "import { createToggle } from '../toggle/toggle.js'\nexport const controllerRealm = createToggle\n",
    'src/toggle/toggle.ts': 'export const createToggle = () => {}\n',
  })
  assert.deepEqual(problems.map(({ rule, file, line }) => [rule, file, line]), [['crosscut-direction', 'src/realm/realm.ts', 1]])
  assert.match(problems[0].message, /crosscut realm/)
  assert.match(problems[0].message, /family toggle/)
})

test('arch-index-entry: a deep internal export is reported; an entry and a public module are not', () => {
  const problems = architectureProblems({
    'src/index.ts': "export { isNode } from './realm/realm-dom.js'\nexport { controllerRealm } from './realm/realm.js'\nexport { retroPalettes } from './themes/retro.js'\n",
    'src/realm/realm-dom.ts': 'export const isNode = () => true\n',
    'src/realm/realm.ts': 'export const controllerRealm = () => {}\n',
    'src/themes/retro.ts': 'export const retroPalettes = {}\n',
  })
  assert.deepEqual(problems.map(({ rule, file, line }) => [rule, file, line]), [['index-entry', 'src/index.ts', 1]])
  assert.match(problems[0].message, /realm\/realm-dom\.ts/)
})

test('arch-import-cycle: a cycle between crosscuts is reported', () => {
  const problems = architectureProblems({
    'src/realm/realm.ts': "import { positionPopup } from '../positioning/positioning.js'\nexport const controllerRealm = positionPopup\n",
    'src/positioning/positioning.ts': "import { controllerRealm } from '../realm/realm.js'\nexport const positionPopup = controllerRealm\n",
  })
  assert.deepEqual(problems.map(({ rule, file, line }) => [rule, file, line]), [['import-cycle', 'src/realm/realm.ts', 1]])
  assert.match(problems[0].message, /src\/positioning\/positioning\.ts -> src\/realm\/realm\.ts -> src\/positioning\/positioning\.ts/)
})

test('arch-css-tokens: a palette read and an undeclared token are reported; declared, local and family hooks are not', () => {
  const problems = architectureProblems({
    'src/toggle/toggle.css': [
      '.a { color: var(--y2-color-bg); }',
      '.b { color: var(--y2-palette-primary); }',
      '.c { color: var(--y2-color-missing); }',
      '.d { --y2-toggle-fill: red; color: var(--y2-toggle-fill); }',
      '.e { --y2-__local: red; color: var(--y2-__local); }',
      '',
    ].join('\n'),
  })
  assert.deepEqual(problems.map(({ rule, file, line }) => [rule, file, line]), [
    ['css-tokens', 'src/toggle/toggle.css', 2],
    ['css-tokens', 'src/toggle/toggle.css', 3],
  ])
  assert.match(problems[0].message, /palette token --y2-palette-primary/)
  assert.match(problems[1].message, /--y2-color-missing/)
})

test('arch-notation: oklch roles, oklab mixes, var refs and keywords pass; hex, rgb, hsl, lab and non-oklab mixes fail', () => {
  const passingRoot = architectureFixture({
    'src/tokens/tokens.css': [
      ':root {',
      '  --y2-palette-bg: oklch(0.973528 0.026053 90.0953);',
      '  --y2-palette-neutral-50: color-mix(in oklab, var(--y2-palette-bg), var(--y2-palette-surface));',
      '  --y2-palette-on-primary: var(--y2-palette-text);',
      '  --y2-color-overlay: transparent;',
      '  --y2-color-titlebar-hover: currentColor;',
      '  --y2-border-width: none;',
      '  --y2-z-overlay: inherit;',
      '}',
    ].join('\n'),
    'src/themes/retro.css': ':root { --y2-palette-bg: oklch(0.5 0 0); }\n',
  })
  assert.deepEqual(notationProblems(passingRoot), [])
  rmSync(passingRoot, { recursive: true, force: true })

  const failingRoot = architectureFixture({
    'src/tokens/tokens.css': [
      ':root {',
      '  --a: #fdf6e3;',
      '  --b: rgb(1 2 3);',
      '  --c: rgba(1 2 3 / 0.5);',
      '  --d: hsl(10 20% 30%);',
      '  --e: hsla(10 20% 30% / 0.5);',
      '  --f: lab(50 0 0);',
      '  --g: lch(50 0 0);',
      '  --h: color-mix(in srgb, red, blue);',
      '}',
    ].join('\n'),
    'src/themes/retro.css': ':root { --y2-palette-bg: oklch(0.5 0 0); }\n',
  })
  const failing = notationProblems(failingRoot)
  assert.equal(failing.length, 8)
  for (const p of failing) assert.match(p.message, /D-55/)
  rmSync(failingRoot, { recursive: true, force: true })
})

test('arch-pass: a conforming tree has no problems', () => {
  const problems = architectureProblems({
    'src/index.ts': "export { createToggle } from './toggle/toggle.js'\nexport { retroPalettes } from './themes/retro.js'\n",
    'src/toggle/toggle.ts': "import { createControllerLifecycle } from '../controller-lifecycle/controller-lifecycle.js'\nimport { controllerRealm } from '../realm/realm.js'\nimport { YesteryearError } from '../yesteryear-error/yesteryear-error.js'\nexport const createToggle = () => [createControllerLifecycle, controllerRealm, YesteryearError]\n",
    'src/toggle/toggle.css': '.a { --y2-toggle-fill: red; color: var(--y2-toggle-fill) var(--y2-color-bg); }\n',
    'src/controller-lifecycle/controller-lifecycle.ts': "import { YesteryearError } from '../yesteryear-error/yesteryear-error.js'\nexport const createControllerLifecycle = () => YesteryearError\n",
    'src/realm/realm.ts': "import { YesteryearError } from '../yesteryear-error/yesteryear-error.js'\nexport const controllerRealm = () => YesteryearError\n",
    'src/yesteryear-error/yesteryear-error.ts': 'export class YesteryearError extends Error {}\n',
    'src/themes/retro.ts': 'export const retroPalettes = {}\n',
  })
  assert.deepEqual(problems, [])
})

test('arch-listeners: a raw addEventListener in a family controller fails; lifecycle.listen passes; stories and crosscut are exempt', () => {
  const failingRoot = architectureFixture({
    'src/components/toggle/toggle.ts': "export const createToggle = () => { document.addEventListener('click', () => {}) }\n",
  })
  const failing = listenerProblems(failingRoot)
  assert.equal(failing.length, 1)
  assert.match(failing[0].message, /D-57/)
  assert.match(failing[0].message, /lifecycle\.listen/)
  rmSync(failingRoot, { recursive: true, force: true })

  const passingRoot = architectureFixture({
    'src/components/toggle/toggle.ts': "export const createToggle = () => { lifecycle.listen(document, 'click', () => {}) }\n",
  })
  assert.deepEqual(listenerProblems(passingRoot), [])
  rmSync(passingRoot, { recursive: true, force: true })

  // A .stories.ts with a raw call is exempt.
  const storyRoot = architectureFixture({
    'src/components/toggle/toggle.stories.ts': "document.addEventListener('click', () => {})\n",
  })
  assert.deepEqual(listenerProblems(storyRoot), [])
  rmSync(storyRoot, { recursive: true, force: true })

  // The crosscut is out of scope.
  const crosscutRoot = architectureFixture({
    'src/controller-lifecycle/controller-lifecycle.ts': "export const x = () => { document.addEventListener('click', () => {}) }\n",
  })
  assert.deepEqual(listenerProblems(crosscutRoot), [])
  rmSync(crosscutRoot, { recursive: true, force: true })
})

test('arch-component-colors: a literal color in a component stylesheet fails; gradients of var() and currentColor pass', () => {
  const failingRoot = architectureFixture({
    'src/components/toggle/toggle.css': '.a { color: #fff; }\n',
  })
  const failing = notationProblems(failingRoot)
  assert.ok(failing.some(p => /literal color/.test(p.message)), failing.map(p => p.message).join('\n'))
  rmSync(failingRoot, { recursive: true, force: true })

  const gradientRoot = architectureFixture({
    'src/components/toggle/toggle.css': '.a { background: linear-gradient(to right, var(--y2-color-a), var(--y2-color-b)); }\n',
  })
  const gradientProblems = notationProblems(gradientRoot).filter(p => /literal color/.test(p.message))
  assert.deepEqual(gradientProblems, [])
  rmSync(gradientRoot, { recursive: true, force: true })

  const currentColorRoot = architectureFixture({
    'src/components/toggle/toggle.css': '.a { color: currentColor; }\n',
  })
  const ccProblems = notationProblems(currentColorRoot).filter(p => /literal color/.test(p.message))
  assert.deepEqual(ccProblems, [])
  rmSync(currentColorRoot, { recursive: true, force: true })
})

test('fallbacks-parse: a marked line yields its capability, line and reason', () => {
  const text = [
    'const size = popup.offsetWidth',
    '// FALLBACK(invoker-commands): Baseline 2025; the controller opens the dialog.',
    '/* FALLBACK(overlay): limited availability; the exit transition is skipped. */',
  ].join('\n')
  assert.deepEqual(parseFallbacks(text), {
    sites: [
      { line: 2, capability: 'invoker-commands', reason: 'Baseline 2025; the controller opens the dialog.' },
      { line: 3, capability: 'overlay', reason: 'limited availability; the exit transition is skipped.' },
    ],
    malformed: [],
  })
})

test('fallbacks-group: sites are listed by capability, then path and line', () => {
  const sites = [
    { path: 'src/select/select.css', line: 156, capability: 'overlay', reason: 'second' },
    { path: 'src/dialog/dialog.ts', line: 52, capability: 'invoker-commands', reason: 'opens' },
    { path: 'src/dialog/dialog.css', line: 45, capability: 'overlay', reason: 'first' },
  ]
  assert.deepEqual(groupByCapability(sites).map(([capability, group]) => [capability, group.map(site => site.reason)]), [
    ['invoker-commands', ['opens']],
    ['overlay', ['first', 'second']],
  ])
  assert.deepEqual(formatSites(sites), [
    'invoker-commands  src/dialog/dialog.ts:52  opens',
    'overlay  src/dialog/dialog.css:45  first',
    'overlay  src/select/select.css:156  second',
  ])
})

test('fallbacks-malformed: missing parentheses, an empty capability and an uppercase one are reported', () => {
  const { sites, malformed } = parseFallbacks([
    '// FALLBACK overlay: no parentheses',
    '// FALLBACK(): empty',
    '// FALLBACK(Overlay): uppercase',
    '// FALLBACK(overlay: unclosed',
  ].join('\n'))
  assert.deepEqual(sites, [])
  assert.deepEqual(malformed.map(({ line, problem }) => [line, problem]), [
    [1, 'missing parentheses'],
    [2, 'empty capability'],
    [3, 'capability is not lowercase kebab-case'],
    [4, 'missing closing parenthesis'],
  ])
})

test('fallbacks-scan: the walk reads every file and keeps a capability verbatim', () => {
  const dir = mkdtempSync(join(tmpdir(), 'y2-fallbacks-'))
  try {
    mkdirSync(join(dir, 'src', 'popup'), { recursive: true })
    writeFileSync(join(dir, 'src', 'popup', 'popup.ts'), '// FALLBACK(anchor-positioning): Baseline 2026; places it.\n')
    writeFileSync(join(dir, 'src', 'popup', 'popup.css'), '/* FALLBACK(overlay): limited availability. */\n// FALLBACK(anchor-positioning): Baseline 2026; the same capability.\n')
    const { sites, malformed } = findFallbacks(join(dir, 'src'), dir)
    assert.deepEqual(malformed, [])
    assert.deepEqual(sites.map(({ path, line, capability }) => [path, line, capability]), [
      ['src/popup/popup.css', 2, 'anchor-positioning'],
      ['src/popup/popup.ts', 1, 'anchor-positioning'],
      ['src/popup/popup.css', 1, 'overlay'],
    ])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('mutation-classify: a failing test kills, a passing one survives, an empty run proves nothing', () => {
  assert.equal(classify({ failed: 1, passed: 0 }), 'killed')
  assert.equal(classify({ failed: 2, passed: 5 }), 'killed')
  assert.equal(classify({ failed: 0, passed: 3 }), 'SURVIVED')
  assert.match(classify({ failed: 0, passed: 0 }), /^error: no test ran/)
})

test('mutation-list: matches and env are validated', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ui-list-'))
  try {
    const write = list => {
      const path = join(dir, 'x.mutations.json')
      writeFileSync(path, JSON.stringify(list))
      return path
    }
    const mutations = [{ id: 'a', criterion: 'c', file: 'f.css', find: 'x', replace: 'y', test: 't' }]
    const entry = extra => ({ tests: { t: { runner: 'node', file: 'f.mjs', name: '^x', ...extra } }, mutations })
    assert.equal(parseList(write(entry({ matches: 2, env: { UI_PACK: '1' } }))).tests.t.matches, 2)
    assert.throws(() => parseList(write(entry({ matches: 0 }))), /matches/)
    assert.throws(() => parseList(write(entry({ env: { UI_PACK: 1 } }))), /env\.UI_PACK/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('mutation-manifest: an unchanged entry is cached; a changed file, test or edit runs it', () => {
  const entry = { id: 'a', criterion: 'c', file: 'src/x/x.ts', edits: [{ find: 'x', replace: 'y' }], test: 't' }
  const test = { runner: 'node', file: 'src/x/x.test.mjs', name: '^x' }
  const key = entryKey(join(ROOT, 'src', 'x', 'x.mutations.json'), entry)
  assert.equal(key, 'src/x/x.mutations.json#a')
  const fingerprint = entryFingerprint(entry, test, 'source', 'test source')
  const keyed = { ...entry, key, fingerprint }
  const manifest = { [key]: fingerprint }
  assert.deepEqual(partitionCached([keyed], manifest), { cached: [keyed], pending: [] })
  // The mutated source changed.
  const changedSource = { ...keyed, fingerprint: entryFingerprint(entry, test, 'source changed', 'test source') }
  assert.deepEqual(partitionCached([changedSource], manifest), { cached: [], pending: [changedSource] })
  // The test that must notice changed.
  const changedTest = { ...keyed, fingerprint: entryFingerprint(entry, { ...test, name: '^y' }, 'source', 'test source') }
  assert.deepEqual(partitionCached([changedTest], manifest), { cached: [], pending: [changedTest] })
  // The edit changed.
  const changedEdit = { ...keyed, fingerprint: entryFingerprint({ ...entry, edits: [{ find: 'x', replace: 'z' }] }, test, 'source', 'test source') }
  assert.deepEqual(partitionCached([changedEdit], manifest), { cached: [], pending: [changedEdit] })
  // --all ignores the manifest.
  assert.deepEqual(partitionCached([keyed], manifest, true), { cached: [], pending: [keyed] })
})

test('mutation-manifest: a killed entry is kept and a survivor or an error is dropped', () => {
  const manifest = { a: '1', b: '2' }
  assert.deepEqual(nextManifest(manifest, [
    { key: 'a', fingerprint: '1', status: 'killed' },
    { key: 'b', fingerprint: '2', status: 'SURVIVED' },
    { key: 'c', fingerprint: '3', status: 'error: no test ran' },
  ]), { a: '1' })
  // A cached entry keeps its fingerprint.
  assert.deepEqual(nextManifest(manifest, [{ key: 'b', fingerprint: '2', status: 'cached' }]), manifest)
})

test('mutation-manifest: a missing, unreadable or older manifest is empty, and a saved one round-trips', () => {
  const dir = mkdtempSync(join(tmpdir(), 'y2-manifest-'))
  try {
    const path = join(dir, 'nested', 'manifest.json')
    assert.deepEqual(loadManifest(path), {})
    saveManifest(path, { b: '2', a: '1' })
    assert.deepEqual(loadManifest(path), { a: '1', b: '2' })
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(path, 'utf8')).entries), ['a', 'b'])
    writeFileSync(path, '{"version": 0, "entries": {"a": "1"}}')
    assert.deepEqual(loadManifest(path), {})
    writeFileSync(path, 'not json')
    assert.deepEqual(loadManifest(path), {})
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('mutation-pool: results keep the order of the tasks, whatever order they finish in', async () => {
  const delays = [30, 5, 20, 1, 10, 2]
  let active = 0
  let peak = 0
  const results = await runPool(delays, 2, async (delay, index) => {
    active += 1
    peak = Math.max(peak, active)
    await new Promise(resolve => setTimeout(resolve, delay))
    active -= 1
    return index
  })
  assert.deepEqual(results, [0, 1, 2, 3, 4, 5])
  assert.ok(peak <= 2, `the pool ran ${peak} tasks at once`)
  // The default stays in its declared bounds.
  assert.ok(defaultConcurrency() >= 1 && defaultConcurrency() <= 4)
})

test('mutation-pool: a failure starts no new task and waits for the running ones', async () => {
  const finished = []
  await assert.rejects(
    () => runPool([1, 2, 3, 4], 2, async value => {
      if (value === 2) throw new Error('boom')
      await new Promise(resolve => setTimeout(resolve, 10))
      finished.push(value)
      return value
    }),
    /boom/,
  )
  // Task 1 ran beside the failed task 2 and finished; tasks 3 and 4 never started.
  assert.deepEqual(finished, [1])
})

test('mutation-cache: a second run of an entry reports it cached, and it runs again after a change', () => {
  // A Node test of the entry, so the probe needs no browser: slider's import-sets-global.
  const dir = mkdtempSync(join(tmpdir(), 'y2-manifest-'))
  try {
    const manifest = join(dir, 'manifest.json')
    const runOnce = () => spawnSync(process.execPath, [join(ROOT, 'scripts', 'test-mutations.mjs'), 'slider', '--only', 'import-sets-global', '--manifest', manifest], { cwd: ROOT, encoding: 'utf8', timeout: 300_000, env: childEnv })
    const first = runOnce()
    assert.equal(first.status, 0, first.stderr)
    assert.match(first.stdout, /import-sets-global\s+Nothing runs on import\s+killed/)
    const second = runOnce()
    assert.equal(second.status, 0, second.stderr)
    assert.match(second.stdout, /import-sets-global\s+Nothing runs on import\s+cached/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('mutation-survivor: a no-op edit is classified SURVIVED, the command exits non-zero and no manifest is written', () => {
  // A pure Node test, so the probe needs no browser: the entry test of src/index.test.mjs.
  const path = join(ROOT, 'src', 'components', 'slider', 'test', 'slider.mutations.json')
  const original = readFileSync(path, 'utf8')
  const dir = mkdtempSync(join(tmpdir(), 'y2-manifest-'))
  const manifest = join(dir, 'manifest.json')
  const probe = `    {
      "id": "survivor-probe",
      "criterion": "probe",
      "file": "src/index.ts",
      "find": "export { createSlider } from './components/slider/slider.js'",
      "replace": "export { createSlider } from './components/slider/slider.js'",
      "test": "node-import-global"
    }`
  const index = original.lastIndexOf('\n  ]\n}')
  writeFileSync(path, original.slice(0, index) + ',\n' + probe + original.slice(index))
  try {
    const result = spawnSync(process.execPath, [join(ROOT, 'scripts', 'test-mutations.mjs'), 'slider', '--only', 'survivor-probe', '--manifest', manifest], { cwd: ROOT, encoding: 'utf8', timeout: 300_000, env: childEnv })
    assert.equal(result.status, 1, result.stderr)
    assert.match(result.stdout, /survivor-probe\s+probe\s+SURVIVED/, result.stderr)
    // A red run writes no manifest: the survivor runs again next time.
    assert.equal(existsSync(manifest), false, 'a survivor wrote the manifest')
  } finally {
    writeFileSync(path, original)
    rmSync(dir, { recursive: true, force: true })
  }
})

test('mutation-interrupt: SIGINT ends the run, restores the tree and removes the temporary copy', async () => {
  const tree = () => spawnSync('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8' }).stdout
  const before = tree()
  const copies = () => new Set(readdirSync(tmpdir()).filter(name => name.startsWith('y2-mutations-')))
  const copiesBefore = copies()
  const leftover = () => [...copies()].filter(name => !copiesBefore.has(name))
  const child = spawn(process.execPath, [join(ROOT, 'scripts', 'test-mutations.mjs'), 'badge'], { cwd: ROOT, env: childEnv, stdio: ['ignore', 'ignore', 'pipe'] })
  let stderr = ''
  child.stderr.on('data', chunk => { stderr += chunk })
  const closed = new Promise(resolve => child.on('close', resolve))

  // Interrupt once the run has reached its first observable step, the temporary copy, rather
  // than after a fixed delay: the handler is what restores and cleans up, wherever it lands.
  const startDeadline = Date.now() + 60_000
  while (leftover().length === 0 && Date.now() < startDeadline) await new Promise(resolve => setTimeout(resolve, 100))
  child.kill('SIGINT')

  const code = await closed
  assert.equal(code, 130, stderr)
  assert.equal(tree(), before, 'the working tree changed')
  // The handler removes the copy; poll briefly in case the filesystem is slow.
  const removalDeadline = Date.now() + 10_000
  while (leftover().length > 0 && Date.now() < removalDeadline) await new Promise(resolve => setTimeout(resolve, 100))
  assert.deepEqual(leftover(), [], 'a temporary copy was left behind')
})

test('otel-catalog: events come from the declarations with their detail fields, and dispatched-only events join them', () => {
  const sources = [{
    path: 'src/x/x.ts',
    text: `export interface XChangeDetail {
  /** Doc. */
  readonly value: string
  readonly count?: number
}
declare global {
  interface GlobalEventHandlersEventMap {
    'y2:x-change': CustomEvent<XChangeDetail>
    'y2:panel-close-request': CustomEvent<{ reason: string }>
  }
}
root.dispatchEvent(new CustomEvent<XChangeDetail>('y2:x-change', { bubbles: true, detail: { value: 'a', count: 1 } }))
root.dispatchEvent(new CustomEvent('y2:undeclared-change', { detail: {} }))
`,
  }]
  assert.deepEqual(eventCatalog(sources), [
    { event: 'y2:panel-close-request', component: 'panel', transition: 'close-request', fields: [] },
    { event: 'y2:undeclared-change', component: 'undeclared', transition: 'change', fields: [] },
    { event: 'y2:x-change', component: 'x', transition: 'change', fields: ['value', 'count'] },
  ])
})

test('otel-catalog: the error catalog reads the category union and the literal and templated codes', () => {
  const sources = [{
    path: 'src/y/y.ts',
    text: `export type YesteryearErrorCategory = 'invalid-markup' | 'invalid-argument' | 'invalid-state'
throw new YesteryearError('invalid-markup', 'y/not-a-thing', 'message')
throw new YesteryearError('invalid-argument', 'y/invalid-option', 'message')
throw new YesteryearError('invalid-state', \`\${component}/already-enhanced\`, 'message')
`,
  }]
  const catalog = errorCatalog(sources)
  assert.deepEqual(catalog.categories, ['invalid-markup', 'invalid-argument', 'invalid-state'])
  assert.deepEqual(catalog.codes, ['<component>/already-enhanced', 'y/invalid-option', 'y/not-a-thing'])
  assert.deepEqual([...catalog.byComponent.keys()], ['<component>', 'y'])
})

test('otel-catalog: the page check names a missing event or code', () => {
  const events = [{ event: 'y2:x-change', component: 'x', transition: 'change', fields: [] }]
  const errors = { categories: ['invalid-markup'], codes: ['x/nope'], byComponent: new Map([['x', ['x/nope']]]) }
  const complete = ['y2:x-change', 'invalid-markup', 'x/nope', 'y2.component', 'y2.transition', 'y2.detail.', 'y2.category', 'y2.code', 'y2.trigger'].join(' ')
  assert.deepEqual(catalogGaps(complete, events, errors), [])
  assert.deepEqual(catalogGaps('invalid-markup x/nope y2.component y2.transition y2.detail. y2.category y2.code y2.trigger', events, errors), ['y2:x-change'])
})

test('floor-report: the table names each engine, its floor build, version, features and failure', () => {
  const report = formatReport([
    { engine: 'chromium', standsFor: 'Chrome/Edge 130', version: '130.0.6723.31', features: { 'anchor positioning': true }, pages: { 'dialog: opens': true }, ok: true },
    { engine: 'webkit', standsFor: 'Safari 18.2', ok: false, error: 'did not launch' },
  ])
  assert.match(report, /\| chromium \| Chrome\/Edge 130 \| 130\.0\.6723\.31 \| anchor positioning: SUPPORTED \| ✓ dialog: opens \| pass \|/)
  assert.match(report, /\| webkit \| Safari 18\.2 \| did not launch \|/)
  assert.match(report, /\*\*fail\*\*: did not launch/)
  assert.equal(FLOOR.chromium.standsFor, 'Chrome/Edge 130')
})

test('measure-discovery: the controller set is the exports map\'s JS family subpaths, not its CSS subpaths', () => {
  const exportsMap = {
    '.': {},
    './styles.css': '',
    './styles/foundations.css': '',
    './package.json': '',
    './components/beta': {},
    './components/alpha': {},
    './components/alpha/style.css': '',
    './components/badge/style.css': '',
  }
  assert.deepEqual(controllerSubpaths(exportsMap), ['alpha', 'beta'])
  assert.deepEqual(cssFamilySubpaths(exportsMap), ['alpha', 'badge'])
  assert.deepEqual(controllerSubpaths({ '.': {} }), [])
  assert.deepEqual(cssFamilySubpaths({ '.': {}, './styles/foundations.css': '' }), [])
})

test('measure-css-budgets: the D-50 CSS budgets and the controller budgets are in force', () => {
  assert.equal(BUDGETS.stylesheet, 16 * 1024)
  assert.equal(BUDGETS.foundations, 3 * 1024)
  assert.equal(BUDGETS.windowChrome, 1.5 * 1024)
  assert.equal(BUDGETS.familyCss, 2 * 1024)
  assert.equal(BUDGETS.simple, 2 * 1024)
  assert.equal(BUDGETS.composite, 5 * 1024)
  assert.equal(BUDGETS.combined, 30 * 1024)
})

test('measure-tier-required: a discovered controller without a declared tier fails loudly', () => {
  const dist = mkdtempSync(join(tmpdir(), 'ui-measure-'))
  try {
    // The check runs before any graph is read, so the empty dist is enough.
    assert.throws(() => measure(dist, { './components/never-seen': {} }), /no tier declared for never-seen/)
  } finally {
    rmSync(dist, { recursive: true, force: true })
  }
})

test('measure-warning: a row warns only when it grew by more than both 5 % and 0.5 KB', () => {
  const row = gzip => ({ id: 'x', scenario: 'X', gzip })
  const baseline = was => ({ rows: { x: was } })
  // 4 %: under the share.
  assert.deepEqual(regressionWarnings({ rows: [row(1040)] }, baseline(1000)), [])
  // 6 % but 60 B: under the absolute floor.
  assert.deepEqual(regressionWarnings({ rows: [row(1060)] }, baseline(1000)), [])
  // 58 % and 600 B: over both.
  assert.deepEqual(regressionWarnings({ rows: [row(1624)] }, baseline(1024)), [{ id: 'x', scenario: 'X', was: 1024, now: 1624 }])
  // No baseline entry: silent.
  assert.deepEqual(regressionWarnings({ rows: [row(9999)] }, { rows: {} }), [])
})

test('measure-ceiling: an over-budget row is reported for the non-zero exit, a warning is not', () => {
  const report = {
    rows: [
      { id: 'warned', scenario: 'Warned', gzip: 4800, budget: 5120 },
      { id: 'over', scenario: 'Over', gzip: 6000, budget: 5120 },
    ],
  }
  assert.deepEqual(overBudget(report), [{ scenario: 'Over', gzip: 6000, budget: 5120 }])
  assert.equal(regressionWarnings(report, { rows: { warned: 1000 } }).length, 1)
})

test('behavior-catalog: node criteria are extracted from both quote styles, with apostrophes and skips handled', () => {
  const text = [
    "test('single quoted', () => {})",
    'test("double quoted with an apostrophe\'s value", () => {})',
    'test.skip("skipped", () => {})',
    "test.todo('todo', () => {})",
  ].join('\n')
  assert.deepEqual(nodeCriteria(text), ['single quoted', "double quoted with an apostrophe's value"])
})

test('behavior-catalog: browser criteria are the Story and StoryObj exports, verbatim', () => {
  const text = [
    'export const Plain: Story = {}',
    'export const WithType: StoryObj<typeof meta> = {}',
    'export const NotAnnotated = {}',
    'export const AlsoSkipped: Story = {}',
  ].join('\n')
  assert.deepEqual(browserCriteria(text), ['Plain', 'WithType', 'AlsoSkipped'])
})

test('behavior-catalog: a source path maps to its section and tier', () => {
  assert.deepEqual(groupSource('src/components/toggle/test/toggle.test.mjs'), { section: 'toggle', tier: 'node' })
  assert.deepEqual(groupSource('src/components/toggle/test/toggle-consumer.test.mjs'), { section: 'toggle', tier: 'consumer' })
  assert.deepEqual(groupSource('src/components/toggle/storybook/Toggle.stories.ts'), { section: 'toggle', tier: 'browser' })
  assert.deepEqual(groupSource('src/index.test.mjs'), { section: 'Package contract', tier: 'node' })
  assert.deepEqual(groupSource('testing/consumer.test.mjs'), { section: 'Cross-family proofs', tier: 'consumer' })
  assert.deepEqual(groupSource('examples/htmx/htmx.test.mjs'), { section: 'Example: htmx', tier: 'consumer' })
  assert.deepEqual(groupSource('scripts/scripts.test.mjs'), { section: 'Repository tooling', tier: 'node' })
  assert.equal(groupSource('src/components/toggle/toggle.ts'), null)
})

test('behavior-catalog: the generated region round-trips and detects a changed source', () => {
  const sources = [{ path: 'src/components/toggle/test/toggle.test.mjs', text: "test('first criterion', () => {})\n" }]
  const region = renderCatalog(behaviorCatalog(sources))
  const page = `${CATALOG_START}\n${region}\n${CATALOG_END}`
  assert.equal(generatedRegion(page), region)
  const changed = [{ path: sources[0].path, text: "test('second criterion', () => {})\n" }]
  assert.notEqual(renderCatalog(behaviorCatalog(changed)), region)
})

test('behavior-catalog: an indented backtick name resolves ${PAGE} against the file constant', () => {
  const text = [
    "const PAGE = 'toggle.html'",
    "    test(`controller-page ${PAGE}: works`, async () => {})",
  ].join('\n')
  assert.deepEqual(nodeCriteria(text), ['controller-page toggle.html: works'])
})

test('behavior-catalog: a backtick name with an unknown interpolation is skipped', () => {
  const text = [
    "const PAGE = 'toggle.html'",
    "    test(`controller-page ${OTHER}: works`, async () => {})",
    "    test(`no-js ${PAGE}: renders`, async () => {})",
  ].join('\n')
  assert.deepEqual(nodeCriteria(text), ['no-js toggle.html: renders'])
})
