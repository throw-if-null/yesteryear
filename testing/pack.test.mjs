// Feature: the packed native consumer. Boundary: the package `npm pack` makes, installed into a
// clean fixture; the outcome is the tarball's contents, every public subpath's type and runtime
// import, the installed package driven in a real browser, the browser module graph of one
// selective import, the complete and selective stylesheets and their fonts, and a production React
// build of the installed package. Run `npm run build` first.
//
// `npm run test:native`, whose glob picks this file up, skips the tests; `npm run test:pack` sets
// UI_PACK=1 and runs them, as CI does. The Node matrix runs only `packed-every-subpath`, the
// import and declaration probes, with `--test-name-pattern`.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, dirname, extname, join, resolve, sep } from 'node:path'
import { tmpdir } from 'node:os'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import * as playwright from 'playwright'
import ts from 'typescript'
import { build } from 'vite'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const DIST = join(ROOT, 'dist')
assert.ok(existsSync(join(DIST, 'index.js')), 'dist/index.js is missing: run `npm run build` first')

const SKIP = process.env.UI_PACK ? false : 'UI_PACK=1 runs the packed-consumer trial'
const modules = readdirSync(DIST, { recursive: true }).filter(file => file.endsWith('.js')).sort()

// Every family folder with its own stylesheet: the selective CSS export set (D-50).
const CSS_FAMILIES = readdirSync(join(ROOT, 'src/components'), { withFileTypes: true })
  .filter(entry => entry.isDirectory() && existsSync(join(ROOT, 'src/components', entry.name, `${entry.name}.css`)))
  .map(entry => entry.name)
  .sort()

const temp = []

after(() => {
  for (const dir of temp) rmSync(dir, { recursive: true, force: true })
})

// The documented capability of every public subpath: the value a consumer creates with, and the
// types the declarations name. A new subpath or export adds itself here, or the probe fails.
const COMPONENTS = {
  'alert-dialog': { values: ['createAlertDialog'], types: ['AlertDialogHandle'] },
  'code-block': { values: ['createCodeBlock'], types: ['CodeBlockHandle'] },
  'dialog': { values: ['createDialog'], types: ['DialogHandle', 'DialogOptions'] },
  'docked-panel': {
    values: ['createDockedPanel'],
    types: ['DockedPanelCloseRequestDetail', 'DockedPanelHandle', 'DockedPanelOptions'],
  },
  'dropdown-menu': {
    values: ['createDropdownMenu'],
    types: ['DropdownMenuChangeDetail', 'DropdownMenuHandle', 'DropdownMenuOptions', 'DropdownMenuPlacement'],
  },
  'file-upload': {
    values: ['createFileUpload'],
    types: ['FileUploadChangeDetail', 'FileUploadHandle', 'FileUploadOptions'],
  },
  'markdown-editor': { values: ['createMarkdownEditor'], types: ['MarkdownEditorHandle', 'MarkdownEditorOptions'] },
  'password-input': { values: ['createPasswordInput'], types: ['PasswordInputHandle'] },
  'select': { values: ['createSelect'], types: ['SelectChangeDetail', 'SelectHandle', 'SelectOptions', 'SelectPlacement'] },
  'sheet': { values: ['createSheet'], types: ['SheetHandle', 'SheetOptions'] },
  'slider': { values: ['createSlider'], types: ['SliderHandle'] },
  'table-of-contents': { values: ['createTableOfContents'], types: ['TableOfContentsHandle', 'TableOfContentsOptions'] },
  'tag-input': { values: ['createTagInput'], types: ['TagInputChangeDetail', 'TagInputHandle', 'TagInputOptions'] },
  'toast': {
    values: ['createToastManager'],
    types: ['ToastManagerHandle', 'ToastManagerOptions', 'ToastOptions', 'ToastRef'],
  },
  'toggle': { values: ['createToggle'], types: ['ToggleChangeDetail', 'ToggleHandle'] },
  'toggle-group': {
    values: ['createToggleGroup'],
    types: ['ToggleGroupChangeDetail', 'ToggleGroupHandle', 'ToggleGroupOptions'],
  },
  'toolbar': { values: ['createToolbar'], types: ['ToolbarHandle', 'ToolbarOptions'] },
  'tooltip': {
    values: ['createTooltip', 'createTooltipGroup'],
    types: ['TooltipGroup', 'TooltipGroupOptions', 'TooltipHandle', 'TooltipOptions', 'TooltipPlacement'],
  },
}

const COMPONENT_ENTRIES = Object.entries(COMPONENTS)
const COMPONENT_FAMILIES = new Set(Object.keys(COMPONENTS))

// The root entry re-exports every family's values and types, and the package-wide ones.
const ROOT_EXPORTS = {
  values: [
    ...new Set(COMPONENT_ENTRIES.flatMap(([, component]) => component.values)),
    'YesteryearError',
    'applyPalette',
    'DERIVED_TOKENS',
    'PALETTE_TOKENS',
    'parsePalette',
    'readPalette',
    'retroPalettes',
    'serializePalette',
  ],
  types: [
    ...new Set(COMPONENT_ENTRIES.flatMap(([, component]) => component.types)),
    'DerivedPaletteToken',
    'Palette',
    'PaletteToken',
    'RetroPalette',
    'YesteryearErrorCategory',
    'YesteryearErrorCode',
  ],
  // Values that are not create functions: the error class and the palette data lists.
  nonCallable: {
    YesteryearError: 'typeof YesteryearError',
    DERIVED_TOKENS: 'readonly string[]',
    PALETTE_TOKENS: 'readonly string[]',
    retroPalettes: 'readonly string[]',
  },
}

// The crosscuts a controller family may load: they hold no component behavior of their own.
const SHARED_MODULES = new Set(['controller-lifecycle', 'positioning', 'realm', 'themes', 'yesteryear-error'])

// The tarball installed once for every test: the pack command's output, the files it carried and
// the clean fixture that imports it as a consumer does.
let installed

before(() => {
  if (SKIP) return
  const packDir = mkdtempSync(join(tmpdir(), 'y2-pack-'))
  temp.push(packDir)
  const pack = spawnSync('npm', ['pack', '--json', '--pack-destination', packDir], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 1 << 26,
  })
  assert.equal(pack.status, 0, pack.stderr)
  const [{ filename, files }] = JSON.parse(pack.stdout)

  const fixture = mkdtempSync(join(tmpdir(), 'y2-consumer-'))
  temp.push(fixture)
  writeFileSync(
    join(fixture, 'package.json'),
    `${JSON.stringify({ name: 'consumer-fixture', private: true, type: 'module' }, null, 2)}\n`,
  )
  const tarball = join(packDir, filename)
  const install = spawnSync('npm', ['install', '--no-audit', '--no-fund', '--ignore-scripts', tarball], {
    cwd: fixture,
    encoding: 'utf8',
  })
  assert.equal(install.status, 0, install.stderr)
  installed = {
    packed: files.map(file => file.path),
    fixture,
    tarball,
    // The installed package root, where the exports map resolves every specifier.
    dir: join(fixture, 'node_modules', '@throw-if-null', 'yesteryear'),
  }
})

// The type errors TypeScript reports in the modules `files`, compiled with the strictest module
// resolution, each with the file that carries it.
function typeErrors(files) {
  const options = {
    strict: true,
    noEmit: true,
    target: ts.ScriptTarget.ES2023,
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    lib: ['lib.es2023.d.ts', 'lib.dom.d.ts'],
    types: [],
    skipDefaultLibCheck: true,
  }
  return ts.getPreEmitDiagnostics(ts.createProgram(files, options)).map(diagnostic => ({
    file: diagnostic.file ? basename(diagnostic.file.fileName) : 'the program',
    message: ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'),
  }))
}

// One type probe: the named values must exist and be callable, and the named types must exist.
// `nonCallable` names a value with its documented type instead of the callable check.
function typeProbe(file, specifier, { values, types, nonCallable = {} }) {
  const declarations = [
    ...values.map(value => nonCallable[value] === undefined
      ? `const callable_${value}: (...args: never[]) => unknown = ${value}`
      : `const value_${value}: ${nonCallable[value]} = ${value}`),
    ...types.map(type => `const type_${type}: ${type} | null = null`),
  ]
  writeFileSync(file, [
    `import { ${values.join(', ')} } from '${specifier}'`,
    `import type { ${types.join(', ')} } from '${specifier}'`,
    ...declarations,
    `export { ${[...values.map(value => `${nonCallable[value] === undefined ? 'callable' : 'value'}_${value}`), ...types.map(type => `type_${type}`)].join(', ')} }`,
    '',
  ].join('\n'))
}

// The HTML of the packed page: an import map generated from the INSTALLED package's exports map,
// so every bare specifier resolves to a file of the tarball, not to the repository's dist/.
function importMap(manifest) {
  const imports = {}
  for (const [key, entry] of Object.entries(manifest.exports)) {
    const target = typeof entry === 'string' ? entry : entry.import
    if (target === undefined) continue
    const specifier = key === '.' ? manifest.name : `${manifest.name}${key.slice(1)}`
    imports[specifier] = `/node_modules/${manifest.name}/${target.replace(/^\.\//, '')}`
  }
  return imports
}

function packedPage(manifest, script) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Packed consumer</title>
  <script type="importmap">${JSON.stringify({ imports: importMap(manifest) }, null, 2)}</script>
  <link rel="stylesheet" href="/node_modules/${manifest.name}/dist/styles.css">
</head>
<body>
  <main>
    <section id="toggle-section">
      <button type="button" class="y2-button y2-toggle" aria-pressed="false">Hide sold</button>
    </section>
    <section>
      <div role="group" class="y2-toggle-group" aria-label="Status" id="status">
        <button type="button" class="y2-button y2-toggle" value="new" aria-pressed="true">New</button>
        <button type="button" class="y2-button y2-toggle" value="contacted" aria-pressed="false">Contacted</button>
      </div>
    </section>
    <section>
      <button type="button" class="y2-button" commandfor="login" command="show-modal" id="open-login">Log in</button>
      <dialog class="y2-chrome y2-dialog" id="login" aria-labelledby="login-title">
        <div class="y2-chrome-titlebar y2-dialog-header"><h2 class="y2-chrome-title" id="login-title">Login</h2></div>
        <form method="dialog"><div class="y2-dialog-footer"><button class="y2-button">Cancel</button></div></form>
      </dialog>
    </section>
    <section>
      <button type="button" class="y2-button" commandfor="delete-item" command="show-modal" id="open-delete">Delete item</button>
      <dialog role="alertdialog" class="y2-chrome y2-alert-dialog" id="delete-item" aria-labelledby="delete-item-title">
        <div class="y2-chrome-titlebar y2-alert-dialog-header"><h2 class="y2-chrome-title" id="delete-item-title">Delete this item?</h2></div>
        <form method="dialog">
          <div class="y2-alert-dialog-footer">
            <button class="y2-button" value="cancel">Cancel</button>
            <button class="y2-button" value="confirm">Delete</button>
          </div>
        </form>
      </dialog>
    </section>
    <section>
      <button type="button" class="y2-button" commandfor="settings" command="show-modal" id="open-settings">Open settings</button>
      <dialog class="y2-chrome y2-sheet" data-y2-side="right" id="settings" aria-labelledby="settings-title">
        <div class="y2-chrome-titlebar y2-sheet-header"><h2 class="y2-chrome-title" id="settings-title">Settings</h2></div>
        <form method="dialog"><button class="y2-button y2-sheet-close" aria-label="Close">Close</button></form>
      </dialog>
    </section>
    <section>
      <button type="button" class="y2-button" popovertarget="country-menu" aria-haspopup="menu" id="country-trigger">Sweden</button>
      <div popover class="y2-chrome y2-menu" id="country-menu" role="menu" tabindex="-1" aria-label="Country">
        <button type="button" class="y2-menu-item" role="menuitemradio" aria-checked="true" value="Sweden">Sweden</button>
        <button type="button" class="y2-menu-item" role="menuitemradio" aria-checked="false" value="United Kingdom">United Kingdom</button>
      </div>
    </section>
    <section>
      <div class="y2-select-root">
        <label class="y2-label" id="select-label">Default country</label>
        <button type="button" class="y2-select-trigger" role="combobox" aria-haspopup="listbox" aria-controls="select-list" aria-labelledby="select-label" popovertarget="select-popup" id="select-trigger">
          <span class="y2-select-value">SE</span>
        </button>
        <div popover class="y2-chrome y2-select-popup" id="select-popup" role="presentation" tabindex="-1">
          <div class="y2-select-list" role="listbox" id="select-list" aria-labelledby="select-label">
            <div class="y2-select-item" role="option" aria-selected="true" data-y2-value="SE" tabindex="-1" id="option-SE">Sweden</div>
            <div class="y2-select-item" role="option" aria-selected="false" data-y2-value="GB" tabindex="-1" id="option-GB">United Kingdom</div>
          </div>
        </div>
      </div>
    </section>
    <section>
      <button type="button" class="y2-button" aria-label="Place pin" aria-describedby="pin-tip" id="pin-trigger">Pin</button>
      <div id="pin-tip" popover="manual" class="y2-tooltip" role="tooltip">Place pin (P)</div>
    </section>
    <section>
      <input class="y2-slider" type="range" value="60" aria-label="Opacity" id="opacity" style="width: 240px">
    </section>
    <section>
      <div role="toolbar" class="y2-chrome y2-toolbar" id="map-tools" aria-label="Map tools" aria-orientation="horizontal">
        <button type="button" class="y2-button y2-toggle" id="place-pin" aria-label="Place pin" aria-pressed="false" aria-describedby="place-pin-tip">Pin</button>
        <button type="button" class="y2-button y2-toggle" id="draw-area" aria-label="Draw area" aria-pressed="false" aria-describedby="draw-area-tip">Draw</button>
      </div>
      <div id="place-pin-tip" popover="manual" class="y2-tooltip" role="tooltip">Place pin (P)</div>
      <div id="draw-area-tip" popover="manual" class="y2-tooltip" role="tooltip">Draw area (D)</div>
    </section>
    <div style="display: flex; height: 320px">
      <section class="y2-chrome y2-docked-panel" id="item-panel" data-y2-side="left" aria-labelledby="item-title" style="width: 280px">
        <div class="y2-docked-panel-header"><span class="y2-chrome-title" id="item-title">Item</span></div>
        <div class="y2-scroll-area y2-docked-panel-body" tabindex="0">
          <div class="y2-docked-panel-content">
            <p>Log entry</p>
            <button type="button" class="y2-button" id="panel-action">An action in the panel</button>
          </div>
        </div>
      </section>
    </div>
  </main>
  <script type="module" src="${script}"></script>
</body>
</html>
`
}

// The module the packed page runs: it probes every subpath in the browser, then creates one
// controller per family on canonical markup and records what a consumer can observe.
const PACKED_APP = `
import { createAlertDialog } from '@throw-if-null/yesteryear/components/alert-dialog'
import { createDialog } from '@throw-if-null/yesteryear/components/dialog'
import { createDockedPanel } from '@throw-if-null/yesteryear/components/docked-panel'
import { createDropdownMenu } from '@throw-if-null/yesteryear/components/dropdown-menu'
import { createSelect } from '@throw-if-null/yesteryear/components/select'
import { createSheet } from '@throw-if-null/yesteryear/components/sheet'
import { createSlider } from '@throw-if-null/yesteryear/components/slider'
import { createToastManager } from '@throw-if-null/yesteryear/components/toast'
import { createToggle } from '@throw-if-null/yesteryear/components/toggle'
import { createToggleGroup } from '@throw-if-null/yesteryear/components/toggle-group'
import { createToolbar } from '@throw-if-null/yesteryear/components/toolbar'
import { createTooltip, createTooltipGroup } from '@throw-if-null/yesteryear/components/tooltip'

const EXPECTED = ${JSON.stringify(Object.fromEntries(COMPONENT_ENTRIES.map(([subpath, component]) => [subpath, component.values])))}
window.probes = {}
for (const [subpath, names] of Object.entries(EXPECTED)) {
  const module = await import('@throw-if-null/yesteryear/components/' + subpath)
  window.probes[subpath] = Object.fromEntries(names.map(name => [name, typeof module[name]]))
}

const toggle = document.querySelector('#toggle-section .y2-toggle')
createToggle(toggle)
window.toggleChanges = []
toggle.addEventListener('y2:toggle-change', event => window.toggleChanges.push(event.detail.pressed))

const group = document.getElementById('status')
createToggleGroup(group)
group.addEventListener('y2:toggle-group-change', event => { window.lastStatus = event.detail.value })

createDialog(document.getElementById('login'))
const alertDialog = document.getElementById('delete-item')
createAlertDialog(alertDialog)
alertDialog.addEventListener('close', () => { window.lastReturnValue = alertDialog.returnValue })
createSheet(document.getElementById('settings'))

createDropdownMenu(document.getElementById('country-trigger'))
document.getElementById('country-menu').addEventListener('y2:dropdown-menu-change', event => { window.lastCountry = event.detail.value })

createSelect(document.getElementById('select-trigger'))
document.getElementById('select-trigger').addEventListener('y2:select-change', event => { (window.selectChanges ??= []).push(event.detail) })

createTooltip(document.getElementById('pin-trigger'), { delay: 0 })

window.slider = createSlider(document.getElementById('opacity'))

const toolbar = document.getElementById('map-tools')
for (const button of toolbar.querySelectorAll('button.y2-toggle')) createToggle(button)
const tooltipGroup = createTooltipGroup({ delay: 0 })
for (const button of toolbar.querySelectorAll('button[aria-describedby]')) createTooltip(button, { group: tooltipGroup })
createToolbar(toolbar)

const panel = document.getElementById('item-panel')
createDockedPanel(panel)
panel.addEventListener('y2:docked-panel-close-request', event => { (window.closeRequests ??= []).push(event.detail) })

const manager = createToastManager({ timeout: 0 })
manager.add({ title: 'Item saved', description: 'The item is now a top pick.' })
window.toastManager = manager

window.packedReady = true
`

// A page that imports one family, so the browser module graph shows what a selective consumer
// loads: the family and the crosscuts, and no other component family.
const SELECTIVE_APP = `
import { createToggle } from '@throw-if-null/yesteryear/components/toggle'
createToggle(document.querySelector('.y2-toggle'))
window.selectiveReady = true
`

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.json': 'application/json',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
}

// Serves `root` and records every request's path and status.
function startServer(root) {
  const requests = []
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://127.0.0.1')
    const candidate = join(root, pathname.endsWith('/') ? `${pathname}index.html` : pathname)
    const file = resolve(candidate).startsWith(resolve(root) + sep) && existsSync(candidate) ? candidate : null
    requests.push({ path: pathname, status: file === null ? 404 : 200 })
    if (file === null) {
      response.writeHead(404)
      response.end()
      return
    }
    response.writeHead(200, { 'content-type': CONTENT_TYPES[extname(file)] ?? 'application/octet-stream' })
    response.end(readFileSync(file))
  })
  return new Promise(resolvePromise => {
    server.listen(0, '127.0.0.1', () => resolvePromise({
      server,
      requests,
      origin: `http://127.0.0.1:${server.address().port}`,
    }))
  })
}

async function stopServer(harness) {
  harness.server.closeAllConnections()
  await new Promise(resolvePromise => harness.server.close(resolvePromise))
}

// Serves fixture pages at / and the installed package's dist/ under the non-root /ui/ mount, and
// records every request's path and status.
function startMountedServer(pagesRoot, packageDist) {
  const requests = []
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://127.0.0.1')
    const inPackage = pathname.startsWith('/ui/')
    const base = inPackage ? packageDist : pagesRoot
    const relativePath = inPackage ? pathname.slice('/ui/'.length) : pathname.slice(1)
    const candidate = join(base, relativePath === '' || relativePath.endsWith('/') ? `${relativePath}index.html` : relativePath)
    const file = resolve(candidate).startsWith(resolve(base) + sep) && existsSync(candidate) ? candidate : null
    requests.push({ path: pathname, status: file === null ? 404 : 200 })
    if (file === null) {
      response.writeHead(404)
      response.end()
      return
    }
    response.writeHead(200, { 'content-type': CONTENT_TYPES[extname(file)] ?? 'application/octet-stream' })
    response.end(readFileSync(file))
  })
  return new Promise(resolvePromise => {
    server.listen(0, '127.0.0.1', () => resolvePromise({
      server,
      requests,
      origin: `http://127.0.0.1:${server.address().port}`,
    }))
  })
}

// The installed package's JS modules the browser requested, by the family folder that served
// them. The fixture's own page scripts are not the design system's modules.
function servedFamilies(harness) {
  const paths = harness.requests
    .filter(request => request.status === 200 && request.path.startsWith('/node_modules/') && request.path.endsWith('.js'))
    .map(request => request.path)
  return { paths, families: [...new Set(paths.map(path => path.split('/').at(-2)))] }
}

test('packed-install: the packed entry carries the built package, stylesheet and fonts, and nothing else', { skip: SKIP }, () => {
  const { packed } = installed

  // The tarball carries the built package, and nothing but it.
  assert.ok(packed.includes('dist/index.js'), 'dist/index.js is not packed')
  assert.ok(packed.includes('dist/index.d.ts'), 'dist/index.d.ts is not packed')
  for (const file of modules) {
    assert.ok(packed.includes(`dist/${file}`), `dist/${file} is not packed`)
    assert.ok(packed.includes(`dist/${file.replace(/\.js$/, '.d.ts')}`), `the declaration of ${file} is not packed`)
  }
  for (const file of ['dist/index.js', 'dist/index.d.ts', 'dist/styles.css']) {
    assert.ok(packed.includes(file), `${file} is not packed`)
  }
  assert.ok(packed.some(path => /^dist\/fonts\/[^/]+\.woff2$/.test(path)), 'no font file is packed')
  const licenses = readdirSync(join(ROOT, 'dist/fonts')).filter(name => name.endsWith('LICENSE.txt'))
  assert.ok(licenses.length > 0, 'no font license is emitted')
  for (const license of licenses) {
    assert.ok(packed.includes(`dist/fonts/${license}`), `${license} is not packed`)
  }
  assert.deepEqual(
    packed.filter(path => !path.startsWith('dist/') && !['package.json', 'README.md'].includes(path)),
    [],
    'the tarball holds a file outside the built package',
  )

  // Nothing in the tarball is a secret or a build configuration, and only declarations carry the
  // .ts suffix.
  assert.deepEqual(
    packed.filter(path => /(^|\/)(\.env[^/]*|\.npmrc|\.netrc|wrangler\.[^/]+|tsconfig[^/]*)$/.test(path) || /\.(pem|key|p12|crt)$/.test(path)),
    [],
    'the tarball holds a secret or a configuration file',
  )
  assert.deepEqual(packed.filter(path => path.endsWith('.ts') && !path.endsWith('.d.ts')), [], 'the tarball holds TypeScript source')
  assert.deepEqual(packed.filter(path => path.includes('node_modules/')), [], 'the tarball holds node_modules')

  // The exports map resolves the stylesheet in the installed package, every font it references is
  // packed beside it, and the font licenses are installed.
  const fixtureRequire = createRequire(join(installed.fixture, 'package.json'))
  const stylesheet = fixtureRequire.resolve('@throw-if-null/yesteryear/styles.css')
  const css = readFileSync(stylesheet, 'utf8')
  const fontUrls = [...css.matchAll(/url\(['"]?([^'")]+)['"]?\)/g)]
    .map(match => match[1])
    .filter(url => !url.startsWith('data:'))
  assert.ok(fontUrls.length > 0, 'the stylesheet references no font')
  for (const url of fontUrls) {
    assert.ok(existsSync(resolve(join(stylesheet, '..'), url)), `${url} does not resolve beside the stylesheet`)
  }
  const installedFonts = join(stylesheet, '..', 'fonts')
  const installedLicenses = readdirSync(installedFonts).filter(name => name.endsWith('LICENSE.txt'))
  assert.ok(installedLicenses.length > 0, 'no font license is installed')
})

test('packed-every-subpath: every public component subpath resolves and exposes its documented capability', { skip: SKIP }, () => {
  const manifest = JSON.parse(readFileSync(join(installed.dir, 'package.json'), 'utf8'))
  const subpaths = Object.keys(manifest.exports)
    .filter(key => /^\.\/components\/[^/]+$/.test(key))
    .map(key => key.slice('./components/'.length))
    .sort()
  assert.deepEqual(subpaths, Object.keys(COMPONENTS).sort(), 'package.json exports and the probe table differ')

  // The type probes: one module per subpath and one for the root, all compiled together.
  const probeDir = join(installed.fixture, 'probes')
  mkdirSync(probeDir, { recursive: true })
  const probes = []
  for (const [subpath, component] of COMPONENT_ENTRIES) {
    const file = join(probeDir, `${subpath}.mts`)
    typeProbe(file, `@throw-if-null/yesteryear/components/${subpath}`, component)
    probes.push(file)
  }
  const rootProbe = join(probeDir, 'root.mts')
  typeProbe(rootProbe, '@throw-if-null/yesteryear', ROOT_EXPORTS)
  probes.push(rootProbe)
  assert.deepEqual(typeErrors(probes), [], 'a subpath does not expose its documented capability')

  // The runtime probes: every subpath imports as the exports map resolves it, and every value is
  // the function the documentation names.
  const expected = Object.fromEntries(COMPONENT_ENTRIES.map(([subpath, component]) => [subpath, component.values]))
  writeFileSync(join(installed.fixture, 'subpaths.mjs'), `
import { writeFileSync } from 'node:fs'

const components = ${JSON.stringify(expected)}
const root = ${JSON.stringify(ROOT_EXPORTS.values)}
const describe = (module, names) => Object.fromEntries(names.map(name => [name, typeof module[name]]))
const result = {}
for (const [subpath, names] of Object.entries(components)) {
  result[subpath] = describe(await import('@throw-if-null/yesteryear/components/' + subpath), names)
}
const rootModule = await import('@throw-if-null/yesteryear')
result['.'] = describe(rootModule, root)
result['.'].retroPalettesIsArray = Array.isArray(rootModule.retroPalettes)
result['.'].paletteTokensIsArray = Array.isArray(rootModule.PALETTE_TOKENS)
result['.'].derivedTokensIsArray = Array.isArray(rootModule.DERIVED_TOKENS)
writeFileSync('subpaths.json', JSON.stringify(result))
`)
  const run = spawnSync(process.execPath, ['subpaths.mjs'], { cwd: installed.fixture, encoding: 'utf8' })
  assert.equal(run.status, 0, run.stderr)
  const result = JSON.parse(readFileSync(join(installed.fixture, 'subpaths.json'), 'utf8'))
  for (const [subpath, component] of COMPONENT_ENTRIES) {
    for (const value of component.values) {
      assert.equal(result[subpath][value], 'function', `${value} of ${subpath} is ${result[subpath][value]}`)
    }
  }
  for (const value of new Set(COMPONENT_ENTRIES.flatMap(([, component]) => component.values))) {
    assert.equal(result['.'][value], 'function', `${value} of the root is ${result['.'][value]}`)
  }
  // A class is a function; the palette lists are arrays.
  assert.equal(result['.'].YesteryearError, 'function')
  assert.equal(result['.'].retroPalettesIsArray, true, 'retroPalettes is not an array')
  assert.equal(result['.'].paletteTokensIsArray, true, 'PALETTE_TOKENS is not an array')
  assert.equal(result['.'].derivedTokensIsArray, true, 'DERIVED_TOKENS is not an array')
})

test('packed-browser-consumer: the installed package drives every component family in a browser', { skip: SKIP }, async () => {
  const manifest = JSON.parse(readFileSync(join(installed.dir, 'package.json'), 'utf8'))
  const fixture = join(installed.fixture, 'browser')
  mkdirSync(fixture, { recursive: true })
  writeFileSync(join(fixture, 'index.html'), packedPage(manifest, '/browser/app.js'))
  writeFileSync(join(fixture, 'app.js'), PACKED_APP)

  const harness = await startServer(installed.fixture)
  const browser = await playwright.chromium.launch()
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(`${harness.origin}/browser/index.html`)
    await page.waitForFunction(() => window.packedReady === true, null, { timeout: 5000 })

    // Every subpath imported in the browser, through the installed package's import map, and
    // exposed its documented value. Every module came from the tarball.
    const { paths, families } = servedFamilies(harness)
    assert.ok(paths.length > 0, 'the page imported no module')
    for (const path of paths) assert.match(path, /^\/node_modules\/@throw-if-null\/yesteryear\/dist\/(components\/)?[^/]+\/[^/]+\.js$/)
    assert.deepEqual([...families].filter(family => COMPONENT_FAMILIES.has(family)).sort(), [...COMPONENT_FAMILIES].sort())
    const probes = await page.evaluate(() => window.probes)
    for (const [subpath, component] of COMPONENT_ENTRIES) {
      for (const value of component.values) assert.equal(probes[subpath][value], 'function', `${value} of ${subpath} is not a function in the browser`)
    }

    // Toggle: a click flips the state and dispatches one event.
    await page.click('#toggle-section .y2-toggle')
    assert.equal(await page.getAttribute('#toggle-section .y2-toggle', 'aria-pressed'), 'true')
    assert.deepEqual(await page.evaluate(() => window.toggleChanges), [true])

    // ToggleGroup: a click selects its value.
    await page.click('#status [value="contacted"]')
    assert.equal(await page.getAttribute('#status [value="contacted"]', 'aria-pressed'), 'true')
    assert.deepEqual(await page.evaluate(() => window.lastStatus), ['contacted'])

    // Dialog: the trigger opens it as a modal, Escape closes it.
    await page.click('#open-login')
    assert.equal(await page.locator('#login').isVisible(), true, 'the trigger did not open the dialog')
    assert.equal(await page.evaluate(() => document.getElementById('login').matches(':modal')), true)
    await page.keyboard.press('Escape')
    await page.waitForSelector('#login', { state: 'hidden' })

    // AlertDialog: the cancel button closes it and sets the return value.
    await page.click('#open-delete')
    assert.equal(await page.locator('#delete-item').isVisible(), true, 'the trigger did not open the alert dialog')
    await page.click('#delete-item button[value="cancel"]')
    await page.waitForSelector('#delete-item', { state: 'hidden' })
    assert.equal(await page.evaluate(() => window.lastReturnValue), 'cancel')

    // Sheet: the trigger opens it, Escape closes it.
    await page.click('#open-settings')
    assert.equal(await page.locator('#settings').isVisible(), true, 'the trigger did not open the sheet')
    await page.keyboard.press('Escape')
    await page.waitForSelector('#settings', { state: 'hidden' })

    // DropdownMenu: the trigger opens the menu, a radio item checks and reports.
    await page.click('#country-trigger')
    assert.equal(await page.locator('#country-menu').isVisible(), true, 'the trigger did not open the menu')
    await page.click('#country-menu [role="menuitemradio"][value="United Kingdom"]')
    assert.equal(await page.evaluate(() => window.lastCountry), 'United Kingdom')
    assert.equal(await page.getAttribute('#country-menu [value="United Kingdom"]', 'aria-checked'), 'true')
    await page.waitForSelector('#country-menu', { state: 'hidden' })

    // Select: the trigger opens the listbox, an option closes it, shows its label and reports.
    await page.click('#select-trigger')
    assert.equal(await page.locator('#select-popup').isVisible(), true, 'the trigger did not open the listbox')
    await page.click('#option-GB')
    await page.waitForSelector('#select-popup', { state: 'hidden' })
    assert.equal((await page.textContent('#select-trigger')).trim(), 'United Kingdom')
    assert.deepEqual(await page.evaluate(() => window.selectChanges), [{ value: 'GB' }])

    // Tooltip: hover opens it, Escape closes it.
    await page.hover('#pin-trigger')
    await page.waitForFunction(() => document.getElementById('pin-tip').matches(':popover-open'))
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => !document.getElementById('pin-tip').matches(':popover-open'))

    // Slider: the keyboard steps the value and the fill follows.
    await page.focus('#opacity')
    await page.keyboard.press('ArrowRight')
    assert.equal(await page.inputValue('#opacity'), '61')
    assert.equal(await page.evaluate(() => document.getElementById('opacity').style.getPropertyValue('--y2-slider-sync')), '61%')

    // Toolbar: the arrow key moves focus, a click toggles, hover opens the tooltip.
    await page.focus('#place-pin')
    await page.keyboard.press('ArrowRight')
    assert.equal(await page.evaluate(() => document.activeElement.id), 'draw-area', 'the arrow key did not move focus')
    await page.click('#place-pin')
    assert.equal(await page.getAttribute('#place-pin', 'aria-pressed'), 'true')
    await page.hover('#draw-area')
    await page.waitForFunction(() => document.getElementById('draw-area-tip').matches(':popover-open'))
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => !document.getElementById('draw-area-tip').matches(':popover-open'))

    // DockedPanel: Escape inside it requests a close instead of closing it.
    await page.focus('#panel-action')
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => window.closeRequests?.length === 1)
    assert.deepEqual(await page.evaluate(() => window.closeRequests), [{ reason: 'escape' }])

    // Toast: the manager renders one, and its close button removes it.
    assert.equal(await page.locator('.y2-toast').first().isVisible(), true, 'the manager added no visible toast')
    await page.click('.y2-toast [aria-label="Close"]')
    await page.waitForSelector('.y2-toast', { state: 'detached' })

    assert.deepEqual(errors, [], 'the page raised an error')
  } finally {
    await browser.close()
    await stopServer(harness)
  }
})

test('packed-css-subpaths: every CSS export resolves in the tarball and selective files style a page from /ui/', { skip: SKIP }, async () => {
  const { packed } = installed
  const manifest = JSON.parse(readFileSync(join(installed.dir, 'package.json'), 'utf8'))
  const cssExports = Object.entries(manifest.exports).filter(([key]) => key.endsWith('.css'))
  const expectedCssKeys = [
    './styles.css',
    './styles/foundations.css',
    './styles/window-chrome.css',
    ...CSS_FAMILIES.map(family => `./components/${family}/style.css`),
  ].sort()
  assert.deepEqual(
    cssExports.map(([key]) => key).sort(),
    expectedCssKeys,
    'package.json exports and the CSS subpath set differ',
  )

  // Every CSS export key resolves to a packed, installed file.
  for (const [key, target] of cssExports) {
    assert.equal(typeof target, 'string', `${key} is not a string export target`)
    const file = target.replace(/^\.\//, '')
    assert.ok(file.startsWith('dist/'), `${key} target ${target} is outside dist/`)
    assert.ok(packed.includes(file), `${key} target ${target} is not packed`)
    assert.ok(existsSync(join(installed.dir, target)), `${key} target ${target} is not installed`)
  }

  // Every selective file is a minified stylesheet in the layer y2, without imports of shared or
  // sibling CSS; the complete stylesheet stays outside this wrapping.
  for (const [key, target] of cssExports.filter(([key]) => key !== './styles.css')) {
    const css = readFileSync(join(installed.dir, target), 'utf8')
    assert.ok(css.startsWith('@layer y2;'), `${key} does not start with @layer y2;`)
    assert.match(css, /^@layer y2;@layer y2\{[\s\S]+\}$/, `${key} does not wrap its rules in @layer y2`)
    assert.doesNotMatch(css, /@import\b/, `${key} carries an @import`)
  }

  // Foundations references the packaged fonts relative to dist/styles/, and every font resolves.
  const foundationsTarget = manifest.exports['./styles/foundations.css']
  const foundationsPath = join(installed.dir, foundationsTarget)
  const foundations = readFileSync(foundationsPath, 'utf8')
  const foundationFonts = [...foundations.matchAll(/url\(['"]?([^'")]+)['"]?\)/g)]
    .map(match => match[1])
    .filter(url => !url.startsWith('data:'))
  assert.ok(foundationFonts.length > 0, 'foundations references no font')
  for (const url of foundationFonts) {
    assert.ok(url.startsWith('../fonts/'), `foundations font ${url} is not relative to ../fonts/`)
    assert.ok(existsSync(resolve(dirname(foundationsPath), url)), `foundations font ${url} does not resolve`)
  }

  const fixture = join(installed.fixture, 'css-mount')
  mkdirSync(fixture, { recursive: true })
  const pageMarkup = `
  <main>
    <button type="button" class="y2-button" id="save">Save</button>
    <span class="y2-badge" data-y2-variant="accent" id="badge">New</span>
    <section class="y2-chrome y2-window" id="window" aria-labelledby="window-title">
      <div class="y2-chrome-titlebar" id="titlebar"><h2 class="y2-chrome-title" id="window-title">Copy</h2></div>
      <div class="y2-window-body" id="window-body"><p>Copying 3 files...</p></div>
    </section>
  </main>`
  const page = links => `<!doctype html>
<html lang="en" data-palette="zine">
<head>
  <meta charset="utf-8">
  <title>Packed CSS subpaths</title>
  <link rel="icon" href="data:,">
${links}
</head>
<body>${pageMarkup}</body>
</html>
`
  const selectiveLinks = [
    '/ui/styles/foundations.css',
    '/ui/styles/window-chrome.css',
    '/ui/components/button/style.css',
    '/ui/components/badge/style.css',
    '/ui/components/window/style.css',
  ].map(href => `  <link rel="stylesheet" href="${href}">`).join('\n')
  writeFileSync(join(fixture, 'selective.html'), page(selectiveLinks))
  writeFileSync(join(fixture, 'complete.html'), page('  <link rel="stylesheet" href="/ui/styles.css">'))

  const harness = await startMountedServer(fixture, join(installed.dir, 'dist'))
  const browser = await playwright.chromium.launch()
  try {
    const selective = await browser.newPage()
    const errors = []
    selective.on('pageerror', error => errors.push(error.message))
    const urls = []
    selective.on('request', request => urls.push(request.url()))
    await selective.goto(`${harness.origin}/selective.html`)
    await selective.waitForFunction(
      () => {
        const loaded = family => [...document.fonts].some(face => face.family === family && face.status === 'loaded')
        return document.fonts.status === 'loaded' && loaded('Space Mono') && loaded('IBM Plex Sans')
      },
      null,
      { timeout: 5000 },
    )

    const styles = await selective.evaluate(() => {
      const style = selector => getComputedStyle(document.querySelector(selector))
      return {
        buttonRadius: style('#save').borderRadius,
        buttonShadow: style('#save').boxShadow,
        buttonFont: style('#save').fontFamily,
        badgeDisplay: style('#badge').display,
        badgeBackground: style('#badge').backgroundColor,
        chromeShadow: style('#window').boxShadow,
        titlebarBackground: style('#titlebar').backgroundColor,
        badgeBackgroundExpected: (() => { const p = document.createElement('span'); document.body.append(p); p.style.backgroundColor = 'oklch(0.478068 0.089115 89.3843)'; const v = getComputedStyle(p).backgroundColor; p.remove(); return v; })(),
        titlebarBackgroundExpected: (() => { const p = document.createElement('span'); document.body.append(p); p.style.backgroundColor = 'oklch(0.410622 0.135197 16.3204)'; const v = getComputedStyle(p).backgroundColor; p.remove(); return v; })(),
        titleFont: style('#window-title').fontFamily,
        windowOverflow: style('#window').overflow,
        bodyPadding: style('#window-body').padding,
      }
    })
    assert.equal(styles.buttonRadius, '4px', 'button.css did not apply')
    assert.notEqual(styles.buttonShadow, 'none', 'button.css did not apply')
    assert.match(styles.buttonFont, /Space Mono/, 'foundations did not apply the heading font')
    assert.equal(styles.badgeDisplay, 'inline-flex', 'badge.css did not apply')
    assert.equal(styles.badgeBackground, styles.badgeBackgroundExpected, 'foundations did not apply the zine palette')
    assert.notEqual(styles.chromeShadow, 'none', 'window-chrome.css did not apply')
    assert.equal(styles.titlebarBackground, styles.titlebarBackgroundExpected, 'window-chrome.css or the zine palette did not apply')
    assert.match(styles.titleFont, /Space Mono/, 'window-chrome.css did not apply the heading font')
    assert.equal(styles.windowOverflow, 'hidden', 'window.css did not apply')
    assert.equal(styles.bodyPadding, '16px', 'window.css did not apply')

    assert.deepEqual(
      harness.requests.filter(request => request.path.endsWith('.css')).map(request => request.path).sort(),
      [
        '/ui/components/badge/style.css',
        '/ui/components/button/style.css',
        '/ui/components/window/style.css',
        '/ui/styles/foundations.css',
        '/ui/styles/window-chrome.css',
      ].sort(),
      'the selective page loaded another stylesheet',
    )
    assert.ok(
      harness.requests.some(request => request.path.startsWith('/ui/fonts/') && request.path.endsWith('.woff2') && request.status === 200),
      'no font file was served from the local origin',
    )
    for (const request of harness.requests) assert.equal(request.status, 200, `${request.path} returned ${request.status}`)
    for (const url of urls) assert.ok(url.startsWith(harness.origin), `${url} left the local origin`)

    // The complete stylesheet remains the one-import path.
    const complete = await browser.newPage()
    const completeUrls = []
    complete.on('pageerror', error => errors.push(error.message))
    complete.on('request', request => completeUrls.push(request.url()))
    await complete.goto(`${harness.origin}/complete.html`)
    await complete.waitForFunction(() => document.fonts.status === 'loaded', null, { timeout: 5000 })
    const completeStyles = await complete.evaluate(() => {
      const probe = document.createElement('span')
      document.body.append(probe)
      probe.style.backgroundColor = 'oklch(0.410622 0.135197 16.3204)'
      const expected = getComputedStyle(probe).backgroundColor
      probe.remove()
      return {
        buttonRadius: getComputedStyle(document.querySelector('#save')).borderRadius,
        titlebarBackground: getComputedStyle(document.querySelector('#titlebar')).backgroundColor,
        titlebarBackgroundExpected: expected,
      }
    })
    assert.equal(completeStyles.buttonRadius, '4px', 'the complete stylesheet did not style the button')
    assert.equal(completeStyles.titlebarBackground, completeStyles.titlebarBackgroundExpected, 'the complete stylesheet did not style the title bar')
    assert.ok(
      harness.requests.some(request => request.path === '/ui/styles.css' && request.status === 200),
      'the complete stylesheet was not served',
    )
    for (const request of harness.requests) assert.equal(request.status, 200, `${request.path} returned ${request.status}`)
    for (const url of completeUrls) assert.ok(url.startsWith(harness.origin), `${url} left the local origin`)
    assert.deepEqual(errors, [], 'the page raised an error')
  } finally {
    await browser.close()
    await stopServer(harness)
  }
})

test('packed-selective-graph: a page importing one family loads no other controller family', { skip: SKIP }, async () => {
  const manifest = JSON.parse(readFileSync(join(installed.dir, 'package.json'), 'utf8'))
  const fixture = join(installed.fixture, 'selective')
  mkdirSync(fixture, { recursive: true })
  const page = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Selective packed consumer</title>
  <script type="importmap">${JSON.stringify({ imports: importMap(manifest) }, null, 2)}</script>
</head>
<body>
  <button type="button" class="y2-button y2-toggle" aria-pressed="false">Hide sold</button>
  <script type="module" src="/selective/selective.js"></script>
</body>
</html>
`
  writeFileSync(join(fixture, 'index.html'), page)
  writeFileSync(join(fixture, 'selective.js'), SELECTIVE_APP)

  const harness = await startServer(installed.fixture)
  const browser = await playwright.chromium.launch()
  try {
    const browserPage = await browser.newPage()
    await browserPage.goto(`${harness.origin}/selective/index.html`)
    await browserPage.waitForFunction(() => window.selectiveReady === true, null, { timeout: 5000 })
    await browserPage.click('.y2-toggle')
    assert.equal(await browserPage.getAttribute('.y2-toggle', 'aria-pressed'), 'true')

    const { paths, families } = servedFamilies(harness)
    assert.ok(paths.includes('/node_modules/@throw-if-null/yesteryear/dist/components/toggle/toggle.js'), 'the toggle module was not loaded')
    // The import map names every subpath, so an absent family is the selective import's doing.
    const imports = JSON.parse(await browserPage.evaluate(() => document.querySelector('script[type="importmap"]').textContent)).imports
    for (const subpath of COMPONENT_FAMILIES) assert.ok(imports[`@throw-if-null/yesteryear/components/${subpath}`], `the import map has no ${subpath}`)
    assert.deepEqual(families.filter(family => COMPONENT_FAMILIES.has(family)), ['toggle'], 'the page loaded another controller family')
    for (const family of families) assert.ok(COMPONENT_FAMILIES.has(family) || SHARED_MODULES.has(family), `the page loaded ${family}`)
  } finally {
    await browser.close()
    await stopServer(harness)
  }
})

test('packed-react-production: a production React build mounts, updates and unmounts the installed package', { skip: SKIP }, async () => {
  // The fixture lives under the repository's ignored .cache, so the package resolves from its own
  // installed node_modules while React resolves from the repository's.
  mkdirSync(join(ROOT, '.cache'), { recursive: true })
  const fixture = mkdtempSync(join(ROOT, '.cache', 'pack-react-'))
  temp.push(fixture)
  writeFileSync(join(fixture, 'package.json'), `${JSON.stringify({ name: 'packed-react-fixture', private: true, type: 'module' }, null, 2)}\n`)
  const install = spawnSync('npm', ['install', '--no-audit', '--no-fund', '--ignore-scripts', installed.tarball], {
    cwd: fixture,
    encoding: 'utf8',
  })
  assert.equal(install.status, 0, install.stderr)
  // No alias: the specifier resolves through the installed package's exports.
  const manifestPath = createRequire(join(fixture, 'package.json')).resolve('@throw-if-null/yesteryear/package.json')
  assert.ok(manifestPath.startsWith(join(fixture, 'node_modules')), 'the package does not resolve from the fixture')
  writeFileSync(join(fixture, 'index.html'), `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Packed React production</title>
</head>
<body>
  <div id="root"></div>
  <script type="module" src="/src/main.jsx"></script>
</body>
</html>
`)
  mkdirSync(join(fixture, 'src'), { recursive: true })
  writeFileSync(join(fixture, 'src', 'main.jsx'), `
import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { createToggle } from '@throw-if-null/yesteryear'

window.effectSetups = 0
window.changeCount = 0

function Toggle({ pressed, onChange }) {
  const buttonRef = useRef(null)
  const handleRef = useRef(null)
  useEffect(() => {
    window.effectSetups += 1
    const button = buttonRef.current
    const handle = createToggle(button)
    handleRef.current = handle
    window.controllerReady = true
    const listener = event => {
      window.changeCount += 1
      onChange(event.detail.pressed)
    }
    button.addEventListener('y2:toggle-change', listener)
    return () => {
      button.removeEventListener('y2:toggle-change', listener)
      handle.destroy()
      handleRef.current = null
    }
  }, [])
  useEffect(() => {
    handleRef.current?.setPressed(pressed)
  }, [pressed])
  return <button ref={buttonRef} type="button" className="y2-button y2-toggle" aria-pressed="false">Favorites</button>
}

function App() {
  const [pressed, setPressed] = useState(false)
  const [mounted, setMounted] = useState(true)
  return (
    <>
      {mounted ? (
        <>
          <Toggle pressed={pressed} onChange={setPressed} />
          <output id="state">{String(pressed)}</output>
          <button id="reset" type="button" onClick={() => setPressed(false)}>Reset</button>
          <button id="unmount" type="button" onClick={() => setMounted(false)}>Unmount</button>
        </>
      ) : (
        <p id="gone">gone</p>
      )}
    </>
  )
}

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>)
window.appReady = true
`)

  const out = mkdtempSync(join(tmpdir(), 'y2-react-packed-'))
  temp.push(out)
  await build({
    root: fixture,
    configFile: false,
    logLevel: 'warn',
    build: { outDir: out, emptyOutDir: true },
  })
  const assets = readdirSync(join(out, 'assets')).filter(name => name.endsWith('.js'))
  const code = assets.map(name => readFileSync(join(out, 'assets', name), 'utf8')).join('\n')
  // React's development build warns in prose; the production build carries minified error codes.
  assert.ok(code.includes('Minified React error'), 'the React build is not the production one')
  assert.ok(!code.includes('react-dom.development'), 'the React build is the development one')

  const harness = await startServer(out)
  const browser = await playwright.chromium.launch()
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(`${harness.origin}/`)
    await page.waitForFunction(() => window.appReady === true, null, { timeout: 5000 })
      .catch(error => { throw new Error(`${error.message}\n${errors.join('\n')}`) })
    // The element renders before React runs the effect that enhances it, so the drive waits for
    // the controller, not the markup.
    await page.waitForFunction(() => window.controllerReady === true)

    // Production StrictMode does not replay effects: one setup, where a development build has two.
    assert.equal(await page.evaluate(() => window.effectSetups), 1, 'the React build replayed the effect')

    // Mount.
    assert.equal(await page.getAttribute('.y2-toggle', 'aria-pressed'), 'false')
    // Update through a click.
    await page.click('.y2-toggle')
    assert.equal(await page.getAttribute('.y2-toggle', 'aria-pressed'), 'true')
    // The app re-renders from the event; the text is the app's state, not the controller's.
    await page.waitForFunction(() => document.querySelector('#state')?.textContent === 'true')
    assert.equal(await page.evaluate(() => window.changeCount), 1)
    // Update from the app's data: setPressed writes without an event.
    await page.click('#reset')
    await page.waitForFunction(() => document.querySelector('.y2-toggle')?.getAttribute('aria-pressed') === 'false')
    assert.equal(await page.evaluate(() => window.changeCount), 1)
    await page.click('.y2-toggle')
    assert.equal(await page.evaluate(() => window.changeCount), 2)
    // Unmount.
    await page.click('#unmount')
    await page.waitForSelector('.y2-toggle', { state: 'detached' })
    assert.equal(await page.textContent('#gone'), 'gone')
    assert.deepEqual(errors, [], 'the page raised an error')
  } finally {
    await browser.close()
    await stopServer(harness)
  }
})
