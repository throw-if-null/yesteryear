// Enforces the architecture rules ESLint cannot express:
//
//   npm run arch-check
//
// It walks src/**/*.ts with the TypeScript Compiler API and asserts the import layering: a
// component family imports only crosscuts (and its own modules), a crosscut imports no family,
// and the graph has no cycle. src/index.ts is the root: it may import everything, but only a
// family's entry module, never a deep internal. It parses every component stylesheet with
// PostCSS and asserts the token discipline: a component reads only semantic tokens that
// tokens.css declares (or the family's own --y2-<family>-* hooks), never a palette token.
// Every problem is reported with its file and line, and the command exits non-zero.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import postcss from 'postcss'
import ts from 'typescript'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/**
 * The shared modules under src/: every family may import them, and they import each other but no
 * family. yesteryear-error is also the package's public error model; the others are internal.
 */
export const CROSSCUTS = new Set(['controller-lifecycle', 'positioning', 'realm', 'yesteryear-error'])

// The modules src/index.ts publishes that are not named after their folder. An export of
// src/index.ts is semver contract (AGENTS.md), so adding one is a deliberate decision.
const PUBLIC_MODULES = new Set(['themes/retro.ts'])

/** Every .ts file under `root`/src, sorted, as absolute paths. */
export function sourceFiles(root) {
  const found = []
  const walk = directory => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (entry.name.endsWith('.ts')) found.push(path)
    }
  }
  walk(join(root, 'src'))
  return found.sort()
}

/** The module specifiers `sourceFile` imports or re-exports, with their 1-based line. */
export function moduleReferences(sourceFile) {
  const references = []
  const add = (node, specifier) => references.push({
    specifier,
    line: sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1,
  })
  const visit = node => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node))
      && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      add(node.moduleSpecifier, node.moduleSpecifier.text)
    } else if (ts.isCallExpression(node)
      && node.expression.kind === ts.SyntaxKind.ImportKeyword
      && node.arguments.length === 1 && ts.isStringLiteral(node.arguments[0])) {
      add(node.arguments[0], node.arguments[0].text)
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  return references
}

/**
 * The absolute path `specifier` names from `fromFile`, or null when it is not a relative import
 * or names no module. A relative import is written with the emitted `.js` extension and resolves
 * to the `.ts` source beside it (AGENTS.md).
 */
export function resolveModule(fromFile, specifier, exists = existsSync) {
  if (!specifier.startsWith('.')) return null
  const target = resolve(dirname(fromFile), specifier)
  const candidates = target.endsWith('.js')
    ? [target.slice(0, -'.js'.length) + '.ts']
    : [target, `${target}.ts`, join(target, 'index.ts')]
  return candidates.find(candidate => exists(candidate)) ?? null
}

/** The import graph of `files`: a map from absolute path to { path, sourceFile, references, edges }. */
export function importGraph(files) {
  const modules = new Map()
  for (const path of files) {
    const text = readFileSync(path, 'utf8')
    const sourceFile = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
    modules.set(path, { path, sourceFile, references: moduleReferences(sourceFile), edges: [] })
  }
  for (const module of modules.values()) {
    for (const reference of module.references) {
      const target = resolveModule(module.path, reference.specifier)
      reference.target = target
      if (target && modules.has(target)) module.edges.push({ ...reference, to: target })
    }
  }
  return modules
}

/**
 * The role of `path` under `root`: `root` for src/index.ts, `story` for a *.stories.ts, and
 * `crosscut` or `family` for a module in a folder of src.
 */
export function moduleRole(root, path) {
  const parts = relative(join(root, 'src'), path).split(sep)
  if (parts.length === 1) return { role: 'root', folder: null }
  // A component family lives under src/components/; a crosscut and a foundation at the root.
  const folder = parts[0] === 'components' ? parts[1] : parts[0]
  if (path.endsWith('.stories.ts')) return { role: 'story', folder }
  return { role: CROSSCUTS.has(folder) ? 'crosscut' : 'family', folder }
}

/** Every .css file under `root`/src that a component owns: all but the tokens and the themes. */
export function cssFiles(root) {
  const found = []
  const walk = directory => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (entry.name.endsWith('.css')) found.push(path)
    }
  }
  walk(join(root, 'src'))
  return found
    .filter(path => {
      const parts = relative(join(root, 'src'), path).split(sep)
      return !(parts[0] === 'tokens' || parts[0] === 'themes')
    })
    .sort()
}

const display = (root, path) => relative(root, path).split(sep).join('/')

function problem(rule, root, path, line, message) {
  return { rule, file: display(root, path), line, message }
}

/** The import, cycle and index problems of the graph, as { rule, file, line, message }. */
export function graphProblems(root, modules) {
  const problems = []
  for (const module of modules.values()) {
    const { role, folder } = moduleRole(root, module.path)
    if (role === 'root' || role === 'story') continue
    for (const reference of module.references) {
      if (!reference.specifier.startsWith('.')) continue
      if (!reference.target) {
        problems.push(problem('import-resolve', root, module.path, reference.line,
          `${reference.specifier} does not resolve to a module`))
        continue
      }
      const target = moduleRole(root, reference.target)
      if (target.role === 'root') {
        problems.push(problem('import-root', root, module.path, reference.line,
          `${display(root, module.path)} imports the package root ${display(root, reference.target)}; the root imports families, not the reverse`))
      } else if (target.folder === folder) {
        continue
      } else if (role === 'family' && target.role === 'family') {
        problems.push(problem('import-graph', root, module.path, reference.line,
          `the family ${folder} imports the family ${target.folder} (${display(root, reference.target)}); depend on a crosscut or the published capability, never a sibling's internals (COMPOSE-1)`))
      } else if (role === 'crosscut' && target.role === 'family') {
        problems.push(problem('crosscut-direction', root, module.path, reference.line,
          `the crosscut ${folder} imports the family ${target.folder} (${display(root, reference.target)}); the dependency arrow points families to crosscuts`))
      }
    }
  }
  return problems
}

/** The import cycles of the graph, one problem per back edge. */
export function cycleProblems(root, modules) {
  const problems = []
  const state = new Map()
  const stack = []
  const visit = path => {
    state.set(path, 'visiting')
    stack.push(path)
    for (const edge of modules.get(path).edges) {
      if (state.get(edge.to) === 'visiting') {
        const cycle = stack.slice(stack.indexOf(edge.to)).map(module => display(root, module))
        problems.push(problem('import-cycle', root, path, edge.line,
          `the import cycle ${[...cycle, cycle[0]].join(' -> ')}`))
      } else if (!state.has(edge.to)) {
        visit(edge.to)
      }
    }
    stack.pop()
    state.set(path, 'done')
  }
  for (const path of modules.keys()) if (!state.has(path)) visit(path)
  return problems
}

/**
 * The problems of src/index.ts: every export names a folder's entry module
 * (<folder>/<folder>.ts) or a module in PUBLIC_MODULES.
 */
export function indexProblems(root, modules) {
  const path = join(root, 'src', 'index.ts')
  const index = modules.get(path)
  if (!index) return [problem('index-entry', root, path, 1, 'src/index.ts is missing')]
  const problems = []
  for (const reference of index.references) {
    if (!reference.specifier.startsWith('.')) {
      problems.push(problem('index-entry', root, path, reference.line,
        `${reference.specifier} is not a module of src/`))
      continue
    }
    if (!reference.target) {
      problems.push(problem('index-entry', root, path, reference.line,
        `${reference.specifier} does not resolve to a module`))
      continue
    }
    const name = display(join(root, 'src'), reference.target)
    const { folder } = moduleRole(root, reference.target)
    // The entry module of a family is <folder>/<folder>.ts, wherever the family sits.
    if ((folder && name.endsWith(`${folder}/${folder}.ts`)) || PUBLIC_MODULES.has(name)) continue
    problems.push(problem('index-entry', root, path, reference.line,
      `exports ${name}, which is not the entry module of its folder; src/index.ts exports only family entry modules, never deep internals`))
  }
  return problems
}

/** The --y2-* declarations of `tokensCss`. */
export function declaredTokens(tokensCss) {
  const declared = new Set()
  postcss.parse(tokensCss).walkDecls(declaration => {
    if (declaration.prop.startsWith('--')) declared.add(declaration.prop)
  })
  return declared
}

/**
 * The token problems of every component stylesheet: a palette read, or a --y2-* read that
 * tokens.css does not declare and that is neither the family's own hook (--y2-<family>-*) nor a
 * property the stylesheet declares itself (the y2__ internal marker among them, D-38).
 */
export function cssProblems(root) {
  const declared = declaredTokens(readFileSync(join(root, 'src', 'tokens', 'tokens.css'), 'utf8'))
  const problems = []
  for (const path of cssFiles(root)) {
    const parts = relative(join(root, 'src'), path).split(sep)
    const family = parts.length > 1 ? (parts[0] === 'components' ? parts[1] : parts[0]) : null
    const stylesheet = postcss.parse(readFileSync(path, 'utf8'), { from: path })
    const local = new Set()
    stylesheet.walkDecls(declaration => {
      if (declaration.prop.startsWith('--')) local.add(declaration.prop)
    })
    stylesheet.walkDecls(declaration => {
      for (const [, name] of declaration.value.matchAll(/var\(\s*(--[\w-]+)/g)) {
        if (!name.startsWith('--y2-')) continue
        const line = declaration.source.start.line
        if (name.startsWith('--y2-palette-')) {
          problems.push(problem('css-tokens', root, path, line,
            `reads the palette token ${name}; a component reads only semantic tokens (AGENTS.md)`))
        } else if (!declared.has(name) && !local.has(name) && !(family && name.startsWith(`--y2-${family}-`))) {
          problems.push(problem('css-tokens', root, path, line,
            `reads ${name}, which tokens.css does not declare`))
        }
      }
    })
  }
  return problems
}

/**
 * The color-notation problems of the authored token pipeline: src/tokens/tokens.css and
 * src/themes/retro.css must use only oklch(...) (including the oklch(from ...) relative form),
 * color-mix(in oklab, ...), var(...) references and the transparent/currentColor/none/inherit
 * keywords. Any other color function or notation is reported per declaration (D-55). The exported
 * palette API data stays hex by D-55's boundary, but that is TypeScript, not CSS, so this check
 * scopes to the stylesheet layer and never scans .ts files.
 */
export function notationProblems(root) {
  const targets = ['src/tokens/tokens.css', 'src/themes/retro.css']
  const problems = []
  for (const relativePath of targets) {
    const path = join(root, relativePath)
    if (!existsSync(path)) continue
    const stylesheet = postcss.parse(readFileSync(path, 'utf8'), { from: path })
    stylesheet.walkDecls(declaration => {
      const value = declaration.value
      // Non-color declarations (numbers, lengths, fonts, ...) are outside this rule's scope.
      if (!/(#|\b(rgb|rgba|hsl|hsla|lab|lch|oklch|color-mix|transparent|currentColor)\b)/i.test(value)) return
      const line = declaration.source.start.line
      let message = null
      if (/#/.test(value)) {
        message = `uses a #-hex color (${value}); D-55 requires oklch-authored roles (see GitHub issue #358 for the deferred OKLCH-mixing evaluation)`
      } else if (/\brgba?\s*\(/i.test(value)) {
        message = `uses rgb()/rgba() (${value}); D-55 requires oklch-authored roles (see GitHub issue #358 for the deferred OKLCH-mixing evaluation)`
      } else if (/\bhsla?\s*\(/i.test(value)) {
        message = `uses hsl()/hsla() (${value}); D-55 requires oklch-authored roles (see GitHub issue #358 for the deferred OKLCH-mixing evaluation)`
      } else if (/\blab\s*\(/i.test(value)) {
        message = `uses lab() (${value}); D-55 requires oklch-authored roles (see GitHub issue #358 for the deferred OKLCH-mixing evaluation)`
      } else if (/\blch\s*\(/i.test(value)) {
        message = `uses lch() (${value}); D-55 requires oklch-authored roles (see GitHub issue #358 for the deferred OKLCH-mixing evaluation)`
      } else {
        for (const match of value.matchAll(/color-mix\s*\(\s*in\s+(\w+)/gi)) {
          if (match[1].toLowerCase() !== 'oklab') {
            message = `uses color-mix(in ${match[1]}, ...) (${value}); D-55 keeps the OKLab derivation space (see GitHub issue #358)`
            break
          }
        }
      }
      if (!message) {
        const allowed = /^(oklch|color-mix|var)\s*\(/i.test(value.trim())
          || /^(transparent|currentColor|none|inherit)$/i.test(value.trim())
        if (!allowed) {
          message = `uses an unsupported color notation (${value}); D-55 allows only oklch(...), color-mix(in oklab, ...), var(...), or transparent/currentColor/none/inherit (see GitHub issue #358)`
        }
      }
      if (message) {
        problems.push(problem('css-notation', root, path, line, message))
      }
    })
  }

  // Component stylesheets may carry no literal color values: they read semantic tokens through
  // var(...) (D-55 token discipline, AGENTS.md). A literal #hex/rgb()/rgba()/hsl()/hsla()/lab()/lch()
  // that is not inside a var() is reported.
  const stripVarBalanced = value => {
    let out = ''
    let i = 0
    while (i < value.length) {
      if (value.startsWith('var', i) && value[i + 3] === '(') {
        let depth = 0
        let j = i
        while (j < value.length) {
          if (value[j] === '(') depth++
          else if (value[j] === ')') { depth--; if (depth === 0) { j++; break } }
          j++
        }
        i = j
      } else {
        out += value[i]
        i++
      }
    }
    return out
  }
  const componentCss = cssFiles(root).filter(p => {
    const parts = relative(join(root, 'src'), p).split(sep)
    return parts[0] === 'components'
  })
  for (const path of componentCss) {
    const stylesheet = postcss.parse(readFileSync(path, 'utf8'), { from: path })
    stylesheet.walkDecls(declaration => {
      const value = declaration.value
      const stripped = stripVarBalanced(value)
      const line = declaration.source.start.line
      let message = null
      if (/#/.test(stripped)) {
        message = `uses a literal color (${value}); components read only semantic tokens (AGENTS.md, D-55)`
      } else if (/\brgba?\s*\(/i.test(stripped)) {
        message = `uses a literal color (${value}); components read only semantic tokens (AGENTS.md, D-55)`
      } else if (/\bhsla?\s*\(/i.test(stripped)) {
        message = `uses a literal color (${value}); components read only semantic tokens (AGENTS.md, D-55)`
      } else if (/\blab\s*\(/i.test(stripped)) {
        message = `uses a literal color (${value}); components read only semantic tokens (AGENTS.md, D-55)`
      } else if (/\blch\s*\(/i.test(stripped)) {
        message = `uses a literal color (${value}); components read only semantic tokens (AGENTS.md, D-55)`
      }
      if (message) {
        problems.push(problem('css-notation', root, path, line, message))
      }
    })
  }
  return problems
}

/**
 * The problems of component family controllers that register listeners through a raw
 * `addEventListener`: D-57 requires `lifecycle.listen`, which binds the lifecycle's signal by
 * construction. Stories are exempt (they add demo listeners) and the crosscut is out of scope.
 */
export function addEventListenerProblems(root) {
  const problems = []
  const files = sourceFiles(root).filter(path => {
    const parts = relative(join(root, 'src'), path).split(sep)
    return parts[0] === 'components' && !path.endsWith('.stories.ts')
  })
  for (const path of files) {
    const text = readFileSync(path, 'utf8')
    const sourceFile = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
    const visit = node => {
      if (ts.isCallExpression(node)
        && ts.isPropertyAccessExpression(node.expression)
        && node.expression.name.text === 'addEventListener') {
        const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1
        problems.push(problem('no-addEventListener', root, path, line,
          `registers a listener with a raw addEventListener; use lifecycle.listen so destroy() removes it (D-57)`))
      }
      ts.forEachChild(node, visit)
    }
    visit(sourceFile)
  }
  return problems
}

// Aliases for callers that name the rule differently (D-57).
export const listenerProblems = addEventListenerProblems
export const rawListenerProblems = addEventListenerProblems
export const listenerDoorProblems = addEventListenerProblems

/** Every architecture problem under `root`, with the counts the summary prints. */
export function checkArchitecture(root) {
  const files = sourceFiles(root)
  const modules = importGraph(files)
  const problems = [
    ...graphProblems(root, modules),
    ...cycleProblems(root, modules),
    ...indexProblems(root, modules),
    ...cssProblems(root),
    ...notationProblems(root),
    ...addEventListenerProblems(root),
  ]
  return {
    modules: modules.size,
    imports: [...modules.values()].reduce((count, module) => count + module.edges.length, 0),
    stylesheets: cssFiles(root).length,
    problems,
  }
}

function main() {
  const { modules, imports, stylesheets, problems } = checkArchitecture(ROOT)
  if (problems.length > 0) {
    console.error(`The architecture has ${problems.length} problem${problems.length === 1 ? '' : 's'}:`)
    for (const { rule, file, line, message } of problems) console.error(`  ${file}:${line}: [${rule}] ${message}`)
    process.exitCode = 1
    return
  }
  console.log(`The architecture is valid: ${modules} modules, ${imports} imports, ${stylesheets} stylesheets.`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
