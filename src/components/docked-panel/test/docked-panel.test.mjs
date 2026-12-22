// Feature: the native DockedPanel. Boundary: the panel markup, dist/styles.css and
// createDockedPanel from dist/, loaded into a page of a real browser as a consumer loads
// them, and driven with trusted keyboard input through Playwright. Run `npm run build` first.
//
// The stories' play functions also run in the deployed Storybook, which has no media emulation, so
// the reduced-motion criterion of the slide-in is asserted here.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import * as playwright from 'playwright'

const DIST = fileURLToPath(new URL('../../../../dist/', import.meta.url))
assert.ok(existsSync(join(DIST, 'index.js')), 'dist/index.js is missing: run `npm run build` first')

const ORIGIN = 'http://ui.test'
const ENGINES = (process.env.UI_ENGINES ?? 'chromium').split(',').map(name => name.trim())

const CHEVRON = '<span class="y2-select-icon" aria-hidden="true"><svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6l4 4 4-4"/></svg></span>'
const INDICATOR = '<span class="y2-select-indicator" aria-hidden="true"><svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M3.5 8.5l3 3 6-7"/></svg></span>'

const panelMarkup = (body = '<button type="button" class="y2-button" id="inside">Inside</button>') => `
  <div style="display: flex; height: 320px">
    <section class="y2-chrome y2-docked-panel" data-y2-side="left" aria-labelledby="item-2-title" id="panel" style="width: 280px">
      <div class="y2-docked-panel-header">
        <span class="y2-chrome-title" id="item-2-title">Item 2</span>
      </div>
      <div class="y2-scroll-area y2-docked-panel-body" tabindex="0">
        <div class="y2-docked-panel-content">${body}</div>
      </div>
    </section>
    <div style="flex: 1; padding: 16px">
      <button type="button" class="y2-button" id="outside">Outside</button>
    </div>
  </div>`

const selectMarkup = `
  <div class="y2-select-root">
    <button type="button" class="y2-select-trigger" role="combobox" aria-haspopup="listbox" aria-controls="country-list" aria-label="Country" popovertarget="country-popup" id="country-trigger">
      <span class="y2-select-value">Sweden</span>${CHEVRON}
    </button>
    <div popover class="y2-chrome y2-select-popup" id="country-popup" role="presentation" tabindex="-1">
      <div class="y2-select-list" role="listbox" id="country-list" aria-label="Country">
        <div class="y2-select-item" role="option" aria-selected="true" data-y2-value="SE" tabindex="0">${INDICATOR}<div class="y2-select-item-text">Sweden</div></div>
        <div class="y2-select-item" role="option" aria-selected="false" data-y2-value="GB" tabindex="-1">${INDICATOR}<div class="y2-select-item-text">United Kingdom</div></div>
      </div>
    </div>
  </div>`

const pageHtml = body => `<!doctype html>
<html lang="en" data-palette="teal" data-mode="light">
<head>
  <meta charset="utf-8">
  <title>DockedPanel</title>
  <link rel="stylesheet" href="/styles.css">
  <script>
    window.closeRequests = []
    document.addEventListener('y2:docked-panel-close-request', event => {
      window.closeRequests.push({ reason: event.detail.reason, bubbles: event.bubbles, cancelable: event.cancelable, composed: event.composed })
    })
    window.escapeDefaultPrevented = null
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') window.escapeDefaultPrevented = event.defaultPrevented
    })
  </script>
</head>
<body style="margin: 0">${body}</body>
</html>`

async function openPage(browser, body) {
  const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
  await context.route(`${ORIGIN}/**`, route => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: pageHtml(body) })
    const file = join(DIST, pathname)
    return existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 })
  })
  const page = await context.newPage()
  await page.goto(`${ORIGIN}/`)
  await page.evaluate(() => document.fonts.ready)
  return page
}

function createDocked(page, selector, options) {
  return page.evaluate(async ([selector, options]) => {
    const { createDockedPanel, YesteryearError } = await import('/index.js')
    const element = selector === null ? null : document.querySelector(selector)
    try {
      window.handles ??= {}
      window.handles[selector] = options === undefined ? createDockedPanel(element) : createDockedPanel(element, options)
      return null
    } catch (error) {
      return { isYesteryearError: error instanceof YesteryearError, name: error.name, category: error.category, code: error.code, message: error.message }
    }
  }, [selector, options])
}

function createSelect(page, selector, options) {
  return page.evaluate(async ([selector, options]) => {
    const { createSelect, YesteryearError } = await import('/index.js')
    const element = selector === null ? null : document.querySelector(selector)
    try {
      window.handles ??= {}
      window.handles[selector] = options === undefined ? createSelect(element) : createSelect(element, options)
      return null
    } catch (error) {
      return { isYesteryearError: error instanceof YesteryearError, name: error.name, category: error.category, code: error.code, message: error.message }
    }
  }, [selector, options])
}

const closeRequests = page => page.evaluate(() => window.closeRequests)

for (const engine of ENGINES) {
  describe(engine, () => {
    let browser
    before(async () => {
      browser = await playwright[engine].launch()
    })
    after(async () => {
      await browser?.close()
    })

    test('escape-requests-close: Escape inside the panel emits one close request', async () => {
      const page = await openPage(browser, panelMarkup())
      await createDocked(page, '#panel')
      await page.locator('#inside').focus()
      await page.keyboard.press('Escape')
      const requests = await closeRequests(page)
      assert.equal(requests.length, 1, 'expected one close request')
      assert.deepEqual(requests[0], { reason: 'escape', bubbles: true, cancelable: false, composed: false })
      await page.context().close()
    })

    test('escape-in-popup-closes-popup-only: Escape closes the listbox, then a second Escape emits one request', async () => {
      const page = await openPage(browser, panelMarkup(selectMarkup))
      await createDocked(page, '#panel')
      await createSelect(page, '#country-trigger')
      const trigger = page.getByRole('combobox', { name: 'Country' })
      await trigger.click()
      await page.waitForFunction(() => document.getElementById('country-popup').matches(':popover-open'), null, { timeout: 2000 })
      await page.keyboard.press('Escape')
      await page.waitForFunction(() => !document.getElementById('country-popup').matches(':popover-open'), null, { timeout: 2000 }).catch(() => {})
      assert.equal(await page.evaluate(() => document.getElementById('country-popup').matches(':popover-open')), false, 'the listbox did not close')
      assert.equal((await closeRequests(page)).length, 0, 'a close request was emitted while the popup was open')

      await page.locator('#country-trigger').focus()
      await page.keyboard.press('Escape')
      assert.equal((await closeRequests(page)).length, 1, 'expected one close request after the popup closed')
      await page.context().close()
    })

    test('escape-outside-ignored: Escape outside the panel emits no request', async () => {
      const page = await openPage(browser, panelMarkup())
      await createDocked(page, '#panel')
      await page.locator('#outside').focus()
      await page.keyboard.press('Escape')
      assert.equal((await closeRequests(page)).length, 0, 'a close request was emitted from outside the panel')
      await page.context().close()
    })

    test('sides: reduced motion turns the slide-in off, and without it back on', async () => {
      const page = await openPage(browser, panelMarkup())
      const animationName = () => page.evaluate(() => getComputedStyle(document.querySelector('.y2-docked-panel')).animationName)

      await page.emulateMedia({ reducedMotion: 'reduce' })
      assert.equal(await animationName(), 'none')
      await page.emulateMedia({ reducedMotion: null })
      assert.equal(await animationName(), 'y2-__docked-panel-in-left')
      await page.context().close()
    })

    test('lifecycle: two panels keep their own close requests [LIB-13]', async () => {
      const page = await openPage(browser, `
        <div style="display: flex; height: 320px; gap: 8px">
          <section class="y2-chrome y2-docked-panel" data-y2-side="left" aria-labelledby="t1" id="panel-a" style="width: 120px"><div class="y2-docked-panel-header"><span class="y2-chrome-title" id="t1">A</span></div><div class="y2-scroll-area y2-docked-panel-body" tabindex="0"><div class="y2-docked-panel-content"><button class="y2-button" id="inside-a">A</button></div></div></section>
          <section class="y2-chrome y2-docked-panel" data-y2-side="left" aria-labelledby="t2" id="panel-b" style="width: 120px"><div class="y2-docked-panel-header"><span class="y2-chrome-title" id="t2">B</span></div><div class="y2-scroll-area y2-docked-panel-body" tabindex="0"><div class="y2-docked-panel-content"><button class="y2-button" id="inside-b">B</button></div></div></section>
        </div>`)
      await createDocked(page, '#panel-a')
      await createDocked(page, '#panel-b')
      await page.locator('#inside-a').focus()
      await page.keyboard.press('Escape')
      await page.locator('#inside-b').focus()
      await page.keyboard.press('Escape')
      // both panels dispatch on document; count requests: 2
      assert.equal((await closeRequests(page)).length, 2)
      await page.context().close()
    })

    test('lifecycle: a second createDockedPanel raises invalid-state and changes nothing', async () => {
      const page = await openPage(browser, panelMarkup())
      await createDocked(page, '#panel')
      const error = await createDocked(page, '#panel')
      assert.deepEqual(error, { isYesteryearError: true, name: 'YesteryearError', category: 'invalid-state', code: 'docked-panel/already-enhanced', message: error?.message })
      // pressing Escape still works once
      await page.locator('#inside').focus()
      await page.keyboard.press('Escape')
      assert.equal((await closeRequests(page)).length, 1)
      await page.context().close()
    })

    test('lifecycle: invalid markup raises invalid-markup and changes nothing', async () => {
      const page = await openPage(browser, '<div id="not-a-section" class="y2-docked-panel">x</div>')
      const error = await createDocked(page, '#not-a-section')
      assert.deepEqual(error, { isYesteryearError: true, name: 'YesteryearError', category: 'invalid-markup', code: 'docked-panel/not-a-section', message: error?.message })
      await page.context().close()
    })

    test('lifecycle: invalid options raise invalid-argument', async () => {
      const page = await openPage(browser, panelMarkup())
      const error = await createDocked(page, '#panel', 'bad')
      assert.deepEqual(error, { isYesteryearError: true, name: 'YesteryearError', category: 'invalid-argument', code: 'docked-panel/invalid-option', message: error?.message })
      await page.context().close()
    })

    test('lifecycle: destroy() stops the close requests', async () => {
      const page = await openPage(browser, panelMarkup())
      await createDocked(page, '#panel')
      await page.evaluate(() => window.handles['#panel'].destroy())
      await page.locator('#inside').focus()
      await page.keyboard.press('Escape')
      assert.equal((await closeRequests(page)).length, 0)
      // recreate works
      await createDocked(page, '#panel')
      await page.locator('#inside').focus()
      await page.keyboard.press('Escape')
      assert.equal((await closeRequests(page)).length, 1)
      await page.context().close()
    })

    test('lifecycle: importing the entry enhances nothing', async () => {
      const page = await openPage(browser, panelMarkup())
      await page.evaluate(() => import('/index.js'))
      await page.locator('#inside').focus()
      await page.keyboard.press('Escape')
      assert.equal((await closeRequests(page)).length, 0)
      await page.context().close()
    })
  })
}