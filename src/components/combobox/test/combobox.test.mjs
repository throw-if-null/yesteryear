import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import * as playwright from 'playwright'

const DIST = fileURLToPath(new URL('../../../../dist/', import.meta.url))
assert.ok(existsSync(join(DIST, 'index.js')), 'dist/index.js is missing: run `npm run build` first')

const ORIGIN = 'http://ui.test'
const ENGINES = (process.env.UI_ENGINES ?? 'chromium').split(',').map(name => name.trim())

const pageHtml = (body) => `<!doctype html>
<html lang="en" data-palette="pastel">
<head><meta charset="utf-8"><title>Combobox</title><link rel="stylesheet" href="/styles.css"></head>
<body>${body}</body>
</html>`

const markup = `<div class="y2-combobox">
  <label class="y2-label" for="cb-input">Country</label>
  <div class="y2-combobox-control">
    <input type="text" class="y2-input y2-combobox-input" id="cb-input" role="combobox" aria-expanded="false" aria-controls="cb-list" aria-autocomplete="list" popovertarget="cb-popup" />
  </div>
  <div popover class="y2-chrome y2-combobox-popup" id="cb-popup">
    <div class="y2-combobox-list" role="listbox" id="cb-list" aria-label="Country">
      <div class="y2-combobox-option" role="option" aria-selected="true" data-y2-value="SE" id="opt-se">Sweden</div>
      <div class="y2-combobox-option" role="option" aria-selected="false" data-y2-value="GB" id="opt-gb">United Kingdom</div>
      <div class="y2-combobox-empty" role="presentation">No results</div>
    </div>
  </div>
</div>`

async function openPage(browser) {
  const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
  await context.route(`${ORIGIN}/**`, route => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: pageHtml(markup) })
    const file = join(DIST, pathname)
    return existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 })
  })
  const page = await context.newPage()
  await page.goto(`${ORIGIN}/`)
  await page.evaluate(async () => {
    const { createCombobox } = await import('/index.js')
    window.handles = {}
    const input = document.getElementById('cb-input')
    window.handles.input = createCombobox(input)
  })
  return page
}

for (const engine of ENGINES) {
  describe(`combobox (${engine})`, () => {
    let browser
    before(async () => {
      browser = await playwright[engine].launch()
    })
    after(async () => {
      await browser?.close()
    })
    test('creates controller', async () => {
      const page = await openPage(browser)
      const expanded = await page.evaluate(() => document.getElementById('cb-input').getAttribute('aria-expanded'))
      assert.equal(expanded, 'false')
      await page.close()
    })
    test('filters on typing', async () => {
      const page = await openPage(browser)
      await page.fill('#cb-input', 'united')
      const gbHidden = await page.evaluate(() => document.getElementById('opt-gb').hidden)
      const seHidden = await page.evaluate(() => document.getElementById('opt-se').hidden)
      assert.equal(gbHidden, false)
      assert.equal(seHidden, true)
      await page.close()
    })
    test('selects option', async () => {
      const page = await openPage(browser)
      await page.click('#cb-input')
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('Enter')
      const value = await page.evaluate(() => window.handles.input.value)
      assert.equal(value, 'SE')
      await page.close()
    })
  })
}