// Feature: the native Toolbar. Boundary: the toolbar markup, dist/styles.css and createToolbar from
// dist/, loaded into a page of a real browser as a consumer loads them, and driven with
// trusted keyboard and pointer input through Playwright. Run `npm run build` first.
//
// The story play functions in Toolbar.stories.ts emulate input with Testing Library. The controller
// handles focus and disabled activation in script, so trusted input checks the real gestures and
// what the browser does around them. The criteria, the controller's lifecycle and its composition
// with Toggle and Tooltip are tested here.
//
// The tests run in Chromium. UI_ENGINES=chromium,firefox,webkit runs them in each listed engine, as
// CI does.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import * as playwright from 'playwright'
import { installListeners, listenerSnapshot } from '../../../../testing/listeners.test-support.mjs'

const DIST = fileURLToPath(new URL('../../../../dist/', import.meta.url))
assert.ok(existsSync(join(DIST, 'index.js')), 'dist/index.js is missing: run `npm run build` first')

const ORIGIN = 'http://ui.test'
const ENGINES = (process.env.UI_ENGINES ?? 'chromium').split(',').map(name => name.trim())

const PIN = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" />
  <circle cx="12" cy="10" r="2.5" />
</svg>`
const PENCIL = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <path d="M4 20h4L19 9l-4-4L4 16v4z" />
</svg>`

const mapTools = (orientation = 'horizontal') => `
  <div style="padding: 32px">
    <div role="toolbar" class="y2-chrome y2-toolbar" aria-label="Map tools" aria-orientation="${orientation}" id="toolbar">
      <button type="button" class="y2-button y2-toggle" data-y2-variant="ghost" data-y2-size="icon" aria-label="Place pin" aria-pressed="false" aria-describedby="place-pin-tip">${PIN}</button>
      <button type="button" class="y2-button y2-toggle" data-y2-variant="ghost" data-y2-size="icon" aria-label="Draw area" aria-pressed="false" aria-describedby="draw-area-tip">${PENCIL}</button>
    </div>
  </div>
  <div id="place-pin-tip" popover="manual" class="y2-tooltip" role="tooltip">Place pin (P)</div>
  <div id="draw-area-tip" popover="manual" class="y2-tooltip" role="tooltip">Draw area (D)</div>`

const zoomTools = `
  <div style="padding: 32px">
    <div role="toolbar" class="y2-chrome y2-toolbar" aria-label="Zoom" aria-orientation="horizontal" id="toolbar">
      <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="sm">Zoom in</button>
      <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="sm" aria-disabled="true">Zoom out</button>
      <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="sm">Reset</button>
    </div>
    <output id="zoom-count">0</output>
  </div>
  <script>
    const out = document.getElementById('zoom-count')
    const zoomOut = [...document.querySelectorAll('#toolbar button')].find(b => b.textContent.trim() === 'Zoom out')
    zoomOut.addEventListener('click', () => { out.textContent = String(Number(out.textContent) + 1) })
  </script>`

// A native disabled item at both ends of the roving order, between enabled items.
const nativeDisabledTools = `
  <div style="padding: 32px">
    <div role="toolbar" class="y2-chrome y2-toolbar" aria-label="Edit" aria-orientation="horizontal" id="toolbar">
      <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="sm" id="paste" disabled>Paste</button>
      <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="sm" id="cut">Cut</button>
      <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="sm" id="clear">Clear</button>
      <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="sm" id="copy" disabled>Copy</button>
    </div>
    <output id="edit-count">0</output>
  </div>
  <script>
    const out = document.getElementById('edit-count')
    for (const button of document.querySelectorAll('#toolbar button')) {
      button.addEventListener('click', () => { out.textContent = String(Number(out.textContent) + 1) })
    }
  </script>`

// Both disabled forms in one roving order: an aria-disabled item first, a native disabled one
// between enabled items, and a counter on every item's click.
const mixedDisabledTools = `
  <div style="padding: 32px">
    <div role="toolbar" class="y2-chrome y2-toolbar" aria-label="Format" aria-orientation="horizontal" id="toolbar">
      <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="sm" id="bold" aria-disabled="true">Bold</button>
      <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="sm" id="italic">Italic</button>
      <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="sm" id="underline" disabled>Underline</button>
      <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="sm" id="mono">Mono</button>
    </div>
    <output id="format-count">0</output>
  </div>
  <script>
    const out = document.getElementById('format-count')
    for (const button of document.querySelectorAll('#toolbar button')) {
      button.addEventListener('click', () => { out.textContent = String(Number(out.textContent) + 1) })
    }
  </script>`

const brokenTools = `
  <div id="not-a-toolbar">no role</div>
  <div role="toolbar" id="empty-toolbar" aria-label="Empty"></div>
  <button id="not-toolbar" type="button">x</button>
  <div role="toolbar" class="y2-chrome y2-toolbar" aria-label="Map tools" aria-orientation="horizontal" id="toolbar">
    <button type="button" class="y2-button" aria-label="Place pin">Place pin</button>
    <button type="button" class="y2-button" aria-label="Draw area">Draw area</button>
  </div>`

const pageHtml = body => `<!doctype html>
<html lang="en" data-palette="teal" data-mode="light">
<head>
  <meta charset="utf-8">
  <title>Toolbar</title>
  <link rel="stylesheet" href="/styles.css">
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
  await installListeners(context)
  const page = await context.newPage()
  await page.goto(`${ORIGIN}/`)
  await page.evaluate(() => document.fonts.ready)
  return page
}

async function enhanceMap(page) {
  await page.evaluate(async () => {
    const native = await import('/index.js')
    window.handles = window.handles || {}
    for (const button of document.querySelectorAll('#toolbar button.y2-toggle')) native.createToggle(button)
    const group = native.createTooltipGroup({ delay: 0 })
    for (const button of document.querySelectorAll('#toolbar button[aria-describedby]')) native.createTooltip(button, { group })
    window.handles.toolbar = native.createToolbar(document.getElementById('toolbar'))
    window.handles['#toolbar'] = window.handles.toolbar
  })
}

async function enhanceToolbar(page) {
  await page.evaluate(async () => {
    const native = await import('/index.js')
    window.handles = window.handles || {}
    window.handles.toolbar = native.createToolbar(document.getElementById('toolbar'))
    window.handles['#toolbar'] = window.handles.toolbar
  })
}

function create(page, selector, options) {
  return page.evaluate(async ([selector, options]) => {
    const native = await import('/index.js')
    const root = selector === null ? null : document.querySelector(selector)
    try {
      window.handles = window.handles || {}
      const handle = options === undefined ? native.createToolbar(root) : native.createToolbar(root, options)
      if (selector !== null) window.handles[selector] = handle
      return null
    } catch (error) {
      return { isYesteryearError: error instanceof native.YesteryearError, name: error.name, category: error.category, code: error.code, message: error.message }
    }
  }, [selector, options])
}

const destroy = (page, selector = '#toolbar') => page.evaluate(selector => window.handles[selector].destroy(), selector)

const focusedLabel = page => page.evaluate(() => document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent?.trim() || '')

const toolbarContainsFocus = page => page.evaluate(() => document.querySelector('#toolbar')?.contains(document.activeElement) ?? false)

async function hoverAndSettle(page, selector, ms) {
  const box = await page.locator(selector).boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.waitForTimeout(ms)
}

const listeners = (page, expressions) => listenerSnapshot(page, expressions)
const listenerTargets = () => ['document.getElementById("toolbar")']

for (const engine of ENGINES) {
  describe(engine, () => {
    let browser
    before(async () => {
      browser = await playwright[engine].launch()
    })
    after(async () => {
      await browser?.close()
    })

    test('toolbar-named: the toolbar is exposed under its name, and Tab reaches its first item', async () => {
      const page = await openPage(browser, mapTools('horizontal'))
      await enhanceMap(page)
      // The accessibility tree, not the fixture literal: getByRole computes the accessible name.
      assert.equal(await page.getByRole('toolbar', { name: 'Map tools' }).count(), 1)
      // The behavior of the roving tab stop: one Tab enters the toolbar at its first item.
      await page.keyboard.press('Tab')
      assert.equal(await focusedLabel(page), 'Place pin')
      await page.context().close()
    })

    test('arrow-focus: ArrowRight then ArrowLeft move focus and Tab leaves the toolbar', async () => {
      const page = await openPage(browser, mapTools('horizontal'))
      await enhanceMap(page)
      await page.evaluate(() => document.querySelector('#toolbar button[aria-label="Place pin"]').focus())
      await page.keyboard.press('ArrowRight')
      assert.equal(await focusedLabel(page), 'Draw area')
      await page.keyboard.press('ArrowLeft')
      assert.equal(await focusedLabel(page), 'Place pin')
      await page.keyboard.press('Tab')
      assert.equal(await toolbarContainsFocus(page), false)
      await page.context().close()
    })

    test('composed-state: clicking Place pin presses it and leaves Draw area unpressed', async () => {
      const page = await openPage(browser, mapTools('horizontal'))
      await enhanceMap(page)
      await page.click('#toolbar button[aria-label="Place pin"]')
      const state = await page.evaluate(() => ({
        pin: document.querySelector('#toolbar button[aria-label="Place pin"]').getAttribute('aria-pressed'),
        draw: document.querySelector('#toolbar button[aria-label="Draw area"]').getAttribute('aria-pressed'),
      }))
      assert.equal(state.pin, 'true')
      assert.equal(state.draw, 'false')
      await page.context().close()
    })

    test('composed-tooltip: hovering Draw area shows "Draw area (D)"', async () => {
      const page = await openPage(browser, mapTools('horizontal'))
      await enhanceMap(page)
      await hoverAndSettle(page, '#toolbar button[aria-label="Draw area"]', 100)
      const tip = await page.evaluate(() => {
        const el = document.getElementById('draw-area-tip')
        return { open: el.matches(':popover-open'), text: el.textContent.trim() }
      })
      assert.equal(tip.open, true)
      assert.equal(tip.text, 'Draw area (D)')
      await page.context().close()
    })

    test('aria-disabled-navigation: arrows, Home and End reach the aria-disabled item, which focuses but never activates', async () => {
      const page = await openPage(browser, zoomTools)
      await enhanceToolbar(page)
      const stops = await page.evaluate(() => [...document.querySelectorAll('#toolbar button')].map(item => item.getAttribute('tabindex')))
      assert.deepEqual(stops, ['0', '-1', '-1'])

      await page.locator('#toolbar button', { hasText: 'Zoom in' }).focus()
      assert.equal(await focusedLabel(page), 'Zoom in')
      await page.keyboard.press('ArrowRight')
      assert.equal(await focusedLabel(page), 'Zoom out')

      // Enter and Space on the focused aria-disabled item activate nothing.
      await page.keyboard.press('Enter')
      await page.keyboard.press(' ')
      assert.equal(await page.evaluate(() => document.getElementById('zoom-count').textContent), '0')

      // Home and End move over it in both directions, and it can receive focus each time.
      await page.keyboard.press('Home')
      assert.equal(await focusedLabel(page), 'Zoom in')
      await page.keyboard.press('End')
      assert.equal(await focusedLabel(page), 'Reset')
      await page.keyboard.press('ArrowLeft')
      assert.equal(await focusedLabel(page), 'Zoom out')
      assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-disabled')), 'true')

      // A trusted click reaches it — it is focusable — but activates nothing.
      await page.click('#toolbar button[aria-disabled="true"]', { force: true })
      await page.waitForTimeout(50)
      assert.equal(await focusedLabel(page), 'Zoom out')
      assert.equal(await page.evaluate(() => document.getElementById('zoom-count').textContent), '0')

      // The roving focus continues past it.
      await page.keyboard.press('ArrowRight')
      assert.equal(await focusedLabel(page), 'Reset')
      await page.context().close()
    })

    test('native-disabled-navigation: arrows, Home and End skip the native disabled item, which never holds the tab stop', async () => {
      const page = await openPage(browser, nativeDisabledTools)
      await enhanceToolbar(page)
      // The tab stop is the first item the native disabled attribute does not bar.
      const stops = await page.evaluate(() => [...document.querySelectorAll('#toolbar button')].map(item => [item.id, item.getAttribute('tabindex')]))
      assert.deepEqual(stops, [['paste', '-1'], ['cut', '0'], ['clear', '-1'], ['copy', '-1']])

      await page.locator('#cut').focus()
      assert.equal(await focusedLabel(page), 'Cut')
      // Backward from the first navigable item wraps over both disabled items.
      await page.keyboard.press('ArrowLeft')
      assert.equal(await focusedLabel(page), 'Clear')
      // Forward from the last navigable item wraps over both disabled items.
      await page.keyboard.press('ArrowRight')
      assert.equal(await focusedLabel(page), 'Cut')
      // End skips the trailing disabled item, Home the leading one.
      await page.keyboard.press('End')
      assert.equal(await focusedLabel(page), 'Clear')
      await page.keyboard.press('Home')
      assert.equal(await focusedLabel(page), 'Cut')

      // The browser focuses no disabled button, so the roving focus never lands on one.
      await page.evaluate(() => document.getElementById('paste').focus())
      assert.equal(await focusedLabel(page), 'Cut', 'the native disabled item received DOM focus')
      await page.evaluate(() => document.getElementById('copy').focus())
      assert.equal(await focusedLabel(page), 'Cut', 'the native disabled item received DOM focus')
      await page.context().close()
    })

    test('disabled-real-input: with trusted keyboard and pointer input, both disabled forms keep their focus and activation rules', async () => {
      const page = await openPage(browser, mixedDisabledTools)
      await enhanceToolbar(page)
      const counter = () => page.evaluate(() => document.getElementById('format-count').textContent)

      // An aria-disabled item can hold the tab stop; the native disabled one cannot.
      const stops = await page.evaluate(() => [...document.querySelectorAll('#toolbar button')].map(item => [item.id, item.getAttribute('tabindex')]))
      assert.deepEqual(stops, [['bold', '0'], ['italic', '-1'], ['underline', '-1'], ['mono', '-1']])

      await page.locator('#italic').focus()
      assert.equal(await focusedLabel(page), 'Italic')
      // ArrowRight skips the native disabled item to the next enabled one.
      await page.keyboard.press('ArrowRight')
      assert.equal(await focusedLabel(page), 'Mono')
      // ArrowLeft steps back over the native disabled item, and on to the aria-disabled item,
      // which receives the focus.
      await page.keyboard.press('ArrowLeft')
      assert.equal(await focusedLabel(page), 'Italic')
      await page.keyboard.press('ArrowLeft')
      assert.equal(await focusedLabel(page), 'Bold')
      assert.equal(await page.evaluate(() => document.activeElement.id), 'bold')

      // Enter and Space on the aria-disabled item activate nothing.
      await page.keyboard.press('Enter')
      await page.keyboard.press(' ')
      assert.equal(await counter(), '0')

      // A trusted pointer press on the native disabled item reaches no control: the browser
      // retargets it, the focus falls to the page, and nothing activates. Every supported engine
      // behaves the same here.
      await page.click('#underline', { force: true })
      await page.waitForTimeout(50)
      assert.equal(await page.evaluate(() => document.activeElement.localName), 'body', 'the native disabled item received the pointer focus')
      assert.equal(await counter(), '0')

      // A trusted pointer click on the aria-disabled item moves the focus to it and activates
      // nothing.
      await page.locator('#italic').focus()
      assert.equal(await page.evaluate(() => document.activeElement.id), 'italic')
      await page.click('#bold', { force: true })
      await page.waitForTimeout(50)
      assert.equal(await page.evaluate(() => document.activeElement.id), 'bold')
      assert.equal(await counter(), '0')

      // The counter counts a click on an enabled item, so the zeros above were the guards'.
      await page.click('#mono')
      assert.equal(await focusedLabel(page), 'Mono')
      assert.equal(await counter(), '1')
      await page.context().close()
    })

    test('vertical: ArrowDown and ArrowUp move focus', async () => {
      const page = await openPage(browser, mapTools('vertical'))
      await enhanceMap(page)
      await page.evaluate(() => document.querySelector('#toolbar button[aria-label="Place pin"]').focus())
      await page.keyboard.press('ArrowDown')
      assert.equal(await focusedLabel(page), 'Draw area')
      await page.keyboard.press('ArrowUp')
      assert.equal(await focusedLabel(page), 'Place pin')
      await page.context().close()
    })

    test('controller: a second createToolbar raises invalid-state, and the first keeps control', async () => {
      const page = await openPage(browser, mapTools('horizontal'))
      await enhanceMap(page)
      const once = await listeners(page, listenerTargets())
      const error = await create(page, '#toolbar', {})
      assert.deepEqual(
        { ...error, message: undefined },
        { isYesteryearError: true, name: 'YesteryearError', category: 'invalid-state', code: 'toolbar/already-enhanced', message: undefined },
      )
      assert.ok(error.message.length > 0)
      assert.deepEqual(await listeners(page, listenerTargets()), once)
      await page.evaluate(() => document.querySelector('#toolbar button[aria-label="Place pin"]').focus())
      await page.keyboard.press('ArrowRight')
      assert.equal(await focusedLabel(page), 'Draw area')
      await page.context().close()
    })

    test('controller: wrong markup or options raise an error and change nothing', async () => {
      const page = await openPage(browser, brokenTools)
      const initial = await page.evaluate(() => document.documentElement.outerHTML)
      const initialListeners = await listeners(page, ['document.getElementById("toolbar")'])
      const cases = [
        [null, undefined, 'toolbar/not-a-toolbar'],
        ['#not-a-toolbar', undefined, 'toolbar/not-a-toolbar'],
        ['#empty-toolbar', undefined, 'toolbar/without-item'],
        ['#not-toolbar', undefined, 'toolbar/not-a-toolbar'],
        ['#toolbar', 'yes', 'toolbar/invalid-option'],
        ['#toolbar', null, 'toolbar/invalid-option'],
      ]
      for (const [selector, options, code] of cases) {
        const error = await create(page, selector, options)
        assert.deepEqual(
          { ...error, message: undefined },
          { isYesteryearError: true, name: 'YesteryearError', category: code === 'toolbar/invalid-option' ? 'invalid-argument' : 'invalid-markup', code, message: undefined },
          `createToolbar(${JSON.stringify(selector)}, ${JSON.stringify(options)})`,
        )
        assert.ok(error.message.length > 0)
      }
      assert.equal(await page.evaluate(() => document.documentElement.outerHTML), initial)
      assert.deepEqual(await listeners(page, ['document.getElementById("toolbar")']), initialListeners)
      // None of the failed calls marked the toolbar as enhanced.
      assert.equal(await create(page, '#toolbar'), null)
      await page.context().close()
    })

    test('controller: destroy() removes listeners and tabindex and re-enhancement works', async () => {
      const page = await openPage(browser, mapTools('horizontal'))
      const initial = await page.evaluate(() => document.documentElement.outerHTML)
      await page.evaluate(async () => {
        const native = await import('/index.js')
        window.handles = window.handles || {}
        window.handles.toolbar = native.createToolbar(document.getElementById('toolbar'))
        window.handles['#toolbar'] = window.handles.toolbar
      })
      await page.evaluate(() => document.querySelector('#toolbar button[aria-label="Place pin"]').focus())
      await destroy(page)
      const afterDestroy = await page.evaluate(() => document.documentElement.outerHTML)
      assert.equal(afterDestroy, initial, 'destroy() left an added attribute')
      assert.equal(await page.evaluate(() => document.getElementById('toolbar').querySelectorAll('button').length === 2), true)
      assert.equal(await page.evaluate(() => Object.getOwnPropertySymbols(document.getElementById('toolbar')).length), 0)
      // A second destroy() does nothing.
      // A second destroy must resolve, not reject: a rejection fails this test.
      await destroy(page)
      assert.equal(await page.evaluate(() => document.documentElement.outerHTML), initial)
      // Re-enhancement works.
      await enhanceMap(page)
      await page.evaluate(() => document.querySelector('#toolbar button[aria-label="Place pin"]').focus())
      await page.keyboard.press('ArrowRight')
      assert.equal(await focusedLabel(page), 'Draw area')
      await page.context().close()
    })

    test('controller: importing the entry enhances nothing and adds no listener', async () => {
      const page = await openPage(browser, mapTools('horizontal'))
      const initial = await listeners(page, listenerTargets())
      await page.evaluate(() => import('/index.js').then(() => undefined))
      assert.deepEqual(await listeners(page, listenerTargets()), initial)
      await page.context().close()
    })

    test('controller: two toolbars with different configuration keep their own roving focus [LIB-13]', async () => {
      const page = await openPage(browser, `
        <div style="padding: 32px; display: grid; gap: 16px">
          <div role="toolbar" class="y2-chrome y2-toolbar" aria-label="Map tools" aria-orientation="horizontal" id="toolbar-a">
            <button type="button" class="y2-button" aria-label="Place pin">Place pin</button>
            <button type="button" class="y2-button" aria-label="Draw area">Draw area</button>
          </div>
          <div role="toolbar" class="y2-chrome y2-toolbar" aria-label="Zoom" aria-orientation="vertical" id="toolbar-b">
            <button type="button" class="y2-button">Zoom in</button>
            <button type="button" class="y2-button">Zoom out</button>
          </div>
        </div>`)
      await page.evaluate(async () => {
        const native = await import('/index.js')
        native.createToolbar(document.getElementById('toolbar-a'))
        native.createToolbar(document.getElementById('toolbar-b'))
      })
      await page.evaluate(() => document.querySelector('#toolbar-a button').focus())
      await page.keyboard.press('ArrowRight')
      assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'Draw area')
      await page.evaluate(() => document.querySelector('#toolbar-b button').focus())
      await page.keyboard.press('ArrowDown')
      assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'Zoom out')
      await page.context().close()
    })
  })
}