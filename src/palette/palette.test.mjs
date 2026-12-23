// Feature: the palette API. Boundary: the entry in dist/, imported as a consumer imports it, in a
// page of a real browser (applyPalette and readPalette are DOM functions). Run `npm run build`
// first. UI_ENGINES=chromium,firefox,webkit runs the tests in each listed engine.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import * as playwright from 'playwright'

const DIST = fileURLToPath(new URL('../../dist/', import.meta.url))
assert.ok(existsSync(join(DIST, 'index.js')), 'dist/index.js is missing: run `npm run build` first')

const ENGINES = (process.env.UI_ENGINES ?? 'chromium').split(',').map(name => name.trim())
const ORIGIN = 'http://ui.test'

const PALETTE = {
  accent: '#008877',
  'accent-hover': '#008866',
  'neutral-0': '#ffffff',
  'neutral-50': '#f6f6f2',
  'neutral-100': '#eeeeea',
  'neutral-200': '#ddddd8',
  'neutral-300': '#cccccc',
  'neutral-400': '#aaaaaa',
  'neutral-600': '#666666',
  'neutral-700': '#555555',
  'neutral-800': '#333333',
  'on-primary': '#111111',
  paper: '#fafafa',
  primary: '#cc5500',
  'primary-light': '#ffeecc',
  'purple-600': '#6600cc',
  'red-200': '#ffcccc',
  'red-300': '#ff9999',
}
const OTHER = { ...PALETTE, accent: '#2200aa', primary: '#003366' }

async function openPage(browser) {
  const context = await browser.newContext()
  await context.route(`${ORIGIN}/**`, route => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body></body></html>' })
    return route.fulfill({ contentType: 'text/javascript', body: readFileSync(join(DIST, pathname.slice(1))) })
  })
  const page = await context.newPage()
  await page.goto(`${ORIGIN}/`)
  await page.addScriptTag({ type: 'module', content: "import * as ui from '/index.js'\nwindow.ui = ui" })
  await page.waitForFunction(() => window.ui !== undefined)
  return { context, page }
}

for (const engine of ENGINES) {
  describe(engine, () => {
    let browser
    before(async () => {
      browser = await playwright[engine].launch()
    })
    after(async () => {
      await browser?.close()
    })

    test('palette-tokens: the export lists the palette values the semantic layer reads', async () => {
      const { context, page } = await openPage(browser)
      const tokens = await page.evaluate(() => window.ui.PALETTE_TOKENS)
      assert.equal(tokens.length, 18)
      for (const token of ['accent', 'primary', 'neutral-800', 'on-primary', 'paper']) assert.ok(tokens.includes(token), token)
      await context.close()
    })

    test('apply-read: an applied palette reads back, and two elements hold different palettes', async () => {
      const { context, page } = await openPage(browser)
      const result = await page.evaluate(([first, second]) => {
        const a = document.createElement('div')
        const b = document.createElement('div')
        document.body.append(a, b)
        window.ui.applyPalette(a, first)
        window.ui.applyPalette(b, second)
        return [window.ui.readPalette(a), window.ui.readPalette(b)]
      }, [PALETTE, OTHER])
      assert.deepEqual(result[0], PALETTE)
      assert.deepEqual(result[1], OTHER)
      await context.close()
    })

    test('serialize-parse: the text round-trips and is stable whatever the key order', async () => {
      const { context, page } = await openPage(browser)
      const result = await page.evaluate(([first, second]) => {
        const reordered = Object.fromEntries(Object.entries(second).reverse())
        return {
          parsed: window.ui.parsePalette(window.ui.serializePalette(first)),
          same: window.ui.serializePalette(second) === window.ui.serializePalette(reordered),
          text: window.ui.serializePalette(first),
        }
      }, [PALETTE, OTHER])
      assert.deepEqual(result.parsed, PALETTE)
      assert.equal(result.same, true, 'two key orders serialized differently')
      assert.equal(result.text, JSON.stringify(result.parsed))
      await context.close()
    })

    test('invalid: each bad palette raises its documented error and changes nothing', async () => {
      const { context, page } = await openPage(browser)
      const result = await page.evaluate(([valid]) => {
        const root = document.createElement('div')
        document.body.append(root)
        window.ui.applyPalette(root, valid)
        const before = window.ui.readPalette(root)
        const attempt = (palette) => {
          try {
            window.ui.applyPalette(root, palette)
            return 'no error'
          } catch (error) {
            return { category: error.category, code: error.code }
          }
        }
        const missing = { ...valid }
        delete missing.accent
        return {
          notObject: attempt('teal'),
          missing: attempt(missing),
          color: attempt({ ...valid, accent: 'not-a-color' }),
          unknown: attempt({ ...valid, 'mystery-token': '#000' }),
          json: (() => { try { window.ui.parsePalette('{nope'); return 'no error' } catch (error) { return error.code } })(),
          unchanged: window.ui.readPalette(root),
          before,
        }
      }, [PALETTE])
      assert.deepEqual(result.notObject, { category: 'invalid-argument', code: 'palette/not-an-object' })
      assert.deepEqual(result.missing, { category: 'invalid-argument', code: 'palette/missing-token' })
      assert.deepEqual(result.color, { category: 'invalid-argument', code: 'palette/invalid-color' })
      assert.deepEqual(result.unknown, { category: 'invalid-argument', code: 'palette/unknown-token' })
      assert.equal(result.json, 'palette/invalid-json')
      assert.deepEqual(result.unchanged, result.before, 'a rejected palette changed the element')
      await context.close()
    })

    test('no-storage: the package decides nothing about where a palette lives', () => {
      const source = readFileSync(new URL('./palette.ts', import.meta.url), 'utf8')
      for (const api of ['localStorage', 'sessionStorage', 'indexedDB', 'document.cookie', 'writeFileSync']) {
        assert.equal(source.includes(api), false, `palette.ts uses ${api}`)
      }
    })
  })
}
