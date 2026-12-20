// Generates and checks the OpenTelemetry catalog of the Observability page from the TypeScript
// declarations, so that it cannot drift from the shipped surface: the `y2:` events of the
// GlobalEventHandlersEventMap declarations (with their detail fields) and the error model's
// categories and literal codes.
//
//   node scripts/otel-catalog.mjs --write   # rewrites the generated region of Observability.mdx
//   node scripts/otel-catalog.mjs           # checks it; npm run test:docs runs this
//
// A generated Markdown table would fight the page's prose and the documentation gate's HTML-table
// contract, so the script owns one marked region of the MDX page and the check compares it.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const PAGE = join(ROOT, '.storybook-native', 'Observability.mdx')

export const CATALOG_START = '<!-- otel-catalog:start -->'
export const CATALOG_END = '<!-- otel-catalog:end -->'

/** Every TypeScript source of the package, as `{ path, text }`. */
export function packageSources(root = ROOT) {
  return readdirSync(join(root, 'src'), { recursive: true })
    .filter(file => file.endsWith('.ts') && !file.endsWith('.d.ts') && !file.endsWith('.test.mjs'))
    .map(file => ({ path: join('src', file), text: readFileSync(join(root, 'src', file), 'utf8') }))
}

// The transition vocabulary of D-24, longest first, so a hyphenated one wins over its suffix.
const TRANSITIONS = ['close-request', 'change']

/** The component and the transition of a `y2:` event type. */
export function eventParts(type) {
  const name = type.replace(/^y2:/, '')
  const transition = TRANSITIONS.find(candidate => name === candidate || name.endsWith(`-${candidate}`)) ?? name.slice(name.lastIndexOf('-') + 1)
  return { component: name.slice(0, Math.max(0, name.length - transition.length - 1)), transition }
}

/** The detail fields of an interface declared in `text`, or `[]`. */
function detailFields(text, type) {
  const match = text.match(new RegExp(`export interface ${type}[^{]*\\{([\\s\\S]*?)\\n\\}`))
  if (!match) return []
  return [...match[1].matchAll(/^\s+(?:readonly )?(\w+)\??:/gm)].map(field => field[1])
}

/**
 * The events the package dispatches or declares, as `{ event, component, transition, fields }`,
 * sorted: each `'y2:...': CustomEvent<Detail>` of a GlobalEventHandlersEventMap declaration joined
 * with the fields of its Detail interface, and each dispatched `'y2:...'` the map does not declare.
 */
export function eventCatalog(sources) {
  const events = new Map()
  for (const { text } of sources) {
    for (const match of text.matchAll(/'(y2:[a-z-]+)'\s*:\s*CustomEvent<([^>]+)>/g)) {
      // An inline detail type (`{ reason: string }`) has no interface to read fields from.
      events.set(match[1], /^\w+$/.test(match[2]) ? detailFields(text, match[2]) : [])
    }
    for (const match of text.matchAll(/new CustomEvent(?:<[^>]*>)?\('(y2:[a-z-]+)'/g)) {
      if (!events.has(match[1])) events.set(match[1], [])
    }
  }
  return [...events.entries()]
    .map(([event, fields]) => ({ event, ...eventParts(event), fields }))
    .sort((a, b) => a.event.localeCompare(b.event))
}

/**
 * The error model, as `{ categories, codes }`: the categories of the YesteryearErrorCategory
 * union, and every code a `new YesteryearError(...)` names, literal or as the template pattern
 * `<component>/already-enhanced`, sorted and grouped by component.
 */
export function errorCatalog(sources) {
  const text = sources.map(source => source.text).join('\n')
  const union = text.match(/export type YesteryearErrorCategory =([^\n]+)/)?.[1] ?? ''
  const categories = [...union.matchAll(/'([a-z-]+)'/g)].map(match => match[1])
  const codes = new Set()
  for (const match of text.matchAll(/new YesteryearError\(\s*'[a-z-]+'\s*,\s*(?:'([^']+)'|`([^`]+)`)/g)) {
    const code = match[1] ?? match[2].replace(/\$\{[^}]+\}/g, '<component>')
    codes.add(code)
  }
  const sorted = [...codes].sort()
  const byComponent = new Map()
  for (const code of sorted) {
    const component = code.split('/')[0]
    if (!byComponent.has(component)) byComponent.set(component, [])
    byComponent.get(component).push(code)
  }
  return { categories, codes: sorted, byComponent }
}

/** The attribute names the bridge sets, as the page documents them. */
export const ATTRIBUTES = [
  ['y2.component', 'The component of the event, such as `toggle-group`.'],
  ['y2.transition', 'The transition, such as `change` or `close-request`.'],
  ['y2.detail.<field>', 'One attribute per `detail` field: a primitive as is, an array or object as JSON.'],
  ['y2.category', 'The error model category of a recorded error, such as `invalid-markup`.'],
  ['y2.code', 'The error model code, such as `toggle/not-a-button`.'],
  ['y2.trigger', 'The id of the element whose activation announced a toast.'],
]

/** The generated region: the attribute table, the event table and the error model table. */
export function renderCatalog(events, errors) {
  const row = (...cells) => `    <tr>${cells.map(cell => `<td>${cell}</td>`).join('')}</tr>`
  const table = (head, rows) => [
    '<table>',
    '  <thead>',
    `    <tr>${head.map(cell => `<th>${cell}</th>`).join('')}</tr>`,
    '  </thead>',
    '  <tbody>',
    ...rows,
    '  </tbody>',
    '</table>',
  ].join('\n')
  return [
    '### Attribute names',
    '',
    table(['Attribute', 'Meaning'], ATTRIBUTES.map(([name, meaning]) => row(`\`${name}\``, meaning))),
    '',
    '### Events',
    '',
    'One span per `y2:` transition, named `y2.<component>.<transition>`.',
    '',
    table(
      ['Event', 'Component', 'Transition', 'Detail attributes'],
      events.map(event => row(
        `\`${event.event}\``,
        `\`${event.component}\``,
        `\`${event.transition}\``,
        ['`y2.component`', '`y2.transition`', ...event.fields.map(field => `\`y2.detail.${field}\``)].join(', '),
      )),
    ),
    '',
    '### Error model',
    '',
    `The categories are ${errors.categories.map(category => `\`${category}\``).join(', ')}. A recorded
error span carries the category and the code of the \`YesteryearError\` the consumer caught, and the
exception event OTel's \`recordException\` adds.`,
    '',
    table(
      ['Component', 'Codes'],
      [...errors.byComponent.entries()].map(([component, codes]) => row(`\`${component}\``, codes.map(code => `\`${code}\``).join(', '))),
    ),
  ].join('\n')
}

/** The region of `page` between the markers, or null. */
export function generatedRegion(page) {
  const start = page.indexOf(CATALOG_START)
  const end = page.indexOf(CATALOG_END)
  if (start === -1 || end === -1 || end < start) return null
  return page.slice(start + CATALOG_START.length, end).replace(/^\n/, '').replace(/\n$/, '')
}

/** The catalog names `page` lacks: an event, category, code or attribute. */
export function catalogGaps(page, events, errors) {
  const gaps = []
  for (const { event } of events) if (!page.includes(event)) gaps.push(event)
  for (const category of errors.categories) if (!page.includes(category)) gaps.push(category)
  for (const code of errors.codes) if (!page.includes(code)) gaps.push(code)
  for (const [name] of ATTRIBUTES) if (!page.includes(name.replace('<field>', ''))) gaps.push(name)
  return gaps
}

function main() {
  const sources = packageSources()
  const events = eventCatalog(sources)
  const errors = errorCatalog(sources)
  const page = readFileSync(PAGE, 'utf8')
  if (process.argv.includes('--write')) {
    const region = generatedRegion(page)
    if (region === null) throw new Error(`${PAGE} has no ${CATALOG_START} … ${CATALOG_END} region`)
    writeFileSync(PAGE, page.replace(region, `\n${renderCatalog(events, errors)}\n`))
    console.log(`Wrote ${events.length} events and ${errors.codes.length} codes to Observability.mdx.`)
    return
  }
  const gaps = catalogGaps(page, events, errors)
  if (gaps.length > 0) {
    console.error(`The Observability page is cataloged from the declarations and misses ${gaps.length} name(s):`)
    for (const gap of gaps) console.error(`  ${gap}`)
    console.error('Run `node scripts/otel-catalog.mjs --write`.')
    process.exitCode = 1
    return
  }
  console.log(`The Observability catalog is current: ${events.length} events, ${errors.categories.length} categories, ${errors.codes.length} codes.`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
