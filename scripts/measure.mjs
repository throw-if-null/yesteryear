// Measures the payload of the built package against the payload budgets:
//
//   npm run build
//   npm run measure
//   npm run measure -- --check
//
// It reports the raw and the `gzip -9` size (D-04: no new dependency, so zlib at level 9) of
// dist/styles.css, of the selective module graph of each implemented controller in dist
// (its entry module plus every module its relative imports reach), of the two graphs combined
// with their shared modules counted once, and of the shipped fonts. The budgets are D-34 and D-35,
// which revise D-10 and D-26; `--check` exits non-zero when a scenario is over its budget, and CI
// runs it. The command is repeatable without `--check`.
import { gzipSync } from 'node:zlib'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/** The length of the `gzip -9` form of `data`, in bytes. */
export function gzipSize(data) {
  return gzipSync(data, { level: 9 }).length
}

/** Bytes as `1.5 KB`, with the one decimal the payload tables use. */
export function formatKib(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`
}

/**
 * The module graph of one built module in dist: the module itself and, breadth first,
 * every module its relative `.js` imports reach. Returns absolute paths, sorted.
 */
export function moduleGraph(entry) {
  const graph = [entry]
  for (let index = 0; index < graph.length; index += 1) {
    const source = readFileSync(graph[index], 'utf8')
    for (const specifier of source.matchAll(/['"](\.[^'"]*\.js)['"]/g)) {
      const imported = resolve(dirname(graph[index]), specifier[1])
      if (statSync(imported).isFile() && !graph.includes(imported)) graph.push(imported)
    }
  }
  return graph.sort()
}

/**
 * The gzip budget of each kind of scenario, in bytes: D-43 for the controllers (a simple one
 * 2 KB, a composite or popup one 5 KB, which supersedes D-34's 1.5 KB and 4.5 KB) and D-36 for the
 * combined set (20 KB, which supersedes D-34's 16 KB for that one ceiling) and D-35 for the
 * stylesheet (6.5 KB).
 */
export const BUDGETS = {
  stylesheet: 6.5 * 1024,
  simple: 2 * 1024,
  composite: 5 * 1024,
  combined: 20 * 1024,
}

/**
 * The payload report of a built package: one row per scenario, and the font payload. Each row
 * carries the raw and the gzip size of the scenario's files, minified builds, in bytes, and its
 * gzip budget.
 */
export function measure(dist) {
  const stylesheetSize = sizes([join(dist, 'styles.css')])
  const toggleGraph = moduleGraph(join(dist, 'toggle', 'toggle.js'))
  const dialogGraph = moduleGraph(join(dist, 'dialog', 'dialog.js'))
  const alertDialogGraph = moduleGraph(join(dist, 'alert-dialog', 'alert-dialog.js'))
  const toggleGroupGraph = moduleGraph(join(dist, 'toggle-group', 'toggle-group.js'))
  const toastGraph = moduleGraph(join(dist, 'toast', 'toast.js'))
  const menuGraph = moduleGraph(join(dist, 'dropdown-menu', 'dropdown-menu.js'))
  const selectGraph = moduleGraph(join(dist, 'select', 'select.js'))
  const sheetGraph = moduleGraph(join(dist, 'sheet', 'sheet.js'))
  const sliderGraph = moduleGraph(join(dist, 'slider', 'slider.js'))
  const tooltipGraph = moduleGraph(join(dist, 'tooltip', 'tooltip.js'))
  const toolbarGraph = moduleGraph(join(dist, 'toolbar', 'toolbar.js'))
  const dockedPanelGraph = moduleGraph(join(dist, 'docked-panel', 'docked-panel.js'))
  const toggle = sizes(toggleGraph)
  const dialog = sizes(dialogGraph)
  const alertDialog = sizes(alertDialogGraph)
  const toggleGroup = sizes(toggleGroupGraph)
  const toast = sizes(toastGraph)
  const menu = sizes(menuGraph)
  const select = sizes(selectGraph)
  const sheet = sizes(sheetGraph)
  const slider = sizes(sliderGraph)
  const tooltip = sizes(tooltipGraph)
  const toolbar = sizes(toolbarGraph)
  const dockedPanel = sizes(dockedPanelGraph)
  const combined = sizes([...new Set([...toggleGraph, ...dialogGraph, ...alertDialogGraph, ...toggleGroupGraph, ...toastGraph, ...menuGraph, ...selectGraph, ...sheetGraph, ...sliderGraph, ...tooltipGraph, ...toolbarGraph, ...dockedPanelGraph])])
  const fonts = fontSizes(join(dist, 'fonts'))
  const row = (kind, scenario, size) => ({ scenario, ...size, budget: BUDGETS[kind] })
  return {
    rows: [
      row('stylesheet', 'dist/styles.css (tokens, both themes, all components)', stylesheetSize),
      row('simple', 'Toggle graph (toggle.js, controller-lifecycle.js, yesteryear-error.js)', toggle),
      row('simple', 'Dialog graph (dialog.js, controller-lifecycle.js, yesteryear-error.js)', dialog),
      row('simple', 'Alert dialog graph (alert-dialog.js, controller-lifecycle.js, yesteryear-error.js)', alertDialog),
      row('composite', 'ToggleGroup graph (toggle-group.js, controller-lifecycle.js, yesteryear-error.js)', toggleGroup),
      row('composite', 'Toast graph (toast.js, controller-lifecycle.js, yesteryear-error.js)', toast),
      row('composite', 'DropdownMenu graph (dropdown-menu.js, positioning.js, controller-lifecycle.js, yesteryear-error.js)', menu),
      row('composite', 'Select graph (select.js, positioning.js, controller-lifecycle.js, yesteryear-error.js)', select),
      row('simple', 'Sheet graph (sheet.js, controller-lifecycle.js, yesteryear-error.js)', sheet),
      row('simple', 'Slider graph (slider.js, controller-lifecycle.js, yesteryear-error.js)', slider),
      row('composite', 'Tooltip graph (tooltip.js, positioning.js, controller-lifecycle.js, yesteryear-error.js)', tooltip),
      row('composite', 'Toolbar graph (toolbar.js, controller-lifecycle.js, yesteryear-error.js)', toolbar),
      row('simple', 'DockedPanel graph (docked-panel.js, controller-lifecycle.js, yesteryear-error.js)', dockedPanel),
      row('combined', 'All twelve controllers, shared modules once', combined),
    ],
    fonts,
  }
}

/** The rows of `report` whose gzip size is over their budget, with both numbers. */
export function overBudget(report) {
  return report.rows
    .filter(row => row.gzip > row.budget)
    .map(({ scenario, gzip, budget }) => ({ scenario, gzip, budget }))
}

function sizes(files) {
  const raw = files.reduce((total, file) => total + statSync(file).size, 0)
  const gzip = files.reduce((total, file) => total + gzipSize(readFileSync(file)), 0)
  return { files: files.map(file => relative(ROOT, file)), raw, gzip }
}

/** The shipped font payload: all files, and the Latin subsets a retro page downloads. */
export function fontSizes(fonts) {
  const woff2 = readdirSync(fonts).filter(name => name.endsWith('.woff2'))
  const latin = woff2.filter(name => /-latin-\d/.test(name))
  return {
    all: sizes(woff2.map(name => join(fonts, name))),
    latin: sizes(latin.map(name => join(fonts, name))),
  }
}

function missing(path, built) {
  if (!statSync(path, { throwIfNoEntry: false })) {
    throw new Error(`${relative(ROOT, path)} is missing: run \`${built}\` first.`)
  }
}

function main() {
  missing(join(ROOT, 'dist', 'styles.css'), 'npm run build')
  missing(join(ROOT, 'dist', 'index.js'), 'npm run build')
  const report = measure(join(ROOT, 'dist'))
  const width = Math.max(...report.rows.map(row => row.scenario.length))
  console.log('Payload of the built package, minified, gzip -9:\n')
  for (const row of report.rows) {
    const over = row.gzip > row.budget ? '  OVER BUDGET' : ''
    console.log(`${row.scenario.padEnd(width)}  raw ${formatKib(row.raw).padStart(8)}  gzip ${formatKib(row.gzip).padStart(8)}  budget ${formatKib(row.budget).padStart(8)}${over}`)
  }
  console.log(`\nFonts, shipped woff2: ${formatKib(report.fonts.all.raw)} in ${report.fonts.all.files.length} files.`)
  console.log(`Fonts a Latin retro page downloads: ${formatKib(report.fonts.latin.raw)} in ${report.fonts.latin.files.length} files.`)
  if (!process.argv.includes('--check')) return
  const over = overBudget(report)
  if (over.length === 0) {
    console.log('\nEvery scenario is within its budget.')
    return
  }
  console.error('\nOver budget:')
  for (const row of over) console.error(`  ${row.scenario}: ${row.gzip} B > ${row.budget} B`)
  process.exitCode = 1
}

// Not run on import, so the exported functions stay testable without dist/.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
