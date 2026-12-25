// Lists the FALLBACK(<capability>) markers under src/:
//
//   npm run fallbacks
//
// One line per site: the capability, path:line and the reason after the marker. The markers keep
// the fallbacks for capabilities above the D-02 browser floor findable; a capability name is
// lowercase kebab-case and is reused verbatim for the same capability. A malformed marker is
// reported and exits non-zero.
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/** The shape of a capability name: lowercase kebab-case, so one name is one search term. */
export const CAPABILITY = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/

/**
 * Every FALLBACK marker in `text`, as `{ line, capability, reason }`, and every malformed one as
 * `{ line, marker, problem }`: a marker without its parentheses, an empty capability, or a
 * capability that is not lowercase kebab-case.
 */
export function parseFallbacks(text) {
  const sites = []
  const malformed = []
  for (const [index, line] of text.split('\n').entries()) {
    const lineNumber = index + 1
    for (const match of line.matchAll(/\bFALLBACK\b/g)) {
      const rest = line.slice(match.index + 'FALLBACK'.length)
      if (!rest.startsWith('(')) {
        malformed.push({ line: lineNumber, marker: 'FALLBACK', problem: 'missing parentheses' })
        continue
      }
      const close = rest.indexOf(')')
      if (close === -1) {
        malformed.push({ line: lineNumber, marker: rest.trim(), problem: 'missing closing parenthesis' })
        continue
      }
      const capability = rest.slice(1, close)
      // The convention separates the marker from its reason with a colon; a one-line CSS block
      // comment ends with `*/` after the reason.
      const reason = rest.slice(close + 1).replace(/\s*\*\/\s*$/, '').trim().replace(/^:\s*/, '')
      if (capability === '') {
        malformed.push({ line: lineNumber, marker: 'FALLBACK()', problem: 'empty capability' })
      } else if (!CAPABILITY.test(capability)) {
        malformed.push({ line: lineNumber, marker: `FALLBACK(${capability})`, problem: 'capability is not lowercase kebab-case' })
      } else {
        sites.push({ line: lineNumber, capability, reason })
      }
    }
  }
  return { sites, malformed }
}

/** `sites` by capability, in capability order, each group in path and line order. */
export function groupByCapability(sites) {
  const groups = new Map()
  for (const site of sites) {
    if (!groups.has(site.capability)) groups.set(site.capability, [])
    groups.get(site.capability).push(site)
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([capability, group]) => [capability, group.sort((a, b) => a.path.localeCompare(b.path) || a.line - b.line)])
}

/** One line per site: `capability  path:line  reason`, grouped by capability. */
export function formatSites(sites) {
  return groupByCapability(sites).flatMap(([capability, group]) =>
    group.map(site => `${capability}  ${site.path}:${site.line}  ${site.reason}`))
}

/** One line per malformed marker: `path:line  FALLBACK(...)  problem`. */
export function formatMalformed(malformed) {
  return malformed.map(({ path, line, marker, problem }) => `${path}:${line}  ${marker}  ${problem}`)
}

/** Every regular file under `directory`, recursively, as absolute paths. */
function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name)
    return entry.isDirectory() ? sourceFiles(path) : entry.isFile() ? [path] : []
  })
}

/**
 * The marked sites under `source` (default `src/`), each with its path relative to `root`, and
 * the malformed markers, both sorted by capability, path and line.
 */
export function findFallbacks(source = join(ROOT, 'src'), root = ROOT) {
  const sites = []
  const malformed = []
  for (const file of sourceFiles(source).sort()) {
    const text = readFileSync(file, 'utf8')
    if (text.includes('\u0000')) continue
    const path = relative(root, file).split('\\').join('/')
    const parsed = parseFallbacks(text)
    sites.push(...parsed.sites.map(site => ({ ...site, path })))
    malformed.push(...parsed.malformed.map(entry => ({ ...entry, path })))
  }
  const order = (a, b) => a.capability.localeCompare(b.capability) || a.path.localeCompare(b.path) || a.line - b.line
  return { sites: sites.sort(order), malformed: malformed.sort((a, b) => a.path.localeCompare(b.path) || a.line - b.line) }
}

function main() {
  const { sites, malformed } = findFallbacks()
  for (const line of formatSites(sites)) console.log(line)
  if (malformed.length === 0) return
  console.error(`The source has ${malformed.length} malformed FALLBACK marker${malformed.length === 1 ? '' : 's'}:`)
  for (const line of formatMalformed(malformed)) console.error(`  ${line}`)
  process.exitCode = 1
}

// Not run on import, so the exported functions stay testable on their own.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
