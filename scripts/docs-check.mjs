// Validates the published documentation:
//
//   npm run test:docs
//
// The MDX pages in .storybook-native/ are the deployed documentation, and README and the contract
// pages are the repository's. The checks are the ones a change can break: the sections the page
// template requires, copyable canonical markup, HTML tables only (docs/native-contract.md fixes
// that Storybook's MDX renders no Markdown tables), no pre-release wording or placeholder import,
// local links that resolve, a page for every exported controller, and a tokens page that lists
// every semantic token. It reads the repository, is deterministic, and names every failure.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const PAGES = join(ROOT, '.storybook-native')

// The pages that are not component pages, so the component template does not apply to them.
const NON_COMPONENT_PAGES = ['Tokens.mdx', 'Observability.mdx', 'Behavior.mdx', 'AuthRecipes.mdx', 'AccountRecipes.mdx', 'EditorRecipes.mdx', 'PostListRecipes.mdx', 'AccountSettingsRecipes.mdx', 'AuthorProfileRecipes.mdx', 'NewsletterRecipes.mdx', 'SearchRecipes.mdx']

// The sections of the component page template that every component page has. Forms and
// Controller are conditional in docs/native-contract.md and are checked where they apply.
export const REQUIRED_SECTIONS = [
  '## Markup',
  '## Classes and attributes',
  '## Accessible name and keyboard',
  '## Without JavaScript',
  '## Browser caveats',
  '## Migrating from 0.7',
]

// Wording that describes a past state of the package, or a placeholder a consumer cannot copy.
export const STALE_PATTERNS = [
  { pattern: /<entry>/, what: 'the <entry> import placeholder' },
  { pattern: /…\s*\/native/, what: 'the …/native.js import placeholder' },
  { pattern: /not published/i, what: 'pre-release wording' },
  { pattern: /published with the 1\.0\.0 release/, what: 'pre-release wording' },
  { pattern: /until the 1\.0\.0 release/, what: 'pre-release wording' },
  { pattern: /stays out of package\.json/, what: 'pre-release wording' },
  { pattern: /React Storybook/, what: 'the removed React Storybook' },
  { pattern: /both Storybooks/, what: 'the removed React Storybook' },
]

/**
 * The 1-based line numbers of Markdown tables in `mdx`: a row line followed by a delimiter line.
 * The pages write tables as HTML, which Storybook's MDX renders and Markdown tables it does not.
 */
export function markdownTables(mdx) {
  const lines = mdx.split('\n')
  const found = []
  for (let index = 0; index < lines.length - 1; index += 1) {
    if (/^\|/.test(lines[index]) && /^\|[-|: ]+\|?$/.test(lines[index + 1])) found.push(index + 1)
  }
  return found
}

/** Every stale wording match in `files`, as `{ path, line, what }`, with `path` relative to `root`. */
export function staleWording(files, root = '') {
  const found = []
  for (const { path, text } of files) {
    for (const [index, line] of text.split('\n').entries()) {
      for (const { pattern, what } of STALE_PATTERNS) {
        if (pattern.test(line)) found.push({ path: root ? join(root, path) : path, line: index + 1, what })
      }
    }
  }
  return found
}

/**
 * The local link targets of `files` that do not resolve: a relative `[text](target)` or
 * `[text](target#anchor)` resolves against the file's directory, and an absolute `http(s)` link is
 * an intentional repository or external URL and is not checked here.
 */
export function brokenLinks(files, exists = existsSync) {
  const broken = []
  for (const { path, text } of files) {
    for (const [, target] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^(https?:|mailto:|#)/.test(target)) continue
      const file = target.split('#')[0]
      if (file === '') continue
      const resolved = normalize(join(dirname(path), file))
      if (!exists(resolved)) broken.push({ path, target })
    }
  }
  return broken
}

/** The section headings `mdx` lacks from `required`. */
export function missingSections(mdx, required = REQUIRED_SECTIONS) {
  return required.filter(section => !mdx.split('\n').includes(section))
}

/** The first fenced code block after `## Markup`, or null. */
function markupFence(mdx) {
  const lines = mdx.split('\n')
  const start = lines.indexOf('## Markup')
  if (start === -1) return null
  const end = lines.findIndex((line, index) => index > start && line.startsWith('## '))
  const section = lines.slice(start, end === -1 ? undefined : end)
  const open = section.findIndex(line => line.startsWith('```'))
  return open === -1 ? null : section[open].slice(3).trim()
}

/**
 * The component pages whose Markup section has no copyable HTML fence, as `{ page, error }`: a
 * page without a `## Markup` section is reported by missingSections instead.
 */
export function markupGaps(pages) {
  const gaps = []
  for (const { page, text } of pages) {
    if (!text.split('\n').includes('## Markup')) continue
    const language = markupFence(text)
    if (language !== 'html') gaps.push({ page, error: `the Markup section opens a ${language === null ? 'missing' : `\`\`\`${language}`} fence, not \`\`\`html` })
  }
  return gaps
}

/**
 * The `./components/<family>` JavaScript subpaths without a page: a page of the same name, letters and case
 * aside (`toggle-group` is `ToggleGroup.mdx`), that has a `## Controller` section.
 */
export function controllerGaps(subpaths, pages) {
  const normalizeName = name => name.replace(/\.mdx$/, '').replace(/-/g, '').toLowerCase()
  const gaps = []
  for (const subpath of subpaths.filter(path => /^\.\/components\/[^/]+$/.test(path))) {
    const family = subpath.replace('./components/', '')
    const page = pages.find(({ page }) => normalizeName(page) === normalizeName(family))
    if (!page) gaps.push({ family, error: 'has no page' })
    else if (!page.text.split('\n').includes('## Controller')) gaps.push({ family, error: `its page ${page.page} has no Controller section` })
  }
  return gaps
}

/** The semantic tokens of `tokensCss` that the tokens page never names, exactly or by a `prefix*`. */
export function missingTokens(tokensCss, tokensPage) {
  const declared = new Set(tokensCss.match(/--y2-[a-z0-9-]+(?=\s*:)/g) ?? [])
  const globs = (tokensPage.match(/--y2-[a-z0-9-]+\*/g) ?? []).map(glob => glob.slice(0, -1))
  return [...declared]
    .filter(token => !token.startsWith('--y2-palette-'))
    .filter(token => !tokensPage.includes(token) && !globs.some(prefix => token.startsWith(prefix)))
}

function readPages() {
  const componentPages = []
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (entry.name.endsWith('.mdx')) componentPages.push({ page: entry.name, text: readFileSync(path, 'utf8'), path })
    }
  }
  walk(join(ROOT, 'src', 'components'))
  return [
    ...readdirSync(PAGES)
      .filter(name => name.endsWith('.mdx'))
      .map(page => ({ page, text: readFileSync(join(PAGES, page), 'utf8'), path: join(PAGES, page) })),
    ...componentPages,
  ]
}

const relative = path => path.slice(ROOT.length + 1)

function main() {
  const pages = readPages()
  const documented = pages.map(({ path, text }) => ({ path: relative(path), text }))
  const markdown = [
    ...documented,
    { path: 'README.md', text: readFileSync(join(ROOT, 'README.md'), 'utf8') },
    { path: join('docs', 'native-contract.md'), text: readFileSync(join(ROOT, 'docs', 'native-contract.md'), 'utf8') },
    { path: join('docs', 'migration', 'guide.md'), text: readFileSync(join(ROOT, 'docs', 'migration', 'guide.md'), 'utf8') },
  ]
  const components = pages.filter(({ page }) => !NON_COMPONENT_PAGES.includes(page))
  const { exports } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  const subpaths = Object.keys(exports).filter(subpath => /^\.\/components\/[^/]+$/.test(subpath))
  const tokensPage = pages.find(({ page }) => page === 'Tokens.mdx')
  assertExists(tokensPage, 'Tokens.mdx is missing')

  const failures = [
    ...documented.flatMap(({ path, text }) => markdownTables(text).map(line => `${path}:${line}: a Markdown table; write an HTML <table>`)),
    ...staleWording(markdown).map(({ path, line, what }) => `${path}:${line}: ${what}`),
    ...brokenLinks(documented.map(({ path, text }) => ({ path: join(ROOT, path), text }))).map(({ path, target }) => `${relative(path)}: the link ${target} does not resolve`),
    ...components.flatMap(({ page, text }) => missingSections(text).map(section => `.storybook-native/${page}: no "${section}" section`)),
    ...markupGaps(components).map(({ page, error }) => `.storybook-native/${page}: ${error}`),
    ...controllerGaps(subpaths, pages).map(({ family, error }) => `./components/${family}: ${error}`),
    ...missingTokens(readFileSync(join(ROOT, 'src', 'tokens', 'tokens.css'), 'utf8'), tokensPage.text)
      .map(token => `.storybook-native/Tokens.mdx: the token ${token} is not documented`),
  ]
  if (failures.length > 0) {
    console.error(`The documentation has ${failures.length} problem${failures.length === 1 ? '' : 's'}:`)
    for (const failure of failures) console.error(`  ${failure}`)
    process.exitCode = 1
    return
  }
  console.log(`The documentation is valid: ${components.length} component pages, ${subpaths.length} controller subpaths, ${markdown.length} files checked.`)
}

function assertExists(value, message) {
  if (value === undefined) throw new Error(message)
}

// Not run on import, so the exported functions stay testable on their own.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
