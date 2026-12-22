// Feature: the native consumer. Boundary: the static HTML pages of this folder, served from the
// non-root path /ui/ of a real HTTP server over the build output in dist/, in a real browser. The
// pages are css-only.html, which holds every family without a controller, and one page per
// controller family. Their criteria are the consumer criteria of UI-018 and UI-040.
// Run `npm run build` first; the browsers are Playwright's (`npx playwright install chromium`).
//
// UI_ENGINES=chromium,firefox,webkit runs the tests in each listed engine, as CI does.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { existsSync, readFileSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import * as playwright from 'playwright'
import { installListeners } from './listeners.test-support.mjs'

const DIST = fileURLToPath(new URL('../dist/', import.meta.url))
const HERE = fileURLToPath(new URL('.', import.meta.url))
const DATA = join(HERE, 'data')
assert.ok(existsSync(join(DIST, 'index.js')), 'dist/index.js is missing: run `npm run build` first')

const ENGINES = (process.env.UI_ENGINES ?? 'chromium').split(',').map(name => name.trim())
const MOUNT = '/ui/'

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
}

// Serves the pages of `data/` and the build output under MOUNT, and records every request's path
// and status. A path that escapes a served directory, or is outside MOUNT, gets a 404.
function startServer() {
  const requests = []
  const server = createServer((req, res) => {
    const { pathname } = new URL(req.url, 'http://127.0.0.1')
    const record = status => requests.push({ path: pathname, status })
    const relative = pathname.startsWith(MOUNT) ? pathname.slice(MOUNT.length) : null
    const candidates = relative === null ? [] : [
      [join(DATA, relative), DATA],
      [join(DIST, relative), DIST],
    ]
    const file = candidates
      .map(([candidate, base]) => (resolve(candidate).startsWith(resolve(base) + sep) && existsSync(candidate) ? candidate : null))
      .find(candidate => candidate !== null)
    if (file === null || file === undefined) {
      record(404)
      res.writeHead(404)
      res.end()
      return
    }
    record(200)
    res.writeHead(200, { 'content-type': CONTENT_TYPES[extname(file)] ?? 'application/octet-stream' })
    res.end(readFileSync(file))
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

// Every URL the page requested, as the browser saw it, so a request that left the server is
// visible too: the pages must work offline, with no CDN and no bundler.
function requestedUrls(page) {
  const urls = []
  page.on('request', request => urls.push(request.url()))
  return urls
}

const servedModules = harness => harness.requests
  .filter(request => request.status === 200 && request.path.endsWith('.js'))
  .map(request => request.path)

// The native module folder of each served JS path: the controller family, or a shared crosscut.
const moduleFamilies = paths => [...new Set(paths.map(path => path.slice(MOUNT.length).split('/').at(-2)))]

const SHARED_MODULES = new Set(['controller-lifecycle', 'yesteryear-error', 'positioning', 'realm', 'themes'])

// One page per controller family. `ready` is the mark the page sets after it initialized the
// controller; `smoke` drives the family once; `withoutScripts` asserts the documented fallback.
const CONTROLLER_PAGES = [
  {
    page: 'alert-dialog.html',
    family: 'alert-dialog',    ready: 'alertDialogReady',
    async smoke(page) {
      await page.click('#open-delete')
      assert.equal(await page.locator('#delete-item').isVisible(), true, 'the trigger did not open the alert dialog')
      await page.click('#delete-item button[value="cancel"]')
      await page.waitForSelector('#delete-item', { state: 'hidden' })
      assert.equal(await page.evaluate(() => window.lastReturnValue), 'cancel')
    },
    async withoutScripts(page) {
      await assertStaysClosedOrClosesNatively(page, '#open-delete', '#delete-item')
    },
  },
  {
    page: 'dialog.html',
    family: 'dialog',
    ready: 'dialogReady',
    async smoke(page) {
      await page.click('#open-login')
      assert.equal(await page.locator('#login').isVisible(), true, 'the trigger did not open the dialog')
      await page.keyboard.press('Escape')
      await page.waitForSelector('#login', { state: 'hidden' })
    },
    async withoutScripts(page) {
      await assertStaysClosedOrClosesNatively(page, '#open-login', '#login')
    },
  },
  {
    page: 'docked-panel.html',
    family: 'docked-panel',
    ready: 'dockedPanelReady',
    async smoke(page) {
      await page.focus('#panel-action')
      await page.keyboard.press('Escape')
      await page.waitForFunction(() => window.closeRequests?.length === 1)
      assert.deepEqual(await page.evaluate(() => window.closeRequests), [{ reason: 'escape' }])
    },
    async withoutScripts(page) {
      assert.equal(await page.locator('#item-panel').isVisible(), true, 'the panel did not render')
      await page.focus('#panel-action')
      await page.keyboard.press('Escape')
      assert.equal(await page.locator('#item-panel').isVisible(), true, 'the panel closed without a controller')
    },
  },
  {
    page: 'dropdown-menu.html',
    family: 'dropdown-menu',
    ready: 'dropdownMenuReady',
    async smoke(page) {
      await page.click('#country-trigger')
      assert.equal(await page.locator('#country-menu').isVisible(), true, 'the trigger did not open the menu')
      await page.click('#country-menu [role="menuitemradio"][value="United Kingdom"]')
      assert.equal(await page.evaluate(() => window.lastCountry), 'United Kingdom')
      assert.equal(await page.getAttribute('#country-menu [value="United Kingdom"]', 'aria-checked'), 'true')
      await page.waitForSelector('#country-menu', { state: 'hidden' })
    },
    async withoutScripts(page) {
      await assertOpensAndClosesNatively(page, '#country-trigger', '#country-menu')
    },
  },
  {
    page: 'sheet.html',
    family: 'sheet',
    ready: 'sheetReady',
    async smoke(page) {
      await page.click('#open-settings')
      assert.equal(await page.locator('#settings').isVisible(), true, 'the trigger did not open the sheet')
      await page.keyboard.press('Escape')
      await page.waitForSelector('#settings', { state: 'hidden' })
    },
    async withoutScripts(page) {
      await assertStaysClosedOrClosesNatively(page, '#open-settings', '#settings')
    },
  },
  {
    page: 'toast.html',
    family: 'toast',
    ready: 'toastReady',
    async smoke(page) {
      assert.equal(await page.locator('.y2-toast').first().isVisible(), true, 'the manager added no visible toast')
      await page.click('.y2-toast [aria-label="Close"]')
      await page.waitForSelector('.y2-toast', { state: 'detached' })
    },
    async withoutScripts(page) {
      assert.equal(await page.locator('.y2-toast-viewport').count(), 0, 'a viewport exists without the manager')
      assert.equal(await page.locator('.y2-toast').count(), 0, 'a toast exists without the manager')
    },
  },
  {
    page: 'toggle-group.html',
    family: 'toggle-group',
    ready: 'toggleGroupReady',
    async smoke(page) {
      await page.click('#status [value="contacted"]')
      assert.equal(await page.getAttribute('#status [value="contacted"]', 'aria-pressed'), 'true')
      assert.deepEqual(await page.evaluate(() => window.lastStatus), ['contacted'])
    },
    async withoutScripts(page) {
      const first = '#status [value="new"]'
      const second = '#status [value="contacted"]'
      assert.equal(await page.getAttribute(first, 'aria-pressed'), 'true')
      assert.equal(await page.getAttribute(first, 'tabindex'), null, 'a toggle has a roving tab stop without the controller')
      await page.click(second)
      assert.equal(await page.getAttribute(second, 'aria-pressed'), 'false', 'a click changed the state without the controller')
    },
  },
  {
    page: 'toggle.html',
    family: 'toggle',
    ready: 'toggleReady',
    async smoke(page) {
      await page.evaluate(() => {
        window.changes = []
        document.querySelector('.y2-toggle').addEventListener('y2:toggle-change', event => window.changes.push(event.detail))
      })
      await page.click('.y2-toggle')
      assert.equal(await page.getAttribute('.y2-toggle', 'aria-pressed'), 'true')
      assert.deepEqual(await page.evaluate(() => window.changes), [{ pressed: true }])
    },
    async withoutScripts(page) {
      assert.equal(await page.getAttribute('.y2-toggle', 'aria-pressed'), 'false')
      await page.click('.y2-toggle')
      assert.equal(await page.getAttribute('.y2-toggle', 'aria-pressed'), 'false', 'a click changed the state without the controller')
    },
  },
  {
    page: 'toolbar.html',
    families: ['toolbar', 'toggle', 'tooltip'],
    ready: 'toolbarReady',
    async smoke(page) {
      await page.focus('#place-pin')
      await page.keyboard.press('ArrowRight')
      assert.equal(await page.evaluate(() => document.activeElement.id), 'draw-area', 'the arrow key did not move focus')
      await page.click('#place-pin')
      assert.equal(await page.getAttribute('#place-pin', 'aria-pressed'), 'true')
      await page.hover('#draw-area')
      await page.waitForFunction(() => document.getElementById('draw-area-tip').matches(':popover-open'))
    },
    async withoutScripts(page) {
      assert.equal(await page.getAttribute('#place-pin', 'aria-pressed'), 'false')
      assert.equal(await page.getAttribute('#place-pin', 'tabindex'), null, 'a toolbar item has a roving tab stop without the controller')
      await page.click('#place-pin')
      assert.equal(await page.getAttribute('#place-pin', 'aria-pressed'), 'false', 'a click changed the state without the toggle controller')
      await page.hover('#draw-area')
      assert.equal(await page.locator('#draw-area-tip').isVisible(), false, 'the tooltip showed without the tooltip controller')
    },
  },
  {
    page: 'tooltip.html',
    family: 'tooltip',
    ready: 'tooltipReady',
    async smoke(page) {
      await page.hover('#pin-trigger')
      await page.waitForFunction(() => document.getElementById('pin-tip').matches(':popover-open'))
      await page.keyboard.press('Escape')
      await page.waitForFunction(() => !document.getElementById('pin-tip').matches(':popover-open'))
    },
    async withoutScripts(page) {
      await page.hover('#pin-trigger')
      assert.equal(await page.locator('#pin-tip').isVisible(), false, 'the tooltip showed without the controller')
    },
  },
]

const CONTROLLER_FAMILIES = new Set(CONTROLLER_PAGES.flatMap(entry => entry.families ?? [entry.family]))

// The CSS-only page holds one root of every family that has no controller, so a family that
// disappears from the page fails the test.
const CSS_ONLY_ROOTS = [
  '.y2-badge',
  '.y2-button',
  '.y2-input',
  '.y2-input-group',
  '.y2-label',
  '.y2-scroll-area',
  '.y2-separator',
  '.y2-slider',
  '.y2-text',
  '.y2-textarea',
  '.y2-window',
]

async function assertStaysClosedOrClosesNatively(page, trigger, dialog) {
  assert.equal(await page.locator(dialog).isVisible(), false, 'the dialog is open before its trigger')
  await page.click(trigger)
  // Invoker commands are progressive enhancement: where the browser supports them the dialog
  // opens without a script, and the browser's own Escape closes it. Where it does not, the
  // trigger does nothing.
  if (await page.locator(dialog).isVisible()) {
    await page.keyboard.press('Escape')
    await page.waitForSelector(dialog, { state: 'hidden' })
  }
}

async function assertOpensAndClosesNatively(page, trigger, popup) {
  await page.click(trigger)
  assert.equal(await page.locator(popup).isVisible(), true, 'the popover did not open without a script')
  await page.keyboard.press('Escape')
  await page.waitForSelector(popup, { state: 'hidden' })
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

    test('css-only-page: the page served from a non-root path renders every CSS-only family with fonts and requests no design-system JS', async () => {
      const harness = await startServer()
      try {
        const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
        const page = await context.newPage()
        const urls = requestedUrls(page)
        await page.goto(`${harness.origin}${MOUNT}css-only.html`)
        // A face of each family the retro theme uses is loaded, whatever weight the page renders it at.
        await page.waitForFunction(
          () => {
            const loaded = family => [...document.fonts].some(face => face.family === family && face.status === 'loaded')
            return document.fonts.status === 'loaded' && loaded('Space Mono') && loaded('IBM Plex Sans')
          },
          null,
          { timeout: 5000 },
        )
        for (const root of CSS_ONLY_ROOTS) {
          assert.equal(await page.locator(root).first().isVisible(), true, `${root} is not visible`)
        }

        for (const url of urls) assert.ok(url.startsWith(harness.origin), `${url} left the local origin`)
        const served = harness.requests.filter(request => request.status === 200)
        assert.ok(served.some(request => request.path === `${MOUNT}styles.css`), 'the stylesheet was not served')
        assert.ok(
          served.some(request => request.path.startsWith(`${MOUNT}fonts/`) && request.path.endsWith('.woff2')),
          'no font file was served',
        )
        assert.deepEqual(
          harness.requests.filter(request => request.path.endsWith('.js')),
          [],
          'the page requested design-system JS',
        )
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('css-only-page: with scripts disabled, every CSS-only family still renders from the prebuilt stylesheet', async () => {
      const harness = await startServer()
      try {
        const context = await browser.newContext({ javaScriptEnabled: false })
        const page = await context.newPage()
        await page.goto(`${harness.origin}${MOUNT}css-only.html`)
        for (const root of CSS_ONLY_ROOTS) {
          assert.equal(await page.locator(root).first().isVisible(), true, `${root} is not visible without scripts`)
        }
        assert.ok(harness.requests.some(request => request.path === `${MOUNT}styles.css`), 'the stylesheet was not served')
        assert.deepEqual(
          harness.requests.filter(request => request.path.endsWith('.js')),
          [],
          'the page requested design-system JS',
        )
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('lifecycle-page: every controller survives 100 open-state cycles without a leaked listener, node, timer or positioning write, a duplicate event or a lost behavior', async () => {
      const harness = await startServer()
      try {
        const context = await browser.newContext()
        // The listener registry, installed before any page script (UI-073's support module).
        await installListeners(context)
        const page = await context.newPage()
        await page.goto(`${harness.origin}${MOUNT}lifecycle.html`)
        // Not waitForFunction: it injects Playwright's own page listeners, which the registry
        // would count. An evaluate-based wait adds none.
        await page.evaluate(() => new Promise(resolve => {
          const check = () => (window.lifecycleReady ? resolve() : setTimeout(check, 50))
          check()
        }))
        const noLeaks = { cycles: 100, listenerLeaks: 0, nodeLeaks: 0, positioningLeaks: 0, firstFailure: null }
        assert.deepEqual(await page.evaluate(() => window.lifecycleReport), {
          toggle: { nodesStable: true, changes: 1, pressed: 'true' },
          toggleGroup: { nodesStable: true, changes: 1, value: ['b'] },
          dropdownMenu: { nodesStable: true, changes: 1, value: 'b', openCycles: noLeaks },
          select: { nodesStable: true, changes: 1, value: 'GB', openCycles: noLeaks },
          tooltip: { nodesStable: true, opened: true, openedAfterDestroy: false, openCycles: noLeaks, pendingOpened: false },
          toast: {
            nodesStable: true,
            viewports: 0,
            shown: 1,
            afterDestroy: 0,
            openStates: { cycles: 100, nodeLeaks: 0, regionLeaks: 0, timerLeaks: 0 },
            afterWait: 0,
          },
          toolbar: { nodesStable: true, focusEvents: 1, active: 'tool-b' },
          dockedPanel: { nodesStable: true, requests: 1 },
          dialog: { nodesStable: true, opened: true, closed: true, openCycles: noLeaks },
          alertDialog: { nodesStable: true, opened: true, closed: true, openCycles: noLeaks },
          sheet: { nodesStable: true, opened: true, closed: true, openCycles: noLeaks },
        })
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('nested-overlays: a menu in a sheet, a select in a docked panel, a tooltip in a dialog and a dialog in a dialog close in order', async () => {
      const harness = await startServer()
      try {
        const context = await browser.newContext()
        const page = await context.newPage()
        await page.goto(`${harness.origin}${MOUNT}nested.html`)
        await page.waitForFunction(() => window.nestedReady === true, null, { timeout: 5000 })

        await page.click('#open-sheet')
        await page.click('#sheet-menu-trigger')
        await page.waitForSelector('#sheet-menu', { state: 'visible' })
        await page.keyboard.press('Escape')
        await page.waitForSelector('#sheet-menu', { state: 'hidden' })
        assert.equal(await page.locator('#sheet').isVisible(), true, 'Escape closed the sheet with the menu')
        await page.keyboard.press('Escape')
        await page.waitForSelector('#sheet', { state: 'hidden' })

        await page.click('#panel-select-trigger')
        await page.waitForSelector('#panel-select-popup', { state: 'visible' })
        await page.keyboard.press('Escape')
        await page.waitForSelector('#panel-select-popup', { state: 'hidden' })
        assert.deepEqual(await page.evaluate(() => window.panelCloseRequests ?? []), [], 'Escape in the select also requested a panel close')
        await page.keyboard.press('Escape')
        await page.waitForFunction(() => window.panelCloseRequests?.length === 1)

        await page.click('#open-tip-dialog')
        await page.hover('#dialog-tip-trigger')
        await page.waitForFunction(() => document.getElementById('dialog-tip').matches(':popover-open'))
        await page.keyboard.press('Escape')
        await page.waitForFunction(() => !document.getElementById('dialog-tip').matches(':popover-open'))
        assert.equal(await page.locator('#tip-dialog').isVisible(), true, 'Escape closed the dialog with the tooltip')
        await page.keyboard.press('Escape')
        await page.waitForSelector('#tip-dialog', { state: 'hidden' })

        await page.click('#open-outer')
        await page.click('#open-inner')
        await page.waitForSelector('#inner', { state: 'visible' })
        await page.keyboard.press('Escape')
        await page.waitForSelector('#inner', { state: 'hidden' })
        assert.equal(await page.locator('#outer').isVisible(), true, 'Escape closed both dialogs')
        await page.keyboard.press('Escape')
        await page.waitForSelector('#outer', { state: 'hidden' })
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    for (const entry of CONTROLLER_PAGES) {
      test(`controller-page ${entry.page}: the family initializes from a selective relative import and works`, async () => {
        const harness = await startServer()
        try {
          const context = await browser.newContext()
          const page = await context.newPage()
          const urls = requestedUrls(page)
          await page.goto(`${harness.origin}${MOUNT}${entry.page}`)
          await page.waitForFunction(ready => window[ready] === true, entry.ready, { timeout: 5000 })

          for (const url of urls) assert.ok(url.startsWith(harness.origin), `${url} left the local origin`)
          const modules = servedModules(harness)
          for (const path of modules) {
            assert.match(path, new RegExp(`^${MOUNT}(components/)?[^/]+/[^/]+\\.js$`), `${path} is not a native module`)
          }
          const families = moduleFamilies(modules)
          const expected = entry.families ?? [entry.family]
          for (const family of expected) assert.ok(families.includes(family), `the page did not import ${family}`)
          assert.deepEqual(
            families.filter(family => CONTROLLER_FAMILIES.has(family)).sort(),
            [...expected].sort(),
            'the page imported another controller family',
          )
          assert.ok(families.every(family => expected.includes(family) || SHARED_MODULES.has(family)), 'the page imported an unknown module')

          await entry.smoke(page)
          await context.close()
        } finally {
          await stopServer(harness)
        }
      })

      test(`no-js ${entry.page}: with scripts disabled, the family renders and degrades as documented`, async () => {
        const harness = await startServer()
        try {
          const context = await browser.newContext({ javaScriptEnabled: false })
          const page = await context.newPage()
          await page.goto(`${harness.origin}${MOUNT}${entry.page}`)
          assert.ok(harness.requests.some(request => request.path === `${MOUNT}styles.css`), 'the stylesheet was not served')
          assert.deepEqual(
            harness.requests.filter(request => request.path.endsWith('.js')),
            [],
            'the page requested design-system JS without scripts',
          )
          await entry.withoutScripts(page)
          await context.close()
        } finally {
          await stopServer(harness)
        }
      })
    }

    test('forced-colors-reflow: at 320x256 with forced colors, focus stays visible and no page overflows horizontally', async () => {
      const harness = await startServer()
      try {
        const context = await browser.newContext({ viewport: { width: 320, height: 256 } })
        const page = await context.newPage()
        await page.emulateMedia({ forcedColors: 'active' })
        for (const path of ['css-only.html', 'dropdown-menu.html', 'dialog.html', 'select.html']) {
          await page.goto(`${harness.origin}${MOUNT}${path}`)
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
          assert.ok(overflow <= 0, `${path} overflows horizontally by ${overflow}px at 320x256`)
        }

        // Keyboard focus keeps a visible indicator under forced colors.
        await page.goto(`${harness.origin}${MOUNT}dropdown-menu.html`)
        await page.waitForFunction(() => window.dropdownMenuReady === true)
        await page.keyboard.press('Tab')
        const focus = await page.evaluate(() => {
          const style = getComputedStyle(document.activeElement)
          return { id: document.activeElement.id, outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth }
        })
        assert.equal(focus.id, 'country-trigger')
        // The stylesheet's own ring, not the user agent's: forced colors may change its color, not
        // its style or width.
        assert.equal(focus.outlineStyle, 'solid', `${focus.id} shows no solid focus outline under forced colors`)
        assert.equal(focus.outlineWidth, '2px', `${focus.id} shows a ${focus.outlineWidth} focus outline under forced colors`)

        // The open popup under forced colors does not overflow either.
        await page.click('#country-trigger')
        await page.waitForSelector('#country-menu', { state: 'visible' })
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'the open menu overflows horizontally')
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('native-select-page: a plain-text select is the native tier, with native form, events and no controller', async () => {
      const harness = await startServer()
      try {
        const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
        const page = await context.newPage()
        const urls = requestedUrls(page)
        await page.goto(`${harness.origin}${MOUNT}select.html`)
        await page.waitForFunction(() => window.selectReady === true)

        // The keyboard reaches the select, and a selection in the element follows in value and label.
        await page.keyboard.press('Tab')
        assert.equal(await page.evaluate(() => document.activeElement.id), 'country', 'Tab did not reach the select')
        await page.selectOption('#country', 'GB')
        assert.equal(await page.locator('#country').inputValue(), 'GB')
        assert.equal(await page.evaluate(() => document.getElementById('country').selectedOptions[0].textContent), 'United Kingdom')
        assert.deepEqual(await page.evaluate(() => window.changes), ['GB'], 'the native change event did not report the value')

        // required blocks an empty value, the form submits the values, and reset restores them.
        await page.selectOption('#country', '')
        await page.click('button[type="submit"]')
        assert.equal(await page.evaluate(() => window.lastSubmission), undefined, 'a required select submitted empty')
        await page.selectOption('#country', 'FI')
        await page.click('button[type="submit"]')
        assert.deepEqual(await page.evaluate(() => window.lastSubmission), { country: 'FI', carrier: null }, 'the disabled select submitted a value')
        await page.click('button[type="reset"]')
        assert.equal(await page.locator('#country').inputValue(), 'SE', 'reset did not restore the initial value')

        // No custom Select controller module is requested or initialized.
        for (const url of urls) assert.ok(url.startsWith(harness.origin), `${url} left the local origin`)
        assert.deepEqual(harness.requests.filter(request => request.path.endsWith('.js')), [], 'the page requested design-system JS')
        assert.equal(await page.evaluate(() => window.selectHandle), undefined, 'a select controller was initialized')
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('native-select-page: with scripts disabled, the native selects render from the stylesheet alone', async () => {
      const harness = await startServer()
      try {
        const context = await browser.newContext({ javaScriptEnabled: false })
        const page = await context.newPage()
        await page.goto(`${harness.origin}${MOUNT}select.html`)
        assert.ok(harness.requests.some(request => request.path === `${MOUNT}styles.css`), 'the stylesheet was not served')
        assert.equal(await page.locator('#country').isVisible(), true, 'the native select did not render')
        assert.equal(await page.locator('#country option').count(), 4)
        await page.focus('#country')
        assert.equal(await page.evaluate(() => document.activeElement.id), 'country')
        await page.evaluate(() => document.getElementById('carrier').focus())
        assert.notEqual(await page.evaluate(() => document.activeElement.id), 'carrier', 'a disabled select took focus')
        assert.deepEqual(harness.requests.filter(request => request.path.endsWith('.js')), [], 'the page requested design-system JS without scripts')
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })
  })
}
