// Feature: the palette API. Boundary: the entry in dist/, imported as a consumer imports it, in a
// page of a real browser (applyPalette and readPalette are DOM functions). Run `npm run build`
// first. UI_ENGINES=chromium,firefox,webkit runs the tests in each listed engine.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import * as playwright from 'playwright'

const DIST = fileURLToPath(new URL('../../dist/', import.meta.url))
const SRC = fileURLToPath(new URL('../', import.meta.url))
assert.ok(existsSync(join(DIST, 'index.js')), 'dist/index.js is missing: run `npm run build` first')

const ENGINES = (process.env.UI_ENGINES ?? 'chromium').split(',').map(name => name.trim())
const ORIGIN = 'http://ui.test'

const PALETTE = {
  bg: '#fdf6e3',
  surface: '#ffffff',
  border: '#2a9d8f',
  muted: '#8a7f72',
  text: '#2b2118',
  primary: '#e63980',
  accent: '#f4a259',
  danger: '#c1442e',
}
const WITH_ON_PRIMARY = { ...PALETTE, 'on-primary': '#ffffff' }
const WITH_TEXT_ON_PRIMARY = { ...PALETTE, 'on-primary': PALETTE.text }
const OTHER = { ...PALETTE, bg: '#0e0f1b', surface: '#1a1d2e', text: '#f4eef6', primary: '#ea86c8' }

async function openPage(browser) {
  const context = await browser.newContext()
  await context.route(`${ORIGIN}/**`, route => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/') {
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/styles.css"></head><body></body></html>',
      })
    }
    const file = join(DIST, pathname.slice(1))
    const contentType = pathname.endsWith('.css') ? 'text/css' : 'text/javascript'
    return route.fulfill({ contentType, body: readFileSync(file) })
  })
  const page = await context.newPage()
  await page.goto(`${ORIGIN}/`)
  await page.addScriptTag({ type: 'module', content: "import * as ui from '/index.js'\nwindow.ui = ui" })
  await page.waitForFunction(() => window.ui !== undefined)
  return { context, page }
}

function sourceFiles(dir) {
  const files = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) files.push(...sourceFiles(path))
    else if (/\.(ts|css)$/.test(entry.name)) files.push(path)
  }
  return files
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

    test('palette-tokens: the export lists exactly the eight palette roles and the derived tokens', async () => {
      const { context, page } = await openPage(browser)
      const result = await page.evaluate(() => ({
        tokens: window.ui.PALETTE_TOKENS,
        derived: window.ui.DERIVED_TOKENS,
      }))
      assert.deepEqual([...result.tokens], ['bg', 'surface', 'border', 'muted', 'text', 'primary', 'accent', 'danger'])
      assert.equal(result.tokens.includes('on-primary'), false, 'on-primary is optional, not one of the eight roles')
      assert.equal(result.derived.length, 15)
      for (const token of ['neutral-0', 'neutral-50', 'neutral-800', 'primary-light', 'accent-hover', 'red-200', 'paper', 'purple-600']) {
        assert.ok(result.derived.includes(token), token)
      }
      await context.close()
    })

    test('apply-read: an applied palette reads back, two elements hold different palettes, and on-primary is optional', async () => {
      const { context, page } = await openPage(browser)
      const result = await page.evaluate(([first, second, withOnPrimary, withTextOnPrimary]) => {
        const scope = (palette) => {
          const element = document.createElement('div')
          element.dataset.palette = palette
          document.body.append(element)
          return element
        }
        const a = scope('first')
        const b = scope('second')
        const c = scope('third')
        const d = scope('fourth')
        window.ui.applyPalette(a, first)
        window.ui.applyPalette(b, second)
        window.ui.applyPalette(c, withOnPrimary)
        window.ui.applyPalette(d, withTextOnPrimary)
        const withOptional = window.ui.readPalette(c)
        const equalToText = window.ui.readPalette(d)
        // Applying a palette without on-primary writes the default text, clearing the optional value.
        window.ui.applyPalette(c, first)
        // A custom palette on the root keeps its own default rather than the pastel root's black.
        window.ui.applyPalette(document.documentElement, second)
        return {
          first: window.ui.readPalette(a),
          second: window.ui.readPalette(b),
          withOptional,
          equalToText,
          after: window.ui.readPalette(c),
          propertyAfter: c.style.getPropertyValue('--y2-palette-on-primary'),
          root: window.ui.readPalette(document.documentElement),
        }
      }, [PALETTE, OTHER, WITH_ON_PRIMARY, WITH_TEXT_ON_PRIMARY])
      assert.deepEqual(result.first, PALETTE)
      assert.deepEqual(result.second, OTHER)
      assert.deepEqual(result.withOptional, WITH_ON_PRIMARY)
      assert.deepEqual(result.equalToText, PALETTE)
      assert.deepEqual(result.after, PALETTE)
      assert.equal(result.propertyAfter, PALETTE.text)
      assert.deepEqual(result.root, OTHER)
      await context.close()
    })

    test('serialize-parse: the text round-trips, is stable whatever the key order, and keeps on-primary', async () => {
      const { context, page } = await openPage(browser)
      const result = await page.evaluate(([first, second, withOnPrimary]) => {
        const reordered = Object.fromEntries(Object.entries(second).reverse())
        const reorderedWith = Object.fromEntries(Object.entries(withOnPrimary).reverse())
        return {
          parsed: window.ui.parsePalette(window.ui.serializePalette(first)),
          same: window.ui.serializePalette(second) === window.ui.serializePalette(reordered),
          text: window.ui.serializePalette(first),
          withOptional: window.ui.parsePalette(window.ui.serializePalette(withOnPrimary)),
          withOptionalStable: window.ui.serializePalette(withOnPrimary) === window.ui.serializePalette(reorderedWith),
          optionalText: window.ui.serializePalette(withOnPrimary),
        }
      }, [PALETTE, OTHER, WITH_ON_PRIMARY])
      assert.deepEqual(result.parsed, PALETTE)
      assert.equal(result.same, true, 'two key orders serialized differently')
      assert.equal(result.text, JSON.stringify(result.parsed))
      assert.deepEqual(result.withOptional, WITH_ON_PRIMARY)
      assert.equal(result.withOptionalStable, true, 'on-primary changed the serialized order')
      assert.deepEqual(Object.keys(JSON.parse(result.optionalText)), [...Object.keys(PALETTE), 'on-primary'])
      await context.close()
    })

    test('invalid: each bad palette raises its documented error and changes nothing', async () => {
      const { context, page } = await openPage(browser)
      const result = await page.evaluate(([valid, withOptional]) => {
        const root = document.createElement('div')
        document.body.append(root)
        window.ui.applyPalette(root, withOptional)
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
        delete missing.primary
        return {
          notObject: attempt('pastel'),
          array: attempt([]),
          missing: attempt(missing),
          color: attempt({ ...valid, accent: 'not-a-color' }),
          onPrimaryColor: attempt({ ...valid, 'on-primary': 'not-a-color' }),
          unknown: attempt({ ...valid, 'mystery-token': '#000' }),
          json: (() => { try { window.ui.parsePalette('{nope'); return 'no error' } catch (error) { return error.code } })(),
          missingParsed: (() => { try { window.ui.parsePalette(JSON.stringify(missing)); return 'no error' } catch (error) { return error.code } })(),
          unknownParsed: (() => { try { window.ui.parsePalette(JSON.stringify({ ...valid, 'mystery-token': '#000' })); return 'no error' } catch (error) { return error.code } })(),
          parsedOptional: window.ui.parsePalette(JSON.stringify(withOptional)),
          unchanged: window.ui.readPalette(root),
          before,
        }
      }, [PALETTE, WITH_ON_PRIMARY])
      assert.deepEqual(result.notObject, { category: 'invalid-argument', code: 'palette/not-an-object' })
      assert.deepEqual(result.array, { category: 'invalid-argument', code: 'palette/not-an-object' })
      assert.deepEqual(result.missing, { category: 'invalid-argument', code: 'palette/missing-token' })
      assert.deepEqual(result.color, { category: 'invalid-argument', code: 'palette/invalid-color' })
      assert.deepEqual(result.onPrimaryColor, { category: 'invalid-argument', code: 'palette/invalid-color' })
      assert.deepEqual(result.unknown, { category: 'invalid-argument', code: 'palette/unknown-token' })
      assert.equal(result.json, 'palette/invalid-json')
      assert.equal(result.missingParsed, 'palette/missing-token')
      assert.equal(result.unknownParsed, 'palette/unknown-token')
      assert.deepEqual(result.parsedOptional, WITH_ON_PRIMARY)
      assert.deepEqual(result.unchanged, result.before, 'a rejected palette changed the element')
      await context.close()
    })

    test('no-storage: the package source uses no storage API', () => {
      const source = sourceFiles(SRC).map(path => readFileSync(path, 'utf8')).join('\n')
      for (const api of ['localStorage', 'sessionStorage', 'indexedDB', 'document.cookie', 'writeFileSync']) {
        assert.equal(source.includes(api), false, `the package source uses ${api}`)
      }
    })
  })
}
