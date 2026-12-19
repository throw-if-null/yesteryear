// Feature: the native Toast manager. Boundary: createToastManager and YesteryearError from dist/,
// the toast markup they create and dist/styles.css, loaded into a page of a real browser as a
// consumer loads them, and driven with trusted pointer and focus input through Playwright. Run
// `npm run build` first; the browsers are Playwright's (`npx playwright install chromium`).
//
// The criteria that emulated input asserts run as the play functions of Toast.stories.ts:
// shows-window, text-only, normal-announced-politely, error-announced, error-persists, limit and
// two-managers. The timers' pause on hover and on focus needs trusted pointer and focus input,
// which Testing Library's emulated events are not (the dialog.test.mjs precedent), so this file
// asserts the timers, the close semantics, the errors, the duplicate creation, the cleanup, the
// exit transition and the announcement regions.
//
// The tests run in Chromium. UI_ENGINES=chromium,firefox,webkit runs them in each listed engine,
// as CI does.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import * as playwright from 'playwright'
import { installListeners, listenerSnapshot } from '../listeners.test-support.mjs'

const DIST = fileURLToPath(new URL('../../dist/', import.meta.url))
assert.ok(existsSync(join(DIST, 'index.js')), 'dist/index.js is missing: run `npm run build` first')

const ORIGIN = 'http://ui.test'
const ENGINES = (process.env.UI_ENGINES ?? 'chromium').split(',').map(name => name.trim())

const pageHtml = (body, { duration } = {}) => `<!doctype html>
<html lang="en" data-palette="teal" data-mode="light"${duration ? ` style="--y2-duration: ${duration}"` : ''}>
<head>
  <meta charset="utf-8">
  <title>Toast</title>
  <link rel="stylesheet" href="/styles.css">
</head>
<body style="margin: 0">${body}</body>
</html>`

// Serves `body` at the origin's root and the build output beside it.
async function openPage(browser, body, { duration } = {}) {
  const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
  await context.route(`${ORIGIN}/**`, route => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: pageHtml(body, { duration }) })
    const file = join(DIST, pathname)
    return existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 })
  })
  await installListeners(context)
  const page = await context.newPage()
  await page.goto(`${ORIGIN}/`)
  await page.evaluate(() => document.fonts.ready)
  return page
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

// Creates a manager in the page under `name`. A `viewport` option is a selector of the caller's
// element; without one the manager creates its viewport. Returns the raised error, as plain data.
const createManager = (page, name, options = {}) => page.evaluate(async ([name, options]) => {
  const { createToastManager, YesteryearError } = await import('/index.js')
  window.managers ??= {}
  const { viewport: viewportSelector, ...rest } = options
  const viewport = viewportSelector === undefined ? undefined : document.querySelector(viewportSelector)
  try {
    window.managers[name] = createToastManager({ ...rest, viewport })
    return null
  } catch (error) {
    return { isYesteryearError: error instanceof YesteryearError, name: error.name, category: error.category, code: error.code, message: error.message }
  }
}, [name, options])

// Shows a toast and keeps its handle as window.toastRefs[name/id]. Returns { id } or { error }.
const add = (page, name, options) => page.evaluate(async ([name, options]) => {
  const { YesteryearError } = await import('/index.js')
  try {
    const ref = window.managers[name].add(options)
    window.toastRefs ??= {}
    window.toastRefs[`${name}/${ref.id}`] = ref
    return { id: ref.id }
  } catch (error) {
    return { error: { isYesteryearError: error instanceof YesteryearError, category: error.category, code: error.code, message: error.message } }
  }
}, [name, options])

const closeRef = (page, name, id) => page.evaluate(([name, id]) => {
  try {
    window.toastRefs[`${name}/${id}`].close()
    return null
  } catch (error) {
    return { category: error.category, code: error.code, message: error.message }
  }
}, [name, id])

const destroy = (page, name) => page.evaluate(name => {
  try {
    window.managers[name].destroy()
    return null
  } catch (error) {
    return { category: error.category, code: error.code, message: error.message }
  }
}, name)

const count = (page, selector) => page.evaluate(selector => document.querySelectorAll(selector).length, selector)
const toastCount = page => count(page, '.y2-toast')
const html = page => page.evaluate(() => document.documentElement.outerHTML)

// The computed value of `property` for `token`, read from a probe element in the page's theme.
const tokenColor = (page, token) => page.evaluate(token => {
  const probe = document.createElement('span')
  probe.style.backgroundColor = `var(${token})`
  document.body.append(probe)
  const value = getComputedStyle(probe).backgroundColor
  probe.remove()
  return value
}, token)

// The event types of the listeners on each target, read through the Chrome DevTools Protocol.
// Chromium only; elsewhere null.
const listeners = (page, expressions) => listenerSnapshot(page, expressions)

// Waits until `check` holds, up to `timeout`, and returns whether it held.
async function eventually(page, check, timeout = 2000) {
  await page.waitForFunction(check, null, { timeout }).catch(() => {})
  return page.evaluate(check)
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

    test('times-out: a toast closes after its timeout', async () => {
      const page = await openPage(browser)
      assert.equal(await createManager(page, 'm', { timeout: 300 }), null)
      assert.equal((await add(page, 'm', { title: 'Item saved', description: 'The item is now a top pick.' })).id, 1)
      assert.equal(await toastCount(page), 1)
      await sleep(700)
      assert.equal(await toastCount(page), 0, 'the toast stayed after its timeout and exit transition')
      await page.context().close()
    })

    test('times-out: the timer pauses while the toast is hovered', async () => {
      const page = await openPage(browser)
      assert.equal(await createManager(page, 'm', { timeout: 400 }), null)
      await add(page, 'm', { title: 'Item saved' })
      const rect = await page.evaluate(() => document.querySelector('.y2-toast').getBoundingClientRect().toJSON())
      // Trusted pointer input: the pointer enters the toast, whose timer pauses.
      await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2)
      await sleep(600)
      assert.equal(await toastCount(page), 1, 'the toast closed while the pointer hovered it')
      await page.mouse.move(400, 300)
      assert.equal(await eventually(page, () => document.querySelectorAll('.y2-toast').length === 0), true, 'the toast stayed after the pointer left')
      await page.context().close()
    })

    test('times-out: the timer pauses while the toast holds focus', async () => {
      const page = await openPage(browser)
      assert.equal(await createManager(page, 'm', { timeout: 400 }), null)
      await add(page, 'm', { title: 'Item saved' })
      await page.evaluate(() => document.querySelector('.y2-toast button[aria-label="Close"]').focus())
      await sleep(600)
      assert.equal(await toastCount(page), 1, 'the toast closed while it held focus')
      await page.evaluate(() => document.querySelector('.y2-toast button[aria-label="Close"]').blur())
      assert.equal(await eventually(page, () => document.querySelectorAll('.y2-toast').length === 0), true, 'the toast stayed after the focus left')
      await page.context().close()
    })

    test('close: a ref closes its toast once, and close raises for an id no live toast has', async () => {
      const page = await openPage(browser)
      assert.equal(await createManager(page, 'm'), null)
      const { id } = await add(page, 'm', { title: 'Item saved', timeout: 0 })

      assert.equal(await closeRef(page, 'm', id), null)
      assert.equal(await eventually(page, () => document.querySelectorAll('.y2-toast').length === 0), true, 'the toast stayed after its ref closed it')
      assert.equal(await closeRef(page, 'm', id), null, 'closing an already closed toast raised')

      const error = await page.evaluate(async id => {
        const { YesteryearError } = await import('/index.js')
        try {
          window.managers.m.close(id)
          return null
        } catch (caught) {
          return { isYesteryearError: caught instanceof YesteryearError, category: caught.category, code: caught.code, message: caught.message }
        }
      }, id)
      assert.deepEqual({ ...error, message: undefined }, { isYesteryearError: true, category: 'invalid-argument', code: 'toast/unknown-id', message: undefined })
      assert.ok(error.message.length > 0)
      await page.context().close()
    })

    test('limit: the fourth of four toasts waits hidden until one closes', async () => {
      const page = await openPage(browser)
      assert.equal(await createManager(page, 'm'), null)
      for (const title of ['One', 'Two', 'Three', 'Four']) {
        await add(page, 'm', { title, timeout: 0 })
      }
      assert.equal(await count(page, '.y2-toast'), 4)
      assert.equal(await count(page, '.y2-toast:not([hidden])'), 3, 'the limit showed fewer than three toasts')
      assert.equal(await count(page, '.y2-toast[hidden]'), 1)
      assert.equal(await page.evaluate(() => document.querySelector('.y2-toast[hidden] .y2-chrome-title').textContent), 'One', 'a toast other than the oldest waited')
      assert.equal(await page.evaluate(() => document.querySelector('.y2-toast .y2-chrome-title').textContent), 'Four', 'the newest toast did not show')

      // The Close button of the newest toast dismisses it, and the held toast appears.
      await page.locator('.y2-toast:not([hidden])').first().getByRole('button', { name: 'Close' }).click()
      assert.equal(await eventually(page, () => {
        const toasts = [...document.querySelectorAll('.y2-toast')]
        return toasts.length > 0 && toasts.every(toast => !toast.hidden) &&
          toasts.some(toast => toast.querySelector('.y2-chrome-title').textContent === 'One')
      }), true, 'the held toast did not appear when one closed')
      await page.context().close()
    })

    test('zero-limit-held: a toast held at limit zero stays live and hidden, and its timeout never starts', async () => {
      const page = await openPage(browser)
      assert.equal(await createManager(page, 'm', { limit: 0, timeout: 300 }), null)
      const { id } = await add(page, 'm', { title: 'Item saved' })
      assert.deepEqual(await page.evaluate(() => {
        const toast = document.querySelector('.y2-toast')
        return { hidden: toast?.hidden, title: toast.querySelector('.y2-chrome-title').textContent }
      }), { hidden: true, title: 'Item saved' })

      // The nominal timeout elapses: the toast was never shown, so its timer never started.
      await sleep(700)
      assert.equal(await count(page, '.y2-toast'), 1, 'the held toast left the viewport when its timeout elapsed')
      assert.equal(await count(page, '.y2-toast[hidden]'), 1, 'the held toast was shown')

      // It is still live: its reference closes it.
      assert.equal(await closeRef(page, 'm', id), null)
      assert.equal(await count(page, '.y2-toast'), 0)
      await page.context().close()
    })

    test('zero-limit-explicit-close: a held toast closes exactly once and starts no other toast\'s timer', async () => {
      const page = await openPage(browser)
      assert.equal(await createManager(page, 'm', { limit: 0, timeout: 300 }), null)
      const first = await add(page, 'm', { title: 'First' })
      const second = await add(page, 'm', { title: 'Second' })
      assert.equal(await count(page, '.y2-toast[hidden]'), 2)

      // The first closes through its returned reference, exactly once.
      assert.equal(await closeRef(page, 'm', first.id), null)
      assert.equal(await closeRef(page, 'm', first.id), null, 'closing the first toast a second time raised')
      assert.equal(await count(page, '.y2-toast'), 1)

      // Closing a held toast frees no slot: the second stays held, and its timer never starts.
      await sleep(700)
      assert.equal(await count(page, '.y2-toast[hidden]'), 1, 'the second held toast left the viewport or was shown')

      // The manager's close closes it exactly once; a second call raises for the unknown id.
      const closed = await page.evaluate(async id => {
        try {
          window.managers.m.close(id)
          return null
        } catch (error) {
          return error.code
        }
      }, second.id)
      assert.equal(closed, null)
      assert.equal(await count(page, '.y2-toast'), 0)
      const unknown = await page.evaluate(async id => {
        try {
          window.managers.m.close(id)
          return null
        } catch (error) {
          return error.code
        }
      }, second.id)
      assert.equal(unknown, 'toast/unknown-id')
      await page.context().close()
    })

    test('zero-limit-destroy: destroy() removes every held node, and no later timeout mutates the manager', async () => {
      // A caller's viewport: the manager does not remove it, so a held node it failed to remove
      // stays observable.
      const page = await openPage(browser, '<div class="y2-toast-viewport" id="own" role="region" aria-label="Notifications" tabindex="0"></div>')
      const pageErrors = []
      page.on('pageerror', error => pageErrors.push(error.message))
      assert.equal(await createManager(page, 'm', { viewport: '#own', limit: 0, timeout: 300 }), null)
      await add(page, 'm', { title: 'First' })
      await add(page, 'm', { title: 'Second' })
      assert.equal(await count(page, '#own .y2-toast[hidden]'), 2)

      assert.equal(await destroy(page, 'm'), null)
      assert.equal(await count(page, '#own .y2-toast'), 0, "destroy() left a held toast in the caller's viewport")
      await sleep(700)
      assert.equal(await count(page, '#own .y2-toast'), 0, 'a timeout mutated the manager after destroy()')
      assert.deepEqual(pageErrors, [])
      await page.context().close()
    })

    test('held-starts-when-shown: a released toast runs its full timeout from the moment it is shown', async () => {
      const page = await openPage(browser)
      assert.equal(await createManager(page, 'm', { limit: 1, timeout: 800 }), null)
      await add(page, 'm', { title: 'First' })
      await sleep(150)
      // The second toast holds the first hidden; it stays until Close, so the release time is the
      // test's own.
      const second = await add(page, 'm', { title: 'Second', timeout: 0 })
      assert.equal(await count(page, '.y2-toast[hidden]'), 1)
      assert.equal(await page.evaluate(() => document.querySelector('.y2-toast[hidden] .y2-chrome-title').textContent), 'First')

      await sleep(400)
      assert.equal(await closeRef(page, 'm', second.id), null)
      // The first is shown again and its full 800 ms start here. Had its timer started at creation,
      // it would already be closing itself, hidden behind its exit transition.
      await sleep(350)
      assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.y2-toast')].map(toast => ({
        hidden: toast.hidden,
        title: toast.querySelector('.y2-chrome-title').textContent,
      }))), [{ hidden: false, title: 'First' }], 'the released toast was not shown, or closed as if timed from creation')
      assert.equal(await eventually(page, () => document.querySelectorAll('.y2-toast').length === 0, 2500), true, 'the released toast kept running past its full timeout')
      await page.context().close()
    })

    test('limit-boundaries: limit zero and limit one hold, show and time toasts per the documented rules', async () => {
      for (const limit of [0, 1]) {
        const page = await openPage(browser)
        assert.equal(await createManager(page, 'm', { limit, timeout: 750 }), null)
        for (const title of ['One', 'Two', 'Three']) await add(page, 'm', { title })
        // The shown set is the newest `limit` toasts; the rest wait hidden, oldest first.
        assert.equal(await count(page, '.y2-toast:not([hidden])'), limit, `limit ${limit} showed the wrong count`)
        assert.equal(await count(page, '.y2-toast[hidden]'), 3 - limit, `limit ${limit} held the wrong count`)
        if (limit === 1) {
          assert.equal(await page.evaluate(() => document.querySelector('.y2-toast:not([hidden]) .y2-chrome-title').textContent), 'Three')

          // The shown toast's timeout releases the held toasts one at a time, oldest first.
          assert.equal(await eventually(page, () => {
            const shown = document.querySelector('.y2-toast:not([hidden])')
            return document.querySelectorAll('.y2-toast').length === 2 &&
              shown?.querySelector('.y2-chrome-title').textContent === 'One'
          }, 4000), true, `limit ${limit} did not release the oldest held toast`)
          assert.equal(await eventually(page, () => {
            const shown = document.querySelector('.y2-toast:not([hidden])')
            return document.querySelectorAll('.y2-toast').length === 1 &&
              shown?.querySelector('.y2-chrome-title').textContent === 'Two'
          }, 4000), true, `limit ${limit} did not release the next held toast`)
          assert.equal(await eventually(page, () => document.querySelectorAll('.y2-toast').length === 0, 4000), true, `limit ${limit} did not drain the queue`)
        } else {
          // At limit zero every toast is held, so nothing closes by itself.
          await sleep(1000)
          assert.equal(await count(page, '.y2-toast[hidden]'), 3, 'limit 0 let a held toast close by itself')
        }
        await page.context().close()
      }
    })

    test('two-managers: two managers with different configuration keep their own viewports and toasts [LIB-13]', async () => {
      const page = await openPage(browser, '<div class="y2-toast-viewport" id="own" role="region" aria-label="Notifications" tabindex="0"></div>')
      assert.equal(await createManager(page, 'first'), null)
      assert.equal(await createManager(page, 'second', { viewport: '#own', limit: 2, timeout: 0 }), null)

      await add(page, 'first', { title: 'First A', timeout: 0 })
      await add(page, 'first', { title: 'First B', timeout: 0 })
      for (const title of ['One', 'Two', 'Three']) {
        await add(page, 'second', { title })
      }

      const viewports = await page.evaluate(() => ({
        created: window.managers.first.viewport.outerHTML,
        own: document.getElementById('own').textContent,
      }))
      assert.match(viewports.created, /y2-toast-viewport/)
      assert.match(viewports.created, /First A/)
      assert.match(viewports.created, /First B/)
      assert.doesNotMatch(viewports.created, /One/)
      assert.match(viewports.own, /Three/)
      assert.doesNotMatch(viewports.own, /First/)

      // The second manager's own limit holds its third toast; the first manager's limit does not.
      assert.equal(await page.evaluate(() => document.getElementById('own').querySelectorAll('.y2-toast:not([hidden])').length), 2)
      assert.equal(await page.evaluate(() => window.managers.first.viewport.querySelectorAll('.y2-toast[hidden]').length), 0)

      // The created viewport is a named region reachable with Tab (D-05).
      assert.deepEqual(await page.evaluate(() => {
        const viewport = window.managers.first.viewport
        return [viewport.getAttribute('role'), viewport.getAttribute('aria-label'), viewport.getAttribute('tabindex')]
      }), ['region', 'Notifications', '0'])
      assert.equal(await count(page, '.y2-toast-viewport'), 2, 'the managers shared a viewport')
      await page.context().close()
    })

    test('duplicate: a second createToastManager on one viewport raises invalid-state, and the first keeps control', async () => {
      const page = await openPage(browser, '<div class="y2-toast-viewport" id="own" role="region" aria-label="Notifications" tabindex="0"></div>')
      assert.equal(await createManager(page, 'm', { viewport: '#own' }), null)
      const before = await html(page)

      const error = await createManager(page, 'second', { viewport: '#own' })
      assert.deepEqual(
        { ...error, message: undefined },
        { isYesteryearError: true, name: 'YesteryearError', category: 'invalid-state', code: 'toast/already-enhanced', message: undefined },
      )
      assert.ok(error.message.length > 0)
      assert.equal(await html(page), before, 'the failed creation changed the DOM')

      assert.equal((await add(page, 'm', { title: 'Item saved', timeout: 0 })).id, 1)
      assert.equal(await count(page, '#own .y2-toast'), 1, 'the first manager lost control')
      await page.context().close()
    })

    test('invalid-arguments: wrong options raise a YesteryearError and change nothing', async () => {
      const page = await openPage(browser)
      const before = await html(page)
      const createErrors = await page.evaluate(async () => {
        const { createToastManager, YesteryearError } = await import('/index.js')
        const cases = [
          [null, 'invalid-argument', 'toast/invalid-option'],
          ['yes', 'invalid-argument', 'toast/invalid-option'],
          [{ limit: -1 }, 'invalid-argument', 'toast/invalid-option'],
          [{ limit: 1.5 }, 'invalid-argument', 'toast/invalid-option'],
          [{ timeout: -1 }, 'invalid-argument', 'toast/invalid-option'],
          [{ timeout: Number.POSITIVE_INFINITY }, 'invalid-argument', 'toast/invalid-option'],
          [{ viewport: document }, 'invalid-markup', 'toast/not-an-element'],
          [{ viewport: document.createTextNode('x') }, 'invalid-markup', 'toast/not-an-element'],
        ]
        return cases.map(([options, category, code]) => {
          try {
            createToastManager(options)
            return null
          } catch (error) {
            return { isYesteryearError: error instanceof YesteryearError, category: error.category, code: error.code, message: error.message }
          }
        })
      })
      for (const [index, error] of createErrors.entries()) {
        assert.deepEqual({ ...error, message: undefined }, {
          isYesteryearError: true,
          category: ['invalid-argument', 'invalid-markup'][index > 5 ? 1 : 0],
          code: index > 5 ? 'toast/not-an-element' : 'toast/invalid-option',
          message: undefined,
        }, `case ${index}`)
        assert.ok(error.message.length > 0)
      }
      assert.equal(await html(page), before, 'a failed createToastManager changed the DOM')

      assert.equal(await createManager(page, 'm'), null)
      const afterCreate = await html(page)
      const addErrors = await page.evaluate(async () => {
        const { YesteryearError } = await import('/index.js')
        const cases = [
          [{}, 'add needs a string title.'],
          [{ title: 42 }, 'add needs a string title.'],
          [{ title: 'Item saved', description: 7 }, 'The description of add must be a string.'],
          [{ title: 'Item saved', type: 'warning' }, 'The type of add must be "error".'],
          [{ title: 'Item saved', priority: 'urgent' }, 'The priority of add must be "high".'],
          [{ title: 'Item saved', timeout: 'soon' }, 'The timeout of add must be a non-negative number of milliseconds.'],
          [{ title: 'Item saved', timeout: -1 }, 'The timeout of add must be a non-negative number of milliseconds.'],
        ]
        return cases.map(([options]) => {
          try {
            window.managers.m.add(options)
            return null
          } catch (error) {
            return { isYesteryearError: error instanceof YesteryearError, category: error.category, code: error.code, message: error.message }
          }
        })
      })
      for (const [index, error] of addErrors.entries()) {
        assert.deepEqual({ ...error, message: undefined }, {
          isYesteryearError: true,
          category: 'invalid-argument',
          code: 'toast/invalid-toast',
          message: undefined,
        }, `case ${index}`)
        assert.ok(error.message.length > 0)
      }
      assert.equal(await toastCount(page), 0, 'a failed add created a toast')
      assert.equal(await html(page), afterCreate, 'a failed add changed the DOM')
      await page.context().close()
    })

    test('destroy-cleans: destroy() removes the viewport it created, stops its timers, and re-creation works', async () => {
      const page = await openPage(browser)
      await page.evaluate(() => {
        // The timers the manager sets and clears, recorded from before its first toast.
        window.timeouts = []
        window.cleared = []
        const setTimeout0 = window.setTimeout
        const clearTimeout0 = window.clearTimeout
        window.setTimeout = (fn, ms, ...rest) => {
          const id = setTimeout0(fn, ms, ...rest)
          window.timeouts.push(id)
          return id
        }
        window.clearTimeout = id => {
          window.cleared.push(id)
          return clearTimeout0(id)
        }
      })
      const pageErrors = []
      page.on('pageerror', error => pageErrors.push(error.message))

      assert.equal(await createManager(page, 'made', { timeout: 10000 }), null)
      await page.evaluate(() => { window.vp = window.managers.made.viewport })
      const marker = await page.evaluate(() => window.timeouts.length)
      await add(page, 'made', { title: 'Item saved' })
      const ids = await page.evaluate(marker => window.timeouts.slice(marker), marker)
      assert.ok(ids.length > 0, 'the toast set no timer')

      assert.equal(await destroy(page, 'made'), null)
      assert.equal(await page.evaluate(ids => ids.every(id => window.cleared.includes(id)), ids), true, 'destroy() left a timer running')
      assert.equal(await toastCount(page), 0, 'destroy() left a toast')
      assert.equal(await count(page, '.y2-toast-viewport'), 0, 'destroy() left the created viewport')
      assert.equal(await page.evaluate(() => Object.getOwnPropertySymbols(window.vp).length), 0, 'destroy() left the mark')
      await sleep(300)
      assert.deepEqual(pageErrors, [], 'a timer ran after destroy()')

      assert.equal(await destroy(page, 'made'), null, 'a second destroy() raised')
      const destroyed = await page.evaluate(async () => {
        const { YesteryearError } = await import('/index.js')
        const results = []
        for (const run of [
          () => window.managers.made.add({ title: 'Late' }),
          () => window.managers.made.close(1),
          () => window.managers.made.viewport,
        ]) {
          try {
            run()
            results.push(null)
          } catch (error) {
            results.push({ isYesteryearError: error instanceof YesteryearError, category: error.category, code: error.code, message: error.message })
          }
        }
        return results
      })
      for (const [index, error] of destroyed.entries()) {
        assert.deepEqual({ ...error, message: undefined }, {
          isYesteryearError: true,
          category: 'invalid-state',
          code: 'toast/destroyed',
          message: undefined,
        }, `case ${index}`)
      }

      assert.equal(await createManager(page, 'again', { timeout: 0 }), null)
      assert.equal((await add(page, 'again', { title: 'Item saved' })).id, 1, 're-creation did not show a toast')
      assert.equal(await toastCount(page), 1)
      await page.context().close()
    })

    test('destroy-cleans: a manager on a caller\'s viewport empties it and leaves it as it was', async () => {
      const page = await openPage(browser, '<div class="y2-toast-viewport" id="own" role="region" aria-label="Notifications" tabindex="0"></div>')
      assert.equal(await createManager(page, 'm', { viewport: '#own', timeout: 10000 }), null)
      await add(page, 'm', { title: 'Item saved' })
      assert.equal(await count(page, '#own .y2-toast'), 1)

      assert.equal(await destroy(page, 'm'), null)
      const own = await page.evaluate(() => {
        const viewport = document.getElementById('own')
        return {
          connected: viewport.isConnected,
          children: viewport.childElementCount,
          attributes: [...viewport.attributes].map(({ name, value }) => [name, value]),
          symbols: Object.getOwnPropertySymbols(viewport).length,
        }
      })
      assert.equal(own.connected, true, 'destroy() removed the caller\'s viewport')
      assert.equal(own.children, 0, 'destroy() left a toast in the caller\'s viewport')
      assert.deepEqual(own.attributes, [['class', 'y2-toast-viewport'], ['id', 'own'], ['role', 'region'], ['aria-label', 'Notifications'], ['tabindex', '0']])
      assert.equal(own.symbols, 0, 'destroy() left the mark')

      assert.equal(await createManager(page, 'again', { viewport: '#own', timeout: 0 }), null)
      assert.equal((await add(page, 'again', { title: 'Item saved' })).id, 1, 'the viewport could not be used again')
      await page.context().close()
    })

    test('exit: a closing toast fades out while hidden, then its node is removed', async () => {
      const page = await openPage(browser, '', { duration: '2s' })
      assert.equal(await createManager(page, 'm', { timeout: 0 }), null)
      await add(page, 'm', { title: 'Item saved' })
      await page.locator('.y2-toast').getByRole('button', { name: 'Close' }).click()
      // Chrome and WebKit keep the toast rendered while `display` transitions to none with
      // `allow-discrete`, so it is still there mid-fade; Firefox closes it without a fade (D-05),
      // and the manager has removed its node at once.
      if (engine !== 'firefox') {
        await sleep(250)
        const during = await page.evaluate(() => {
          const toast = document.querySelector('.y2-toast')
          const style = getComputedStyle(toast)
          return { hidden: toast.hidden, display: style.display, opacity: Number(style.opacity) }
        })
        assert.equal(during.hidden, true, 'the closing toast did not get hidden')
        assert.equal(during.display, 'block', 'the closing toast left the layout at once')
        assert.ok(during.opacity > 0 && during.opacity < 1, `the closing toast did not fade out (opacity ${during.opacity})`)
      }
      assert.equal(await eventually(page, () => document.querySelectorAll('.y2-toast').length === 0, 7000), true, 'the closing toast stayed in the DOM')
      await page.context().close()
    })

    test('error-announced: a high-priority toast is announced through the assertive alert region', async () => {
      const page = await openPage(browser)
      assert.equal(await createManager(page, 'm'), null)
      await add(page, 'm', {
        title: 'Could not save the item',
        description: 'TypeError: Failed to fetch',
        type: 'error',
        priority: 'high',
        timeout: 0,
      })
      const alert = page.getByRole('alert')
      assert.equal(await alert.count(), 1)
      assert.equal(await alert.getAttribute('aria-live'), 'assertive')
      assert.deepEqual(
        await alert.evaluate(region => [...region.children].map(node => node.textContent)),
        ['Could not save the item', 'TypeError: Failed to fetch'],
      )
      await page.context().close()
    })

    test('normal-announced-politely: a normal toast is announced through the polite status region', async () => {
      const page = await openPage(browser)
      assert.equal(await createManager(page, 'm'), null)
      await add(page, 'm', { title: 'Item saved', description: 'The item is now a top pick.', timeout: 0 })
      const status = page.getByRole('status')
      assert.equal(await status.count(), 1)
      assert.equal(await status.getAttribute('aria-live'), 'polite')
      assert.deepEqual(
        await status.evaluate(region => [...region.children].map(node => node.textContent)),
        ['Item saved', 'The item is now a top pick.'],
      )
      // The revision of the legacy criterion: a toast has no dialog role (D-05); the status region
      // announces it.
      assert.equal(await page.getByRole('dialog').count(), 0)
      await page.context().close()
    })

    test('announced-once: the regions hold the newest message and never an older one', async () => {
      const page = await openPage(browser)
      assert.equal(await createManager(page, 'm'), null)
      await add(page, 'm', { title: 'First', description: 'one', timeout: 0 })
      await add(page, 'm', { title: 'Second', timeout: 0 })
      await add(page, 'm', { title: 'Third', description: 'three', timeout: 0 })
      // The stable region persists and its content is replaced, so the DOM holds the newest
      // message only. That a screen reader announces it exactly once is the maintainer's manual
      // check (D-02, D-22).
      const status = page.getByRole('status')
      assert.deepEqual(await status.evaluate(region => [...region.children].map(node => node.textContent)), ['Third', 'three'])
      assert.doesNotMatch(await status.textContent(), /First|Second/)

      await add(page, 'm', { title: 'Boom one', description: 'b1', priority: 'high', timeout: 0 })
      await add(page, 'm', { title: 'Boom two', priority: 'high', timeout: 0 })
      const alert = page.getByRole('alert')
      assert.deepEqual(await alert.evaluate(region => [...region.children].map(node => node.textContent)), ['Boom two'])
      assert.doesNotMatch(await alert.textContent(), /Boom one/)

      // The announcement text is written with textContent, never as markup.
      await add(page, 'm', { title: 'Plain <b>again</b>', timeout: 0 })
      assert.deepEqual(await status.evaluate(region => [...region.children].map(node => node.textContent)), ['Plain <b>again</b>'])
      assert.equal(await status.locator('b').count(), 0)
      await page.context().close()
    })

    test('focus-not-stolen: adding a toast does not move focus, and the viewport is reachable with Tab', async () => {
      const page = await openPage(browser, '<button id="before" type="button">Before</button>')
      assert.equal(await createManager(page, 'm'), null)
      await page.evaluate(() => document.getElementById('before').focus())
      await add(page, 'm', { title: 'Item saved', timeout: 0 })
      await add(page, 'm', { title: 'Could not save the item', priority: 'high', timeout: 0 })
      assert.equal(await page.evaluate(() => document.activeElement?.id ?? ''), 'before', 'a toast moved focus')

      // The viewport is a named region reachable with Tab (D-05).
      await page.keyboard.press('Tab')
      assert.deepEqual(
        await page.evaluate(() => {
          const active = document.activeElement
          return { class: active.className, role: active.getAttribute('role'), label: active.getAttribute('aria-label') }
        }),
        { class: 'y2-toast-viewport', role: 'region', label: 'Notifications' },
      )
      await page.context().close()
    })

    test('import: importing the entry creates no viewport, adds no listener and raises nothing', async () => {
      const page = await openPage(browser)
      const initial = await html(page)
      const initialListeners = await listeners(page, ['window', 'document'])
      const pageErrors = []
      page.on('pageerror', error => pageErrors.push(error.message))
      await page.evaluate(() => import('/index.js').then(() => undefined))
      assert.equal(await html(page), initial, 'importing the entry created a viewport')
      assert.deepEqual(await listeners(page, ['window', 'document']), initialListeners)
      assert.deepEqual(pageErrors, [])
      await page.context().close()
    })
  })
}
