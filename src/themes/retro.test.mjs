// Feature: the retro theme's palette data. Boundary: the entry in dist/, imported as a consumer
// imports it, and the stylesheet's color axes loaded into a page of a real browser. Run
// `npm run build` first.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import * as playwright from 'playwright'
import ts from 'typescript'

const DIST = fileURLToPath(new URL('../../dist/', import.meta.url))

assert.ok(existsSync(join(DIST, 'index.js')), 'dist/index.js is missing: run `npm run build` first')

const native = await import(new URL('../../dist/index.js', import.meta.url).href)

// The type errors TypeScript reports in `source`, compiled as a consumer's module beside the native
// entry. Errors inside the packages' declaration files are left out: an import that does not resolve
// gives `any`, which the type checks in `source` reject.
function typeErrors(source, moduleOptions) {
  const file = join(DIST, 'consumer.ts')
  const options = {
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    target: ts.ScriptTarget.ES2023,
    lib: ['lib.es2023.d.ts', 'lib.dom.d.ts'],
    types: [],
    ...moduleOptions,
  }
  const host = ts.createCompilerHost(options)
  const { getSourceFile, fileExists, readFile } = host
  host.getSourceFile = (name, languageVersion, ...rest) =>
    name === file ? ts.createSourceFile(name, source, languageVersion) : getSourceFile.call(host, name, languageVersion, ...rest)
  host.fileExists = name => name === file || fileExists.call(host, name)
  host.readFile = name => (name === file ? source : readFile.call(host, name))
  return ts
    .getPreEmitDiagnostics(ts.createProgram([file], options, host))
    .filter(diagnostic => diagnostic.file?.fileName === file)
    .map(diagnostic => ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'))
}

test('palette-data: the entry exports the five retro palettes', () => {
  assert.deepEqual(native.retroPalettes, ['teal', 'blue', 'lavender', 'orange', 'brown'])
})

test('palette-data-equal: the native declarations export RetroPalette', () => {
  const errors = typeErrors(`
    import { retroPalettes, type RetroPalette } from './index.js'

    const palettes: readonly RetroPalette[] = retroPalettes
    void palettes

    // @ts-expect-error Not a palette.
    const palette: RetroPalette = 'red'
    void palette
  `, { module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext })
  assert.deepEqual(errors, [])
})

const ORIGIN = 'http://ui.test'
const ENGINES = (process.env.UI_ENGINES ?? 'chromium').split(',').map(name => name.trim())

// Serves `attributes` on <html> and the build output beside it.
async function openPage(browser, attributes) {
  const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
  await context.route(`${ORIGIN}/**`, route => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/') {
      return route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><html lang="en"${attributes}><head><link rel="stylesheet" href="/styles.css"></head><body style="margin: 0"></body></html>`,
      })
    }
    const file = join(DIST, pathname)
    return existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 })
  })
  const page = await context.newPage()
  await page.goto(`${ORIGIN}/`)
  await page.evaluate(() => document.fonts.ready)
  return page
}

// The tokens of `selector`'s scope, read through a probe element so that a token that chains a
// palette value resolves to a concrete color.
const tokensOf = (page, selector = 'html') => page.evaluate(selector => {
  const scope = document.querySelector(selector)
  const probe = document.createElement('span')
  scope.append(probe)
  const style = getComputedStyle(probe)
  const read = token => {
    probe.style.color = `var(${token})`
    return style.color
  }
  const tokens = {
    titlebar: read('--y2-color-titlebar'),
    bg: read('--y2-color-bg'),
    surface: read('--y2-color-surface'),
    border: getComputedStyle(scope).getPropertyValue('--y2-border-width').trim(),
    heading: getComputedStyle(scope).getPropertyValue('--y2-font-heading').trim(),
  }
  probe.remove()
  return tokens
}, selector)

for (const engine of ENGINES) {
  describe(engine, () => {
    let browser
    before(async () => {
      browser = await playwright[engine].launch()
    })
    after(async () => {
      await browser?.close()
    })

    test('theme-axis-removed: a data-theme attribute has no effect on the root or a subtree', async () => {
      const plain = await openPage(browser, '')
      const folded = await tokensOf(plain)
      await plain.context().close()

      // A leftover 1.x attribute, of either theme name, changes nothing (D-39).
      for (const attributes of [' data-theme="retro"', ' data-theme="default"']) {
        const themed = await openPage(browser, attributes)
        assert.deepEqual(await tokensOf(themed), folded, `${attributes} changed the root tokens`)
        // No restore inside a subtree either: the attribute does nothing there.
        await themed.evaluate(() => {
          const scope = document.createElement('div')
          scope.dataset.theme = 'default'
          document.body.append(scope)
        })
        assert.deepEqual(await tokensOf(themed, 'div[data-theme="default"]'), folded, 'a data-theme="default" subtree restored another theme')
        await themed.context().close()
      }
    })

    test('palettes-remain: each data-palette value applies exactly as the retro theme documents', async () => {
      const titlebars = {
        teal: 'rgb(47, 122, 117)',
        blue: 'rgb(51, 94, 137)',
        lavender: 'rgb(103, 87, 147)',
        orange: 'rgb(232, 143, 68)',
        brown: 'rgb(114, 79, 55)',
      }
      for (const [palette, titlebar] of Object.entries(titlebars)) {
        const page = await openPage(browser, ` data-palette="${palette}"`)
        assert.equal((await tokensOf(page)).titlebar, titlebar, `${palette} titlebar`)
        await page.context().close()
      }
    })

    test('mode-axis-removed: a data-mode attribute has no effect on the root (D-45)', async () => {
      const plain = await openPage(browser, '')
      const folded = await tokensOf(plain)
      await plain.context().close()

      // A leftover 2.x axis, of either value, changes nothing.
      for (const attributes of [' data-mode="dark"', ' data-mode="light"']) {
        const themed = await openPage(browser, attributes)
        assert.deepEqual(await tokensOf(themed), folded, `${attributes} changed the root tokens`)
        await themed.context().close()
      }
    })
  })
}
