// Feature: the native Dialog. Boundary: the dialog markup, dist/styles.css and createDialog from
// dist/, loaded into a page of a real browser as a consumer loads them, and driven with
// trusted keyboard and pointer input through Playwright. Run `npm run build` first; the browsers are
// Playwright's (`npx playwright install chromium`).
//
// The story play functions in Dialog.stories.ts emulate input with Testing Library, which the
// browser does not treat as user input: an emulated Escape closes no dialog, an emulated wheel
// scrolls nothing, and an emulated click reaches an element that the modal dialog makes inert. The
// criteria that need trusted input, the controller's lifecycle, and the behavior that depends on
// the engine are tested here.
//
// The tests run in Chromium. UI_ENGINES=chromium,firefox,webkit runs them in each listed engine, as CI
// does.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import * as playwright from 'playwright'
import { installListeners, listenerSnapshot } from '../listeners.test-support.mjs'

const DIST = fileURLToPath(new URL('../../dist/', import.meta.url))
assert.ok(existsSync(join(DIST, 'index.js')), 'dist/index.js is missing: run `npm run build` first')

const ORIGIN = 'http://ui.test'
const ENGINES = (process.env.UI_ENGINES ?? 'chromium').split(',').map(name => name.trim())

const closeButton = `
  <button class="y2-button y2-dialog-close" data-y2-variant="ghost" data-y2-size="icon-sm" aria-label="Close">
    <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="square">
      <path d="M4 4l8 8M12 4l-8 8"></path>
    </svg>
  </button>`

// The markup of the Dialog stories. `autofocus` goes on the Enter button.
const loginDialog = (id, { autofocus = false } = {}) => `
  <button type="button" class="y2-button" data-y2-variant="primary" commandfor="${id}" command="show-modal">Open ${id}</button>
  <dialog class="y2-chrome y2-dialog" id="${id}" aria-labelledby="${id}-title" aria-describedby="${id}-description">
    <div class="y2-chrome-titlebar y2-dialog-header">
      <h2 class="y2-chrome-title" id="${id}-title">Login</h2>
    </div>
    <p class="y2-dialog-description" id="${id}-description">Enter your name to continue.</p>
    <input class="y2-input" id="${id}-name" aria-label="Name" placeholder="id_name">
    <form method="dialog">
      <div class="y2-dialog-footer">
        <button class="y2-button">Cancel</button>
        <button type="button" class="y2-button" data-y2-variant="primary" id="${id}-enter"${autofocus ? ' autofocus' : ''}>Enter</button>
      </div>
      ${closeButton}
    </form>
  </dialog>`

// A dialog whose button opens the login dialog, which is nested in it.
const settingsDialog = `
  <button type="button" class="y2-button" commandfor="settings" command="show-modal">Open settings</button>
  <dialog class="y2-chrome y2-dialog" id="settings" aria-labelledby="settings-title">
    <div class="y2-chrome-titlebar y2-dialog-header">
      <h2 class="y2-chrome-title" id="settings-title">Settings</h2>
    </div>
    ${loginDialog('login')}
    <form method="dialog">${closeButton}</form>
  </dialog>`

const outsideButton = '<button type="button" class="y2-button" id="outside">Outside</button>'
const tallContent = '<div style="height: 3000px"></div>'

// Playwright's browsers support invoker commands, so a trigger would open its dialog without the
// controller. Unless `invokerCommands` is set, the page cancels the `command` event, which leaves
// only the controller to open the dialog, as in the browsers at the support floor (Chrome 130,
// Firefox 132, Safari 18.2), which have no invoker commands.
const pageHtml = (body, { invokerCommands, duration }) => `<!doctype html>
<html lang="en" data-palette="teal" data-mode="light"${duration ? ` style="--y2-duration: ${duration}"` : ''}>
<head>
  <meta charset="utf-8">
  <title>Dialog</title>
  <link rel="stylesheet" href="/styles.css">
  <script>
    ${invokerCommands ? '' : "document.addEventListener('command', event => event.preventDefault(), { capture: true })"}
    window.outsideClicks = 0
    window.closeEvents = 0
    document.addEventListener('close', () => window.closeEvents++, { capture: true })
    window.cancelEvents = 0
    document.addEventListener('cancel', () => window.cancelEvents++, { capture: true })
    document.addEventListener('DOMContentLoaded', () => {
      document.getElementById('outside')?.addEventListener('click', () => window.outsideClicks++)
    })
  </script>
</head>
<body style="margin: 0">${body}</body>
</html>`

// Serves `body` at the origin's root and the build output beside it.
async function openPage(browser, body, { invokerCommands = false, duration } = {}) {
  const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
  await context.route(`${ORIGIN}/**`, route => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: pageHtml(body, { invokerCommands, duration }) })
    const file = join(DIST, pathname)
    return existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 })
  })
  await installListeners(context)
  const page = await context.newPage()
  await page.goto(`${ORIGIN}/`)
  await page.evaluate(() => document.fonts.ready)
  return page
}

// Creates a controller in the page and keeps its handle as window.handles[id]. Returns the YesteryearError
// it raises, as plain data, or null.
function create(page, selector, options) {
  return page.evaluate(async ([selector, options]) => {
    const { createDialog, YesteryearError } = await import('/index.js')
    const element = selector === null ? null : document.querySelector(selector)
    try {
      window.handles ??= {}
      window.handles[selector] = options === undefined ? createDialog(element) : createDialog(element, options)
      return null
    } catch (error) {
      return { isYesteryearError: error instanceof YesteryearError, name: error.name, category: error.category, code: error.code, message: error.message }
    }
  }, [selector, options])
}

const destroy = (page, selector) => page.evaluate(selector => window.handles[selector].destroy(), selector)
const box = (page, selector) => page.evaluate(selector => document.querySelector(selector).getBoundingClientRect().toJSON(), selector)

// Whether the dialog is open, once it has had up to a second to reach `expected`.
async function isOpen(page, id, expected) {
  await page.waitForFunction(([id, open]) => document.getElementById(id).open === open, [id, expected], { timeout: 1000 })
    .catch(() => {})
  return page.evaluate(id => document.getElementById(id).open, id)
}

// The id of the focused element, or its text if it has no id.
const focused = page => page.evaluate(() => document.activeElement.id || document.activeElement.textContent.trim())

// Clicks the point of the viewport that lies outside every open dialog: the bottom-left corner.
const clickBackdrop = page => page.mouse.click(10, 590)

// The serialized document: attributes and elements a controller adds show here.
const html = page => page.evaluate(() => document.documentElement.outerHTML)

// The event types of the listeners on each target, read through the Chrome DevTools Protocol.
// Chromium only; elsewhere null.
const listeners = (page, expressions) => listenerSnapshot(page, expressions)
async function cdpListeners(page, expressions) {
  const cdp = await page.context().newCDPSession(page)
  const result = {}
  for (const expression of expressions) {
    const { result: object } = await cdp.send('Runtime.evaluate', { expression })
    const { listeners: found } = await cdp.send('DOMDebugger.getEventListeners', { objectId: object.objectId })
    result[expression] = found.map(listener => listener.type).sort()
  }
  await cdp.detach()
  return result
}

const listenerTargets = id => ['window', 'document', `document.getElementById('${id}')`, `document.querySelector('[commandfor="${id}"]')`]

// Waits until scrollY has not changed for 300 ms, and returns it.
async function settledScrollY(page) {
  return page.evaluate(() => new Promise(resolve => {
    let last = scrollY
    let since = performance.now()
    const check = () => {
      if (scrollY !== last) {
        last = scrollY
        since = performance.now()
      }
      if (performance.now() - since >= 300) resolve(last)
      else requestAnimationFrame(check)
    }
    requestAnimationFrame(check)
  }))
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

    test('escape-closes: Escape closes the open dialog', async () => {
      const page = await openPage(browser, loginDialog('login'))
      assert.equal(await create(page, '#login'), null)
      await page.getByRole('button', { name: 'Open login' }).click()
      assert.equal(await isOpen(page, 'login', true), true)
      assert.equal(await focused(page), 'login-name')

      await page.keyboard.press('Escape')
      assert.equal(await isOpen(page, 'login', false), false)
      await page.context().close()
    })

    test('focus-returns: focus goes back to the trigger after Escape and after a backdrop click', async () => {
      const page = await openPage(browser, loginDialog('login'))
      await create(page, '#login')

      await page.keyboard.press('Tab')
      assert.equal(await focused(page), 'Open login')
      await page.keyboard.press('Enter')
      assert.equal(await isOpen(page, 'login', true), true)
      await page.keyboard.press('Escape')
      assert.equal(await isOpen(page, 'login', false), false)
      assert.equal(await focused(page), 'Open login')

      await page.getByRole('button', { name: 'Open login' }).click()
      assert.equal(await isOpen(page, 'login', true), true)
      await clickBackdrop(page)
      assert.equal(await isOpen(page, 'login', false), false)
      assert.equal(await focused(page), 'Open login')
      await page.context().close()
    })

    test('initial-focus: focus goes to the first focusable element, or to the one with autofocus', async () => {
      const page = await openPage(browser, loginDialog('login') + loginDialog('auto', { autofocus: true }))
      await create(page, '#login')
      await create(page, '#auto')

      await page.getByRole('button', { name: 'Open login' }).click()
      assert.equal(await isOpen(page, 'login', true), true)
      assert.equal(await focused(page), 'login-name')
      await page.keyboard.press('Escape')
      assert.equal(await isOpen(page, 'login', false), false)

      await page.getByRole('button', { name: 'Open auto' }).click()
      assert.equal(await isOpen(page, 'auto', true), true)
      assert.equal(await focused(page), 'auto-enter')
      await page.context().close()
    })

    test('background-inert: while open, content outside cannot be focused or clicked', async () => {
      const page = await openPage(browser, outsideButton + loginDialog('login'))
      await create(page, '#login')
      await page.getByRole('button', { name: 'Open login' }).click()
      assert.equal(await isOpen(page, 'login', true), true)

      await page.evaluate(() => document.getElementById('outside').focus())
      assert.equal(await focused(page), 'login-name')

      // Tab moves through the dialog, and from its last element to the browser's own controls,
      // where the page sees focus on <body>.
      const reached = []
      for (let i = 0; i < 8; i++) {
        await page.keyboard.press('Tab')
        reached.push(await page.evaluate(() => {
          const element = document.activeElement
          return element === document.body || document.getElementById('login').contains(element) ? 'inside' : element.outerHTML
        }))
      }
      assert.deepEqual(reached.filter(where => where !== 'inside'), [])

      const outside = await box(page, '#outside')
      await page.mouse.click(outside.x + outside.width / 2, outside.y + outside.height / 2)
      assert.equal(await page.evaluate(() => window.outsideClicks), 0)
      await page.context().close()
    })

    test('backdrop-click-closes: a click on the backdrop closes the dialog, a click inside does not', async () => {
      const page = await openPage(browser, loginDialog('login'))
      await create(page, '#login')
      await page.getByRole('button', { name: 'Open login' }).click()
      assert.equal(await isOpen(page, 'login', true), true)

      await page.getByText('Enter your name to continue.').click()
      assert.equal(await isOpen(page, 'login', false), true, 'a click on the description closed it')

      const dialog = await box(page, '#login')
      await page.mouse.click(dialog.left + 4, dialog.bottom - 4)
      assert.equal(await isOpen(page, 'login', false), true, "a click on the dialog's padding closed it")

      const input = await box(page, '#login-name')
      await page.mouse.move(input.x + 10, input.y + 10)
      await page.mouse.down()
      await page.mouse.move(10, 590)
      await page.mouse.up()
      assert.equal(await isOpen(page, 'login', false), true, 'a press inside released on the backdrop closed it')

      await clickBackdrop(page)
      assert.equal(await isOpen(page, 'login', false), false)
      // The dialog fires `close` in a task after it closes.
      await page.waitForFunction(() => window.closeEvents > 0, null, { timeout: 1000 }).catch(() => {})
      assert.equal(await page.evaluate(() => window.closeEvents), 1)
      assert.equal(await page.evaluate(() => window.cancelEvents), 0, 'a backdrop click fired cancel')
      await page.context().close()
    })

    test('scroll-locked: while open, the page does not scroll', async () => {
      const page = await openPage(browser, loginDialog('login') + tallContent)
      await create(page, '#login')

      // The page scrolls while the dialog is closed.
      await page.mouse.move(400, 300)
      await page.mouse.wheel(0, 400)
      assert.ok(await settledScrollY(page) > 0, 'the page did not scroll with the dialog closed')
      await page.evaluate(() => window.scrollTo(0, 0))

      await page.getByRole('button', { name: 'Open login' }).click()
      assert.equal(await isOpen(page, 'login', true), true)
      await page.mouse.move(400, 550)
      await page.mouse.wheel(0, 400)
      await page.mouse.move(400, 300)
      await page.mouse.wheel(0, 400)
      assert.equal(await settledScrollY(page), 0)

      await page.keyboard.press('Escape')
      assert.equal(await isOpen(page, 'login', false), false)
      await page.mouse.wheel(0, 400)
      assert.ok(await settledScrollY(page) > 0, 'the page did not scroll after the dialog closed')
      await page.context().close()
    })

    test('nested-escape: Escape closes only the dialog opened from the other one', async () => {
      const page = await openPage(browser, settingsDialog)
      await create(page, '#settings')
      await create(page, '#login')
      await page.getByRole('button', { name: 'Open settings' }).click()
      assert.equal(await isOpen(page, 'settings', true), true)
      await page.getByRole('button', { name: 'Open login' }).click()
      assert.equal(await isOpen(page, 'login', true), true)

      await page.keyboard.press('Escape')
      assert.equal(await isOpen(page, 'login', false), false)
      assert.equal(await isOpen(page, 'settings', true), true)
      assert.equal(await focused(page), 'Open login')

      await page.keyboard.press('Escape')
      assert.equal(await isOpen(page, 'settings', false), false)
      assert.equal(await focused(page), 'Open settings')
      await page.context().close()
    })

    test('controller: importing the entry enhances no dialog and adds no listener', async () => {
      const page = await openPage(browser, loginDialog('login'))
      const initial = await listeners(page, listenerTargets('login'))
      await page.evaluate(() => import('/index.js').then(() => undefined))
      assert.deepEqual(await listeners(page, listenerTargets('login')), initial)

      await page.getByRole('button', { name: 'Open login' }).click()
      assert.equal(await isOpen(page, 'login', true), false)
      await page.context().close()
    })

    // The in-page registry is the cross-engine evidence; the DevTools Protocol view is the
    // optional extra, and it exists in Chromium only. Unavailable inspection is an explicit
    // skip, never a pass on a null comparison (UI-073).
    test('listeners-engine-neutral: the registry observes the controller\'s listeners, and destroy() removes them, in every engine', async () => {
      const page = await openPage(browser, loginDialog('login'))
      const targets = listenerTargets('login')
      const before = await listeners(page, targets)
      await create(page, '#login')
      const during = await listeners(page, targets)
      // The evidence is real: the controller's listeners are recorded, not an empty set.
      const trigger = targets[3]
      assert.ok(during[trigger].length > 0, `the registry observed no listener on the trigger (${engine})`)
      await destroy(page, '#login')
      assert.deepEqual(await listeners(page, targets), before, 'destroy() left a listener behind')
      await page.context().close()
    })

    test('listeners-cdp-agrees: the in-page registry and the Chromium CDP view agree, and destroy restores the initial set', async t => {
      if (engine !== 'chromium') {
        t.skip(`CDP listener inspection is Chromium-only (${engine}); the in-page registry is the cross-engine evidence`)
        return
      }
      const page = await openPage(browser, loginDialog('login'))
      const targets = listenerTargets('login')
      const before = await listeners(page, targets)
      await create(page, '#login')
      const registry = await listeners(page, targets)
      const cdp = await cdpListeners(page, targets)
      for (const target of targets) {
        assert.deepEqual(registry[target], cdp[target], target)
      }
      await destroy(page, '#login')
      assert.deepEqual(await listeners(page, targets), before, 'destroy() left a listener behind')
      await page.context().close()
    })

    test('the submit button of the form closes the dialog, a type="button" button does not', async () => {
      const page = await openPage(browser, loginDialog('login'))
      await create(page, '#login')
      await page.getByRole('button', { name: 'Open login' }).click()
      await page.getByRole('button', { name: 'Enter' }).click()
      assert.equal(await isOpen(page, 'login', false), true)
      await page.getByRole('button', { name: 'Cancel' }).click()
      assert.equal(await isOpen(page, 'login', false), false)
      await page.context().close()
    })

    // The transitions last 2 s here, so that they still run when the test reads them. The running
    // transitions whose target is the dialog are the dialog's and its backdrop's: an opacity and a
    // scale transition of the dialog, and an opacity transition of the backdrop. WebKit does not
    // report the backdrop as the transition's pseudo-element, so they are counted by property.
    test('transitions: the dialog and its backdrop fade in, and fade out where the browser supports overlay (D-05)', async () => {
      const page = await openPage(browser, loginDialog('login'), { duration: '2s' })
      await create(page, '#login')
      const transitions = () => page.evaluate(() => {
        const dialog = document.getElementById('login')
        return document.getAnimations()
          .filter(animation => animation.effect.target === dialog && animation.playState === 'running')
          .map(animation => animation.transitionProperty)
          .filter(property => property === 'opacity' || property === 'scale')
          .sort()
      })

      await page.getByRole('button', { name: 'Open login' }).click()
      assert.deepEqual(await transitions(), ['opacity', 'opacity', 'scale'])
      await page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {}))))

      await page.getByRole('button', { name: 'Close' }).click()
      const overlay = await page.evaluate(() => CSS.supports('overlay', 'auto'))
      assert.deepEqual(await transitions(), overlay ? ['opacity', 'opacity', 'scale'] : [])
      assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('login')).display), overlay ? 'flex' : 'none')
      await page.context().close()
    })

    test('invoker commands open the dialog without the controller, and with it nothing fails', async t => {
      const page = await openPage(browser, loginDialog('login') + loginDialog('enhanced'), { invokerCommands: true })
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      if (!await page.evaluate(() => 'commandForElement' in HTMLButtonElement.prototype)) {
        t.skip(`${engine} ${browser.version()} has no invoker commands`)
      } else {
        await page.getByRole('button', { name: 'Open login' }).click()
        assert.equal(await isOpen(page, 'login', true), true)
        assert.equal(await page.evaluate(() => document.getElementById('login').matches(':modal')), true)
        await page.keyboard.press('Escape')
        assert.equal(await isOpen(page, 'login', false), false)

        // The controller opens the dialog first; the browser's showModal() then finds it open.
        await create(page, '#enhanced')
        await page.getByRole('button', { name: 'Open enhanced' }).click()
        assert.equal(await isOpen(page, 'enhanced', true), true)
        assert.equal(await focused(page), 'enhanced-name')
        assert.deepEqual(errors, [])
      }
      await page.context().close()
    })

    test('without the controller, an open dialog takes the focus, makes the page inert, and closes with Escape and its form', async () => {
      const page = await openPage(browser, outsideButton + loginDialog('login'))
      const open = async () => {
        await page.getByRole('button', { name: 'Open login' }).focus()
        await page.evaluate(() => document.getElementById('login').showModal())
        assert.equal(await isOpen(page, 'login', true), true)
        assert.equal(await focused(page), 'login-name')
      }

      await open()
      await page.evaluate(() => document.getElementById('outside').focus())
      assert.equal(await focused(page), 'login-name')
      const outside = await box(page, '#outside')
      await page.mouse.click(outside.x + outside.width / 2, outside.y + outside.height / 2)
      assert.equal(await page.evaluate(() => window.outsideClicks), 0)
      await page.keyboard.press('Escape')
      assert.equal(await isOpen(page, 'login', false), false)
      assert.equal(await focused(page), 'Open login')

      await open()
      await page.getByRole('button', { name: 'Cancel' }).click()
      assert.equal(await isOpen(page, 'login', false), false)
      assert.equal(await focused(page), 'Open login')
      await page.context().close()
    })

    test("controller: it finds the triggers in the dialog's shadow root", async () => {
      const page = await openPage(browser, '<div id="host"></div>')
      // The `command` event does not leave the shadow root, so the root cancels it itself.
      await page.evaluate(markup => {
        const root = document.getElementById('host').attachShadow({ mode: 'open' })
        root.addEventListener('command', event => event.preventDefault(), { capture: true })
        root.innerHTML = markup
      }, loginDialog('login'))
      const isOpenInRoot = () => page.evaluate(() => document.getElementById('host').shadowRoot.getElementById('login').open)
      await page.getByRole('button', { name: 'Open login' }).click()
      assert.equal(await isOpenInRoot(), false)

      const error = await page.evaluate(async () => {
        const { createDialog } = await import('/index.js')
        try {
          createDialog(document.getElementById('host').shadowRoot.getElementById('login'))
          return null
        } catch (error) {
          return error.message
        }
      })
      assert.equal(error, null)

      await page.getByRole('button', { name: 'Open login' }).click()
      assert.equal(await isOpenInRoot(), true)
      await page.context().close()
    })

    test('controller: only a show-modal button for the dialog opens it', async () => {
      const page = await openPage(browser, `
        <button type="button" class="y2-button" commandfor="login" command="close">Close command</button>
        <button type="button" class="y2-button" commandfor="other" command="show-modal">Other dialog</button>
        <button type="button" class="y2-button" commandfor="login">No command</button>
        ${loginDialog('login')}`)
      await create(page, '#login')
      for (const name of ['Close command', 'Other dialog', 'No command']) {
        await page.getByRole('button', { name }).click()
        assert.equal(await isOpen(page, 'login', false), false, name)
      }
      // The command keyword is matched without regard to case, as the browser matches it.
      await page.evaluate(() => document.querySelector('[commandfor="login"][command="show-modal"]').setAttribute('command', 'Show-Modal'))
      await destroy(page, '#login')
      await create(page, '#login')
      await page.getByRole('button', { name: 'Open login' }).click()
      assert.equal(await isOpen(page, 'login', true), true)
      await page.context().close()
    })

    test('controller: two dialogs on one page keep their own options', async () => {
      const page = await openPage(browser, loginDialog('login') + loginDialog('kept'))
      assert.equal(await create(page, '#login'), null)
      assert.equal(await create(page, '#kept', { closeOnBackdropClick: false }), null)

      await page.getByRole('button', { name: 'Open login' }).click()
      assert.equal(await isOpen(page, 'login', true), true)
      assert.equal(await isOpen(page, 'kept', false), false)
      await clickBackdrop(page)
      assert.equal(await isOpen(page, 'login', false), false)

      await page.getByRole('button', { name: 'Open kept' }).click()
      assert.equal(await isOpen(page, 'kept', true), true)
      assert.equal(await isOpen(page, 'login', false), false)
      await clickBackdrop(page)
      assert.equal(await isOpen(page, 'kept', false), true)
      await page.keyboard.press('Escape')
      assert.equal(await isOpen(page, 'kept', false), false)
      await page.context().close()
    })

    test('controller: a second createDialog on the same dialog raises invalid-state', async () => {
      const page = await openPage(browser, loginDialog('login'))
      await create(page, '#login')
      const once = await listeners(page, listenerTargets('login'))

      const error = await create(page, '#login', {})
      assert.deepEqual(
        { ...error, message: undefined },
        { isYesteryearError: true, name: 'YesteryearError', category: 'invalid-state', code: 'dialog/already-enhanced', message: undefined },
      )
      assert.ok(error.message.length > 0)
      assert.deepEqual(await listeners(page, listenerTargets('login')), once)

      // The first controller keeps working.
      await page.getByRole('button', { name: 'Open login' }).click()
      assert.equal(await isOpen(page, 'login', true), true)
      await clickBackdrop(page)
      assert.equal(await isOpen(page, 'login', false), false)
      await page.context().close()
    })

    test('controller: wrong markup or options raise an error and change nothing', async () => {
      const page = await openPage(browser, loginDialog('login'))
      const initial = await html(page)
      const initialListeners = await listeners(page, listenerTargets('login'))

      for (const selector of [null, '.y2-dialog-description', '[commandfor="login"]']) {
        const error = await create(page, selector)
        assert.deepEqual(
          { ...error, message: undefined },
          { isYesteryearError: true, name: 'YesteryearError', category: 'invalid-markup', code: 'dialog/not-a-dialog', message: undefined },
          `createDialog(${selector})`,
        )
        assert.ok(error.message.length > 0)
      }
      for (const options of [null, 'yes', { closeOnBackdropClick: 'no' }]) {
        const error = await create(page, '#login', options)
        assert.deepEqual(
          { ...error, message: undefined },
          { isYesteryearError: true, name: 'YesteryearError', category: 'invalid-argument', code: 'dialog/invalid-option', message: undefined },
          `createDialog(dialog, ${JSON.stringify(options)})`,
        )
        assert.ok(error.message.length > 0)
      }
      assert.equal(await html(page), initial)
      assert.deepEqual(await listeners(page, listenerTargets('login')), initialListeners)

      // None of the failed calls marked the dialog as enhanced.
      assert.equal(await create(page, '#login'), null)
      await page.context().close()
    })

    test('controller: destroy() removes what the controller added, and the dialog can be enhanced again', async () => {
      const page = await openPage(browser, loginDialog('login'))
      const initial = await html(page)
      const initialListeners = await listeners(page, listenerTargets('login'))

      await create(page, '#login')
      assert.equal(await html(page), initial, 'the controller added an attribute or an element')
      await destroy(page, '#login')
      assert.deepEqual(await listeners(page, listenerTargets('login')), initialListeners)
      assert.equal(await html(page), initial)
      assert.equal(await page.evaluate(() => Object.getOwnPropertySymbols(document.getElementById('login')).length), 0)

      await page.getByRole('button', { name: 'Open login' }).click()
      assert.equal(await isOpen(page, 'login', true), false, 'the trigger opened the dialog after destroy()')
      await page.evaluate(() => document.getElementById('login').showModal())
      await clickBackdrop(page)
      assert.equal(await isOpen(page, 'login', false), true, 'a backdrop click closed the dialog after destroy()')

      // A second destroy() does nothing, and destroy() leaves an open dialog open.
      await destroy(page, '#login')
      assert.equal(await isOpen(page, 'login', false), true)
      await page.keyboard.press('Escape')
      assert.equal(await isOpen(page, 'login', false), false)

      await page.evaluate(() => { window.destroyed = window.handles['#login'] })
      assert.equal(await create(page, '#login'), null)
      await page.getByRole('button', { name: 'Open login' }).click()
      assert.equal(await isOpen(page, 'login', true), true)
      await clickBackdrop(page)
      assert.equal(await isOpen(page, 'login', false), false)

      // The handle of the destroyed controller leaves the new controller as it is.
      await page.evaluate(() => window.destroyed.destroy())
      assert.equal((await create(page, '#login'))?.code, 'dialog/already-enhanced')
      await page.getByRole('button', { name: 'Open login' }).click()
      assert.equal(await isOpen(page, 'login', true), true)
      await page.context().close()
    })
  })
}

test('controller: the controller module sets no timer', () => {
  const source = readFileSync(join(DIST, 'dialog/dialog.js'), 'utf8')
  assert.doesNotMatch(source, /\b(setTimeout|setInterval|requestAnimationFrame|requestIdleCallback)\b/)
})
