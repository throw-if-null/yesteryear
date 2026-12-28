// Feature: the native build. Boundary: the modules `npm run build` writes to dist/, read as
// files and imported as a consumer imports them. Run `npm run build` first.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { COMPONENTS } from '../testing/components-manifest.mjs'
import { TIERS, controllerSubpaths } from '../scripts/measure.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const SRC = fileURLToPath(new URL('.', import.meta.url))
const DIST = fileURLToPath(new URL('../dist/', import.meta.url))
const ENTRY = new URL('../dist/index.js', import.meta.url).href

assert.ok(existsSync(fileURLToPath(ENTRY)), 'dist/index.js is missing: run `npm run build` first')

const modules = readdirSync(DIST, { recursive: true }).filter(file => file.endsWith('.js')).sort()
const read = file => readFileSync(join(DIST, file), 'utf8')

// Runs `probe` in a new Node process, where no module is cached yet and no test has changed a
// global, and returns the JSON value it resolves to. `probe` cannot use this module's scope. The
// value travels on file descriptor 3, so that output of the imported modules cannot corrupt it.
function inNewNode(probe, ...args) {
  const source = `import { writeSync } from 'node:fs'
    writeSync(3, JSON.stringify(await (${probe})(...${JSON.stringify(args)})))`
  const { status, output, stderr } = spawnSync(process.execPath, ['--input-type=module', '--eval', source], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe', 'pipe'],
  })
  assert.equal(status, 0, stderr)
  return JSON.parse(output[3])
}

test('package-exports: the entry, every component subpath and the stylesheet resolve', () => {
  for (const file of ['dist/index.js', 'dist/index.d.ts', 'dist/styles.css']) {
    assert.ok(existsSync(join(ROOT, file)), `${file} is missing`)
  }
  assert.ok(readdirSync(join(ROOT, 'dist/fonts')).some(file => file.endsWith('.woff2')))
  const { exports } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  assert.deepEqual(exports['.'], { types: './dist/index.d.ts', import: './dist/index.js' })
  assert.deepEqual(exports['./styles.css'], './dist/styles.css')
  for (const [subpath, target] of Object.entries(exports)) {
    if (subpath === '.') continue
    const paths = typeof target === 'string' ? [target] : [target.types, target.import]
    for (const path of paths) assert.ok(existsSync(join(ROOT, path)), `${subpath} resolves to a missing ${path}`)
  }
})

test('native-output-framework-free', () => {
  const framework = /^(react|react-dom|@base-ui\/react)(\/|$)/
  for (const file of modules) {
    const { importedFiles } = ts.preProcessFile(read(file), true, true)
    for (const { fileName } of importedFiles) assert.doesNotMatch(fileName, framework, `${file} imports ${fileName}`)
  }
})

test('native-import-without-dom', () => {
  const result = inNewNode(async entry => {
    // Every own property of globalThis, of each object or function it holds, and of each of their
    // prototypes, so that a patched built-in counts as a changed global.
    function snapshot() {
      const objects = new Map([[globalThis, 'globalThis']])
      for (const key of Reflect.ownKeys(globalThis)) {
        const { value } = Object.getOwnPropertyDescriptor(globalThis, key)
        if (value === null || (typeof value !== 'object' && typeof value !== 'function')) continue
        if (!objects.has(value)) objects.set(value, String(key))
        const prototype = Object.getOwnPropertyDescriptor(value, 'prototype')?.value
        if (prototype && !objects.has(prototype)) objects.set(prototype, `${String(key)}.prototype`)
      }
      const properties = new Map()
      for (const [object, name] of objects) {
        for (const key of Reflect.ownKeys(object)) {
          properties.set(`${name}.${String(key)}`, Object.getOwnPropertyDescriptor(object, key))
        }
      }
      return properties
    }
    const same = (a, b) =>
      ['value', 'get', 'set', 'writable', 'enumerable', 'configurable'].every(field => Object.is(a[field], b[field]))

    const hasDom = typeof window !== 'undefined' || typeof document !== 'undefined'
    // The first pass makes Node create the globals it defines lazily (undici's global dispatcher).
    snapshot()
    const before = snapshot()
    await import(entry)
    const after = snapshot()
    const changed = [...new Set([...before.keys(), ...after.keys()])].filter(
      name => !before.has(name) || !after.has(name) || !same(before.get(name), after.get(name)),
    )
    return { hasDom, changed }
  }, ENTRY)

  assert.equal(result.hasDom, false)
  assert.deepEqual(result.changed, [])
})

test('native-declarations', () => {
  for (const file of modules) {
    const declarations = file.replace(/\.js$/, '.d.ts')
    assert.ok(existsSync(join(DIST, declarations)), `${file} has no ${declarations}`)
  }
})

test('native-modules-mirror-source: each emitted module is one source module', () => {
  assert.ok(modules.includes('index.js'))
  for (const file of modules) {
    const source = file.replace(/\.js$/, '.ts')
    assert.ok(existsSync(join(SRC, source)), `${file} has no src/${source}`)
  }
})

// The registries a new controller must register itself in, pinned to the shipped surface: the
// packed probe table and the measure tiers. Both hard lists have drifted behind package.json
// before; this guard runs in every family pull request's mandated local check.
test('registration: every public controller subpath is probed and measured', () => {
  const { exports } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  const controllers = controllerSubpaths(exports).sort()
  assert.ok(controllers.length > 0, 'no controller subpaths discovered')
  assert.deepEqual(
    Object.keys(COMPONENTS).sort(),
    controllers,
    'a controller subpath is missing from testing/components-manifest.mjs (the packed probe table)',
  )
  for (const family of controllers) {
    assert.ok(TIERS[family] !== undefined, `${family} declares no measure tier in scripts/measure.mjs`)
  }
})


test('no-logging: importing the entry writes nothing and installs no handler', () => {
  const result = inNewNode(async entry => {
    const calls = []
    const watch = (object, method, name) => {
      const original = object[method]
      object[method] = function (...args) {
        calls.push(name)
        return original.apply(this, args)
      }
    }
    for (const method of Object.keys(console)) {
      if (typeof console[method] === 'function') watch(console, method, `console.${method}`)
    }
    watch(process.stdout, 'write', 'process.stdout.write')
    watch(process.stderr, 'write', 'process.stderr.write')
    for (const method of ['on', 'addListener', 'once', 'prependListener', 'prependOnceListener']) {
      watch(process, method, `process.${method}`)
    }
    watch(process, 'setUncaughtExceptionCaptureCallback', 'process.setUncaughtExceptionCaptureCallback')
    // Stand-ins for the browser's global event targets, so that a module that installs a handler
    // only where it finds a DOM is caught too.
    const targets = { window: new EventTarget(), document: new EventTarget() }
    Object.assign(globalThis, targets, { self: targets.window })
    for (const [name, target] of Object.entries(targets)) watch(target, 'addEventListener', `${name}.addEventListener`)
    globalThis.addEventListener = (...args) => targets.window.addEventListener(...args)

    await import(entry)

    const handlerProperties = Object.entries(targets).flatMap(([name, target]) =>
      Object.keys(target).filter(key => key.startsWith('on')).map(key => `${name}.${key}`),
    )
    return [...calls, ...handlerProperties]
  }, ENTRY)

  assert.deepEqual(result, [])
})

// The Classes and attributes tables of the component pages are the public contract's list (D-38):
// the test reads them, so the documentation is the source of truth and no second list goes stale.
test('class-contract: every documented class and hook is styled, and every styled selector is documented or marked internal', () => {
  const css = read('styles.css')
  const documented = new Set()
  const pageFiles = [
    ...readdirSync(join(ROOT, '.storybook-native')).filter(name => name.endsWith('.mdx')).map(name => join(ROOT, '.storybook-native', name)),
    ...readdirSync(join(ROOT, 'src', 'components')).flatMap(family =>
      readdirSync(join(ROOT, 'src', 'components', family, 'storybook'))
        .filter(name => name.endsWith('.mdx'))
        .map(name => join(ROOT, 'src', 'components', family, 'storybook', name))),
  ]
  for (const file of pageFiles) {
    const mdx = readFileSync(file, 'utf8')
    for (const row of mdx.matchAll(/<tr><td>(.*?)<\/td>/g)) {
      for (const name of row[1].match(/(?<![-\w])y2-[a-z0-9-]+/g) ?? []) documented.add(name)
    }
  }
  assert.ok(documented.size >= 50, `the component pages documented only ${documented.size} classes`)

  // Every documented class appears in the built stylesheet.
  for (const name of documented) {
    assert.match(css, new RegExp(`\\.${name}(?![a-z0-9-])`), `${name} is documented but not styled`)
  }

  // Every class the stylesheet styles is documented or carries the internal marker.
  const styled = new Set(css.match(/\.y2-[a-z0-9-]+/g)?.map(match => match.slice(1)) ?? [])
  for (const name of styled) {
    assert.ok(documented.has(name) || name.startsWith('y2-__'), `${name} is styled but neither documented nor marked internal`)
  }

  // No keyframe is documented, so each carries the internal marker.
  for (const name of css.match(/@keyframes y2-[a-z0-9-]+/g) ?? []) {
    assert.match(name, /^@keyframes y2-__/, `${name} is not marked internal`)
  }

  // The retro theme is the only theme (D-39): no selector reads a theme attribute, and no
  // second theme can be restored inside a subtree.
  assert.doesNotMatch(css, /data-theme/, 'the stylesheet reads a theme attribute')
  assert.doesNotMatch(css, /data-mode/, 'the stylesheet reads a mode attribute')

  // The configuration attributes and state hooks the stylesheet reads are the documented ones
  // (D-01); native and ARIA state is public by web standard, not by this list.
  for (const hook of [
    'data-y2-variant', 'data-y2-size', 'data-y2-tone', 'data-y2-side', 'data-y2-type',
    'data-palette', 'aria-orientation', 'popover',
    'aria-pressed', 'aria-disabled', 'aria-selected', 'aria-checked',
    '[hidden]', '[open]', ':popover-open', ':disabled',
  ]) {
    assert.ok(css.includes(hook), `${hook} is not styled`)
  }
})
