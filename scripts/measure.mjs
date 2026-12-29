// Measures the payload of the built package against the payload budgets:
//
//   npm run build
//   npm run measure
//   npm run measure -- --check
//   npm run measure -- --update
//
// It reports the raw and the `gzip -9` size (D-04: no new dependency, so zlib at level 9) of
// dist/styles.css, of the selective CSS exports (foundations, window chrome and each family
// stylesheet), of the selective module graph of every controller the package exports (its entry
// module plus every module its relative imports reach), of all those graphs combined with their
// shared modules counted once, and of the shipped fonts.
//
// The numbers are a conservative sum of separately gzipped modules, not a network payload: each
// module is compressed alone and the sizes are added, so the figure overstates what a consumer
// downloads (one HTTP response gzips the whole concatenation better), and the combined figure
// counts each shared module once. D-50's budgets are the complete stylesheet 16 KB, foundations
// 3 KB, window chrome 1.5 KB and each family stylesheet 2 KB. A controller tier budget is D-43's
// (simple 2 KB, composite or popup 5 KB) and the combined ceiling is D-58's (35 KB); `--check`
// exits non-zero when a scenario is over its budget, and CI runs it.
//
// Beside the hard ceiling, D-10's regression warning compares each row with the approved baseline
// in scripts/measure-baseline.json and reports growth over both 5% and 0.5 KB, without failing.
// `--update` records the current numbers as the approved baseline.
import { gzipSync } from 'node:zlib'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const BASELINE = join(ROOT, 'scripts', 'measure-baseline.json')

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
 * The gzip budget of each kind of scenario, in bytes: D-50 for the complete stylesheet (16 KB),
 * foundations (3 KB), window chrome (1.5 KB) and each family stylesheet (2 KB); D-43 for the
 * controllers (a simple one 2 KB, a composite or popup one 5 KB) and D-58 for the combined set
 * (35 KB).
 */
export const BUDGETS = {
  stylesheet: 16 * 1024,
  foundations: 3 * 1024,
  windowChrome: 1.5 * 1024,
  familyCss: 2 * 1024,
  simple: 2 * 1024,
  composite: 5 * 1024,
  combined: 35 * 1024,
}

const CONTROLLER_SUBPATH = /^\.\/components\/([^/]+)$/
const CSS_FAMILY_SUBPATH = /^\.\/components\/([^/]+)\/style\.css$/

/** The family names of the exports map's `./components/<family>` JS subpaths: the controller set. */
export function controllerSubpaths(exports) {
  return Object.keys(exports)
    .map(subpath => subpath.match(CONTROLLER_SUBPATH)?.[1])
    .filter(family => family !== undefined)
    .sort()
}

/** The family names of the exports map's `./components/<family>/style.css` CSS subpaths. */
export function cssFamilySubpaths(exports) {
  return Object.keys(exports)
    .map(subpath => subpath.match(CSS_FAMILY_SUBPATH)?.[1])
    .filter(family => family !== undefined)
    .sort()
}

/**
 * The tier of each controller graph. It is a judgment (D-31), not something the build derives: a
 * simple controller owns one element's state, a composite or popup one owns several, builds DOM
 * or carries a shared crosscut. A new controller must declare its tier here, and measurement
 * fails loudly until it does.
 */
export const TIERS = {
  'alert-dialog': 'simple',
  'code-block': 'simple',
  'combobox': 'composite',
  'password-input': 'simple',
  'popover': 'composite',
  'dialog': 'simple',
  'docked-panel': 'simple',
  'dropdown-menu': 'composite',
  'file-upload': 'composite',
  'select': 'composite',
  'sheet': 'simple',
  'slider': 'simple',
  'table-of-contents': 'simple',
  'tag-input': 'composite',
  'markdown-editor': 'composite',
  'toast': 'composite',
  'toggle': 'simple',
  'toggle-group': 'composite',
  'toolbar': 'composite',
  'tooltip': 'composite',
}

/** `dropdown-menu` as `DropdownMenu`: the display name of a family. */
const displayName = family => family.split('-').map(part => part[0].toUpperCase() + part.slice(1)).join('')

/** The label of one graph: its entry module first, then the modules it reaches. */
const graphLabel = (entry, graph) => [basename(entry), ...graph.filter(file => file !== entry).map(file => basename(file))].join(', ')

/** The package's exports map, read from package.json. */
function packageExports() {
  return JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).exports
}

/**
 * The payload report of a built package: one row per scenario, and the font payload. Each row
 * carries an `id`, the raw and the gzip size of the scenario's files, minified builds, in bytes,
 * and its gzip budget. Every selective CSS export of `exports` is one scenario, every
 * `./components/<family>` JS export is one controller graph, plus the complete stylesheet and the
 * combined set.
 */
export function measure(dist, exports = packageExports()) {
  const subpaths = controllerSubpaths(exports)
  const untiered = subpaths.filter(family => TIERS[family] === undefined)
  if (untiered.length > 0) {
    throw new Error(`no tier declared for ${untiered.join(', ')}: add it to TIERS (simple or composite, D-31, D-43)`)
  }
  const cssFamilies = cssFamilySubpaths(exports)
  // The entry is the subpath's export target, so a moved source tree needs no list here.
  const entryOf = family => {
    const target = exports[`./components/${family}`]?.import
    if (typeof target !== 'string') throw new Error(`the exports map has no import target for ./components/${family}`)
    return join(dist, target.replace(/^\.\/dist\//, ''))
  }
  const cssPath = subpath => {
    const target = exports[subpath]
    if (typeof target !== 'string') throw new Error(`the exports map has no string target for ${subpath}`)
    return join(dist, target.replace(/^\.\/dist\//, ''))
  }
  const graphs = subpaths.map(family => moduleGraph(entryOf(family)))
  const combined = sizes([...new Set(graphs.flat())])
  const fonts = fontSizes(join(dist, 'fonts'))
  const row = (kind, id, scenario, size) => ({ id, scenario, ...size, budget: BUDGETS[kind] })
  return {
    rows: [
      row('stylesheet', 'stylesheet', 'dist/styles.css (tokens, all palettes, all components)', sizes([join(dist, 'styles.css')])),
      row('foundations', 'foundations', 'dist/styles/foundations.css (tokens, palettes and fonts)', sizes([cssPath('./styles/foundations.css')])),
      row('windowChrome', 'window-chrome', 'dist/styles/window-chrome.css (shared window chrome)', sizes([cssPath('./styles/window-chrome.css')])),
      ...cssFamilies.map(family => row(
        'familyCss',
        `css:${family}`,
        `dist/components/${family}/style.css (${displayName(family)} styles)`,
        sizes([cssPath(`./components/${family}/style.css`)]),
      )),
      ...subpaths.map((family, index) => row(
        TIERS[family],
        family,
        `${displayName(family)} graph (${graphLabel(entryOf(family), graphs[index])})`,
        sizes(graphs[index]),
      )),
      row('combined', 'combined', `All ${subpaths.length} controllers, shared modules once`, combined),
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

/**
 * The D-10 regression warnings of `report` against `baseline`, the approved gzip size of each
 * row's id: a row that grew by more than both 5 % and 0.5 KB of its baseline, with old and new
 * sizes. A warning never fails the command.
 */
export function regressionWarnings(report, baseline) {
  const warnings = []
  for (const row of report.rows) {
    const was = baseline.rows?.[row.id]
    if (typeof was !== 'number') continue
    const growth = row.gzip - was
    if (growth > was * 0.05 && growth > 0.5 * 1024) {
      warnings.push({ id: row.id, scenario: row.scenario, was, now: row.gzip })
    }
  }
  return warnings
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
  console.log('Payload of the built package, minified, gzip -9 per module and summed:\n')
  for (const row of report.rows) {
    const over = row.gzip > row.budget ? '  OVER BUDGET' : ''
    console.log(`${row.scenario.padEnd(width)}  raw ${formatKib(row.raw).padStart(8)}  gzip ${formatKib(row.gzip).padStart(8)}  budget ${formatKib(row.budget).padStart(8)}${over}`)
  }
  console.log(`\nFonts, shipped woff2: ${formatKib(report.fonts.all.raw)} in ${report.fonts.all.files.length} files.`)
  console.log(`Fonts a Latin retro page downloads: ${formatKib(report.fonts.latin.raw)} in ${report.fonts.latin.files.length} files.`)

  if (process.argv.includes('--update')) {
    const baseline = { note: 'Approved graph sizes in gzip bytes. Update with `npm run measure -- --update` after a deliberate change.', rows: Object.fromEntries(report.rows.map(row => [row.id, row.gzip])) }
    writeFileSync(BASELINE, JSON.stringify(baseline, null, 2) + '\n')
    console.log(`\nRecorded the baseline in ${relative(ROOT, BASELINE)}.`)
    return
  }

  // D-10's regression warning: reported, never failing.
  const warnings = regressionWarnings(report, JSON.parse(readFileSync(BASELINE, 'utf8')))
  for (const warning of warnings) {
    console.warn(`\nwarning: ${warning.scenario} grew from ${warning.was} B to ${warning.now} B (D-10: over 5 % and 0.5 KB). Review it, then record it with --update if it is intended.`)
  }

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
