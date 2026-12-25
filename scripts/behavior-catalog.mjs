// Generates and checks the behavior catalog of the Behavior page from the behavioral criteria
// themselves: every `test('…')` name in the node tests and every `export const …: Story` in the
// stories. The catalog cannot drift from the shipped surface, because it is the surface.
//
//   node scripts/behavior-catalog.mjs --write   # rewrites the generated region of Behavior.mdx
//   node scripts/behavior-catalog.mjs           # checks it; npm run test:docs runs this
//
// The criteria are plain-language sentences (PR #339), so the catalog reads as a list of
// guarantees a consumer can observe. A generated Markdown table would fight the page's prose and
// the documentation gate's HTML-table contract, so the script owns one marked region of the MDX
// page and the check compares it byte for byte.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const PAGE = join(ROOT, '.storybook-native', 'Behavior.mdx')

export const CATALOG_START = '{/* behavior-catalog:start */}'
export const CATALOG_END = '{/* behavior-catalog:end */}'

// A walk that collects files under `dir` whose name matches `predicate`, with paths relative to
// `root` using forward slashes. Deterministic: results sorted by path.
function walkFiles(dir, root, predicate) {
  const found = []
  const walk = current => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.isFile() && predicate(entry.name)) {
        const relative = full.slice(root.length + 1).split(sep).join('/')
        found.push(relative)
      }
    }
  }
  if (statSync(dir, { throwIfNoEntry: false })?.isDirectory()) walk(dir)
  return found.sort()
}

/** Every source the catalog reads, as `{ path, text }`, in deterministic path order. */
export function behaviorSources(root = ROOT) {
  const paths = new Set()
  for (const name of ['src', 'testing', 'examples', 'scripts']) {
    for (const file of walkFiles(join(root, name), root, entry => entry.endsWith('.test.mjs'))) {
      paths.add(file)
    }
  }
  // The browser criteria live in the component stories, one per family.
  for (const family of readdirSync(join(root, 'src', 'components'), { withFileTypes: true })) {
    if (!family.isDirectory()) continue
    const storyDir = join(root, 'src', 'components', family.name, 'storybook')
    for (const file of walkFiles(storyDir, root, entry => entry.endsWith('.stories.ts'))) {
      paths.add(file)
    }
  }
  return [...paths].sort().map(path => ({ path, text: readFileSync(join(root, path), 'utf8') }))
}

// `test('…')` / `test("…")` / template-literal names, at any indentation. `test.skip` /
// `test.todo` are intentionally ignored. Template-literal names are resolved against the file's
// own `const PAGE = '…'` when they interpolate only `${PAGE}`; any other interpolation is
// skipped rather than guessed at, and a name with no interpolation is kept verbatim.
export function nodeCriteria(text) {
  const pageMatch = text.match(/\bconst\s+PAGE\s*=\s*(['"])([^'"]*)\1/)
  const pageValue = pageMatch ? pageMatch[2] : null
  const names = []
  for (const match of text.matchAll(/\btest(?:\.(skip|todo))?\s*\(\s*(['"`])((?:\\.|(?!\2)[^\n])*)\2/g)) {
    if (match[1]) continue
    const quote = match[2]
    const raw = match[3]
    if (quote === "'") {
      names.push(raw.replace(/\\'/g, "'").replace(/\\\\/g, '\\'))
      continue
    }
    if (quote === '"') {
      names.push(raw.replace(/\"/g, '"').replace(/\\\\/g, '\\'))
      continue
    }
    // Template literal: resolve ${PAGE} only.
    const interpolations = [...raw.matchAll(/\$\{([^}]+)\}/g)].map(item => item[1].trim())
    if (interpolations.length === 0) {
      names.push(raw.replace(/\\`/g, '`').replace(/\\\\/g, '\\'))
      continue
    }
    if (interpolations.every(item => item === 'PAGE') && pageValue !== null) {
      names.push(raw.replace(/\$\{PAGE\}/g, pageValue).replace(/\\`/g, '`').replace(/\\\\/g, '\\'))
      continue
    }
    // Unknown interpolation: skip this name rather than guessing.
  }
  return names
}

// `export const Name: Story` / `export const Name: StoryObj…` identifiers, verbatim.
export function browserCriteria(text) {
  return [...text.matchAll(/\bexport\s+const\s+([A-Za-z_$][\w$]*)\s*:\s*Story(?:Obj)?(?:<[^>]*>)?/g)]
    .map(match => match[1])
}

// Maps a source path to `{ section, tier }`, or null when the catalog does not read it.
export function groupSource(path) {
  const p = String(path).replace(/\\/g, '/')
  let match = p.match(/^src\/components\/([^/]+)\/storybook\/[^/]+\.stories\.ts$/)
  if (match) return { section: match[1], tier: 'browser' }
  match = p.match(/^src\/components\/([^/]+)\/test\/[^/]+-consumer\.test\.mjs$/)
  if (match) return { section: match[1], tier: 'consumer' }
  match = p.match(/^src\/components\/([^/]+)\/test\/[^/]+\.test\.mjs$/)
  if (match) return { section: match[1], tier: 'node' }
  if (p === 'src/index.test.mjs') return { section: 'Package contract', tier: 'node' }
  match = p.match(/^src\/([^/]+)\/[^/]+\.test\.mjs$/)
  if (match && match[1] !== 'components') return { section: match[1], tier: 'node' }
  if (/^src\/[^/]+\.test\.mjs$/.test(p)) return { section: 'Package contract', tier: 'node' }
  if (/^testing\/[^/]+\.test\.mjs$/.test(p)) return { section: 'Cross-family proofs', tier: 'consumer' }
  match = p.match(/^examples\/([^/]+)\//)
  if (match) return { section: `Example: ${match[1]}`, tier: 'consumer' }
  if (p === 'scripts/scripts.test.mjs' || /^scripts\/[^/]+\.test\.mjs$/.test(p)) {
    return { section: 'Repository tooling', tier: 'node' }
  }
  return null
}

function sectionRank(section) {
  if (section === 'Package contract') return 0
  if (section === 'Cross-family proofs') return 1
  if (section === 'Repository tooling') return 1000
  return 2
}

export function compareSections(a, b) {
  const rankDiff = sectionRank(a) - sectionRank(b)
  if (rankDiff !== 0) return rankDiff
  return String(a).localeCompare(String(b))
}

// Aggregates the sources into sections, each with its rows of `{ tier, criterion }`.
export function behaviorCatalog(sources) {
  const groups = new Map()
  const sections = new Set()
  for (const source of sources) {
    const group = groupSource(source.path)
    if (!group) continue
    const criteria = source.path.endsWith('.stories.ts')
      ? browserCriteria(source.text)
      : nodeCriteria(source.text)
    const key = `${group.section}\u0000${group.tier}`
    if (!groups.has(key)) groups.set(key, new Set())
    for (const criterion of criteria) groups.get(key).add(criterion)
    sections.add(group.section)
  }
  return [...sections]
    .sort(compareSections)
    .map(section => {
      const tiers = [...new Set(
        [...groups.keys()]
          .filter(key => key.startsWith(`${section}\u0000`))
          .map(key => key.split('\u0000')[1]),
      )].sort()
      const rows = []
      for (const tier of tiers) {
        for (const criterion of [...(groups.get(`${section}\u0000${tier}`) ?? [])].sort()) {
          rows.push({ tier, criterion })
        }
      }
      return { section, rows }
    })
    .filter(section => section.rows.length > 0)
}

function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** The generated region body, from the aggregated sections. */
export function renderCatalog(sections) {
  const row = ({ tier, criterion }) =>
    `    <tr><td>${escapeHtml(tier)}</td><td>\`${escapeHtml(criterion)}\`</td></tr>`
  const table = rows => [
    '<table>',
    '  <thead>',
    '    <tr><th>Tier</th><th>Criterion</th></tr>',
    '  </thead>',
    '  <tbody>',
    ...rows.map(row),
    '  </tbody>',
    '</table>',
  ].join('\n')
  return sections
    .map(section => [`## ${section.section}`, '', table(section.rows)].join('\n'))
    .join('\n\n')
}

/** The region of `page` between the markers, or null. */
export function generatedRegion(page) {
  const start = page.indexOf(CATALOG_START)
  const end = page.indexOf(CATALOG_END)
  if (start === -1 || end === -1 || end < start) return null
  return page.slice(start + CATALOG_START.length, end).replace(/^\n/, '').replace(/\n$/, '')
}

function main() {
  const sources = behaviorSources()
  const sections = behaviorCatalog(sources)
  const expected = renderCatalog(sections)
  const page = readFileSync(PAGE, 'utf8')
  if (process.argv.includes('--write')) {
    const start = page.indexOf(CATALOG_START)
    const end = page.indexOf(CATALOG_END)
    if (start === -1 || end === -1 || end < start) throw new Error(`${PAGE} has no ${CATALOG_START} … ${CATALOG_END} region`)
    writeFileSync(PAGE, page.slice(0, start + CATALOG_START.length) + `\n${expected}\n` + page.slice(end))
    const total = sections.reduce((sum, section) => sum + section.rows.length, 0)
    console.log(`Wrote ${total} criteria across ${sections.length} sections to Behavior.mdx.`)
    return
  }
  const actual = generatedRegion(page)
  if (actual === null) {
    console.error(`${PAGE} has no ${CATALOG_START} … ${CATALOG_END} region`)
    process.exitCode = 1
    return
  }
  if (actual !== expected) {
    console.error('The Behavior catalog is out of date. Run `node scripts/behavior-catalog.mjs --write`.')
    process.exitCode = 1
    return
  }
  const total = sections.reduce((sum, section) => sum + section.rows.length, 0)
  console.log(`The behavior catalog is current: ${total} criteria across ${sections.length} sections.`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()