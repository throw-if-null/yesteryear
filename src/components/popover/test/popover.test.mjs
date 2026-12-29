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

const pageHtml = body => `<!doctype html>
<html lang="en" data-palette="pastel">
<head>
  <meta charset="utf-8">
  <title>Popover</title>
  <link rel="stylesheet" href="/styles.css">
  <script>
    window.escapeDefaultPrevented = null
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') window.escapeDefaultPrevented = event.defaultPrevented
    })
  </script>
</head>
<body style="margin: 0">${body}</body>
</html>`

const pinPopover = (id, { label = 'Open popover', text = 'Rich content' } = {}) => `
  <button type="button" class="y2-button" popovertarget="${id}" id="${id}-trigger">${label}</button>
  <div id="${id}" popover class="y2-popover">${text}</div>`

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

function create(page, selector, options) {
  return page.evaluate(async ([selector, options]) => {
    const { createPopover, YesteryearError } = await import('/index.js')
    const element = selector === null ? null : document.querySelector(selector)
    try {
      window.handles ??= {}
      window.handles[selector] = options === undefined ? createPopover(element) : createPopover(element, options)
      return null
    } catch (error) {
      return { isYesteryearError: error instanceof YesteryearError, category: error.category, code: error.code, message: error.message }
    }
  }, [selector, options])
}

for (const engine of ENGINES) {
  describe(`popover (${engine})`, () => {
    let browser
    before(async () => { browser = await playwright[engine].launch() })
    after(async () => { await browser?.close() })

    test('opens and closes on click', async () => {
      const page = await openPage(browser, pinPopover('p'))
      await page.evaluate(async () => {
        const { createPopover } = await import('/index.js')
        const b = document.getElementById('p-trigger')
        window.h = createPopover(b)
      })
      const popover = await page.$('#p')
      assert.equal(await page.evaluate(() => document.getElementById('p').matches(':popover-open')), false)
      await page.click('#p-trigger')
      await page.waitForTimeout(50)
      assert.equal(await page.evaluate(() => document.getElementById('p').matches(':popover-open')), true)
      assert.equal(await page.evaluate(() => document.getElementById('p-trigger').getAttribute('aria-expanded')), 'true')
      await page.click('#p-trigger')
      await page.waitForTimeout(50)
      assert.equal(await page.evaluate(() => document.getElementById('p').matches(':popover-open')), false)
    })

    test('Escape closes and returns focus', async () => {
      const page = await openPage(browser, pinPopover('p2'))
      await page.evaluate(async () => {
        const { createPopover } = await import('/index.js')
        const b = document.getElementById('p2-trigger')
        window.h = createPopover(b)
        b.focus()
        b.click()
      })
      await page.waitForTimeout(50)
      assert.equal(await page.evaluate(() => document.getElementById('p2').matches(':popover-open')), true)
      await page.keyboard.press('Escape')
      await page.waitForTimeout(50)
      assert.equal(await page.evaluate(() => document.getElementById('p2').matches(':popover-open')), false)
      assert.equal(await page.evaluate(() => document.activeElement.id), 'p2-trigger')
      assert.equal(await page.evaluate(() => window.escapeDefaultPrevented), true)
    })

    test('invalid markup raises and changes nothing', async () => {
      const page = await openPage(browser, `<button id="b">x</button><div id="d">no popover</div>`)
      const err = await create(page, '#b', undefined)
      // no popovertarget -> no-popover
      assert.equal(err?.code, 'popover/no-popover')

      const page2 = await openPage(browser, pinPopover('p3'))
      const err2 = await create(page2, '#p3-trigger', { placement: 'sideways' })
      assert.equal(err2?.code, 'popover/invalid-option')
    })

    test('already-enhanced raises invalid-state', async () => {
      const page = await openPage(browser, pinPopover('p4'))
      await page.evaluate(async () => { const { createPopover } = await import('/index.js'); window.h1 = createPopover(document.getElementById('p4-trigger')) })
      const err = await create(page, '#p4-trigger')
      assert.equal(err?.code, 'popover/already-enhanced')
    })

    test('destroy removes mark and listeners', async () => {
      const page = await openPage(browser, pinPopover('p5'))
      await page.evaluate(async () => { const { createPopover } = await import('/index.js'); window.h = createPopover(document.getElementById('p5-trigger')) })
      await page.evaluate(() => window.h.destroy())
      const err = await create(page, '#p5-trigger')
      assert.equal(err, null)
    })

    test('positioning writes data-y2-side', async () => {
      const page = await openPage(browser, pinPopover('p6'))
      await page.evaluate(async () => { const { createPopover } = await import('/index.js'); window.h = createPopover(document.getElementById('p6-trigger'), { placement: 'right' }) })
      await page.click('#p6-trigger')
      await page.waitForTimeout(50)
      const side = await page.evaluate(() => document.getElementById('p6').dataset.y2Side)
      assert.ok(side === 'right' || side === 'left')
    })
  })
}