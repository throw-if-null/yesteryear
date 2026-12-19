// Feature: the native Sheet. Boundary: the sheet markup, dist/styles.css and createSheet from
// dist/, loaded into a page of a real browser as a consumer loads them, and driven with
// trusted keyboard and pointer input through Playwright. Run `npm run build` first; the browsers
// are Playwright's (`npx playwright install chromium`).
//
// The story play functions in Sheet.stories.ts emulate input with Testing Library, which the
// browser does not treat as user input: an emulated Escape closes no dialog, and an emulated click
// reaches an element that the modal dialog makes inert. The criteria that need trusted input, the
// controller's lifecycle, and the behavior that depends on the engine are tested here.
//
// The tests run in Chromium. UI_ENGINES=chromium,firefox,webkit runs them in each listed engine, as
// CI does.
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
    <button class="y2-button y2-sheet-close" data-y2-variant="ghost" data-y2-size="icon-sm" aria-label="Close">
      <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="square">
        <path d="M4 4l8 8M12 4l-8 8"></path>
      </svg>
    </button>`

// The markup of the Sheet stories: the settings sheet of either side. The trigger opens it by its
// id, and the close button closes it through the form.
const settingsSheet = (id, side) => `
  <button type="button" class="y2-button" data-y2-variant="secondary" commandfor="${id}" command="show-modal">Open ${id}</button>
  <dialog class="y2-chrome y2-sheet" data-y2-side="${side}" id="${id}" aria-labelledby="${id}-title" aria-describedby="${id}-description">
    <div class="y2-chrome-titlebar y2-sheet-header">
      <h2 class="y2-chrome-title" id="${id}-title">Settings</h2>
    </div>
    <p class="y2-sheet-description" id="${id}-description">Display preferences for this browser.</p>
    <form method="dialog">${closeButton}</form>
  </dialog>`

// A sheet named by its aria-label, without the close button (roach's second sheet).
const labeledSheet = `
  <button type="button" class="y2-button" data-y2-variant="secondary" commandfor="filters" command="show-modal">Filters</button>
  <dialog class="y2-chrome y2-sheet" data-y2-side="right" id="filters" aria-label="Filters">
    <div class="y2-chrome-titlebar y2-sheet-header">
      <h2 class="y2-chrome-title">Filters</h2>
    </div>
    <p class="y2-sheet-description">Narrow the list below.</p>
  </dialog>`

const tallContent = '<div style="height: 3000px"></div>'

// Playwright's browsers support invoker commands, so a trigger would open its sheet without the
// controller. The page cancels the `command` event, which leaves only the controller to open the
// sheet, as in the browsers at the support floor (Chrome 130, Firefox 132, Safari 18.2), which
// have no invoker commands.
const pageHtml = (body, { duration }) => `<!doctype html>
<html lang="en" data-palette="teal" data-mode="light"${duration ? ` style="--y2-duration: ${duration}"` : ''}>
<head>
  <meta charset="utf-8">
  <title>Sheet</title>
  <link rel="stylesheet" href="/styles.css">
  <script>
    document.addEventListener('command', event => event.preventDefault(), { capture: true })
    window.closeEvents = 0
    document.addEventListener('close', () => window.closeEvents++, { capture: true })
    window.cancelEvents = 0
    document.addEventListener('cancel', () => window.cancelEvents++, { capture: true })
  </script>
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

// Creates a controller in the page and keeps its handle as window.handles[id]. Returns the YesteryearError
// it raises, as plain data, or null.
function create(page, selector, options) {
  return page.evaluate(async ([selector, options]) => {
    const { createSheet, YesteryearError } = await import('/index.js')
    const element = selector === null ? null : document.querySelector(selector)
    try {
      window.handles ??= {}
      window.handles[selector] = options === undefined ? createSheet(element) : createSheet(element, options)
      return null
    } catch (error) {
      return { isYesteryearError: error instanceof YesteryearError, name: error.name, category: error.category, code: error.code, message: error.message }
    }
  }, [selector, options])
}

const destroy = (page, selector) => page.evaluate(selector => window.handles[selector].destroy(), selector)
const box = (page, selector) => page.evaluate(selector => document.querySelector(selector).getBoundingClientRect().toJSON(), selector)

// Whether the sheet is open, once it has had up to a second to reach `expected`.
async function isOpen(page, id, expected) {
  await page.waitForFunction(([id, open]) => document.getElementById(id).open === open, [id, expected], { timeout: 1000 })
    .catch(() => {})
  return page.evaluate(id => document.getElementById(id).open, id)
}

// The id of the focused element, or its text if it has no id.
const focused = page => page.evaluate(() => document.activeElement.id || document.activeElement.textContent.trim())

// Clicks a point of the viewport that lies outside the open sheet: the bottom-left corner for a
// sheet on the right edge, the bottom-right corner for one on the left edge.
const clickBackdrop = (page, x = 10) => page.mouse.click(x, 590)

// The serialized document: attributes and elements a controller adds show here.
const html = page => page.evaluate(() => document.documentElement.outerHTML)

// The event types of the listeners on each target, read through the Chrome DevTools Protocol.
// Chromium only; elsewhere null.
const listeners = (page, expressions) => listenerSnapshot(page, expressions)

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

// The geometry of the open sheet on its edge: the box and the two inline border widths, with the
// border-width token the rules use, so the assertion survives a theme that changes it.
const geometry = (page, id) => page.evaluate(id => {
  const sheet = document.getElementById(id)
  const box = sheet.getBoundingClientRect()
  const style = getComputedStyle(sheet)
  return {
    top: box.top,
    bottom: box.bottom,
    left: box.left,
    right: box.right,
    innerWidth: document.documentElement.clientWidth,
    innerHeight: document.documentElement.clientHeight,
    borderLeft: style.borderLeftWidth,
    borderRight: style.borderRightWidth,
    token: style.getPropertyValue('--y2-border-width'),
  }
}, id)

for (const engine of ENGINES) {
  describe(engine, () => {
    let browser
    before(async () => {
      browser = await playwright[engine].launch()
    })
    after(async () => {
      await browser?.close()
    })

    test('sheet-sides: the sheet is full height on its edge, with the inner border only', async () => {
      const page = await openPage(browser, settingsSheet('sheet-right', 'right') + settingsSheet('sheet-left', 'left'))
      await create(page, '#sheet-right')
      await create(page, '#sheet-left')

      await page.getByRole('button', { name: 'Open sheet-right' }).click()
      assert.equal(await isOpen(page, 'sheet-right', true), true)
      // The slide-in lasts 2 * --y2-duration; measure after it has finished.
      await page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {}))))
      let sides = await geometry(page, 'sheet-right')
      assert.equal(sides.top, 0)
      assert.equal(sides.bottom, sides.innerHeight)
      assert.equal(sides.right, sides.innerWidth)
      assert.equal(sides.borderLeft, sides.token)
      assert.equal(sides.borderRight, '0px')
      await page.keyboard.press('Escape')
      assert.equal(await isOpen(page, 'sheet-right', false), false)

      await page.getByRole('button', { name: 'Open sheet-left' }).click()
      assert.equal(await isOpen(page, 'sheet-left', true), true)
      await page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {}))))
      sides = await geometry(page, 'sheet-left')
      assert.equal(sides.top, 0)
      assert.equal(sides.bottom, sides.innerHeight)
      assert.equal(sides.left, 0)
      assert.equal(sides.borderRight, sides.token)
      assert.equal(sides.borderLeft, '0px')
      await page.context().close()
    })

    // The transitions last 2 s here, so that they still run when the test reads them. The running
    // transitions whose target is the sheet are the sheet's own: a translate transition, and,
    // while it closes where the browser supports `overlay`, the discrete display transition.
    test('sheet-sides: the sheet slides in from its side, and slides out where the browser supports overlay (D-05)', async () => {
      const page = await openPage(browser, settingsSheet('sheet-slide-right', 'right') + settingsSheet('sheet-slide-left', 'left'), { duration: '2s' })
      await create(page, '#sheet-slide-right')
      await create(page, '#sheet-slide-left')
      const transitions = id => page.evaluate(id => {
        const sheet = document.getElementById(id)
        return document.getAnimations()
          .filter(animation => animation.effect.target === sheet && animation.playState === 'running')
          .map(animation => animation.transitionProperty)
          .filter(property => property === 'translate')
          .sort()
      }, id)

      await page.getByRole('button', { name: 'Open sheet-slide-right' }).click()
      assert.equal(await isOpen(page, 'sheet-slide-right', true), true)
      assert.deepEqual(await transitions('sheet-slide-right'), ['translate'])
      await page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {}))))
      await page.keyboard.press('Escape')

      const overlay = await page.evaluate(() => CSS.supports('overlay', 'auto'))
      await page.getByRole('button', { name: 'Open sheet-slide-left' }).click()
      assert.equal(await isOpen(page, 'sheet-slide-left', true), true)
      assert.deepEqual(await transitions('sheet-slide-left'), ['translate'])
      await page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {}))))

      await page.getByRole('button', { name: 'Close' }).click()
      assert.deepEqual(await transitions('sheet-slide-left'), overlay ? ['translate'] : [])
      assert.equal(
        await page.evaluate(() => getComputedStyle(document.getElementById('sheet-slide-left')).display),
        overlay ? 'flex' : 'none',
      )
      await page.context().close()
    })

    test('sheet-sides: reduced motion turns the slide-in off, and without it back on', async () => {
      const page = await openPage(browser, settingsSheet('sheet-reduced', 'right'), { duration: '2s' })
      await create(page, '#sheet-reduced')
      const transitions = () => page.evaluate(() => {
        const sheet = document.getElementById('sheet-reduced')
        return document.getAnimations()
          .filter(animation => animation.effect.target === sheet && animation.playState === 'running')
          .map(animation => animation.transitionProperty)
          .filter(property => property === 'translate')
      })
      const open = async () => {
        await page.getByRole('button', { name: 'Open sheet-reduced' }).click()
        assert.equal(await isOpen(page, 'sheet-reduced', true), true)
      }

      await page.emulateMedia({ reducedMotion: 'reduce' })
      await open()
      assert.deepEqual(await transitions(), [])
      await page.keyboard.press('Escape')
      assert.equal(await isOpen(page, 'sheet-reduced', false), false)

      await page.emulateMedia({ reducedMotion: null })
      await open()
      assert.deepEqual(await transitions(), ['translate'])
      await page.context().close()
    })

    test('sheet-closes: the close button closes the sheet, and focus returns to the trigger', async () => {
      const page = await openPage(browser, settingsSheet('sheet-close', 'right'))
      await create(page, '#sheet-close')
      await page.getByRole('button', { name: 'Open sheet-close' }).click()
      assert.equal(await isOpen(page, 'sheet-close', true), true)

      await page.getByRole('button', { name: 'Close', exact: true }).click()
      assert.equal(await isOpen(page, 'sheet-close', false), false)
      // The sheet fires `close` in a task after it closes.
      await page.waitForFunction(() => window.closeEvents > 0, null, { timeout: 1000 }).catch(() => {})
      assert.equal(await page.evaluate(() => window.closeEvents), 1)
      assert.equal(await focused(page), 'Open sheet-close')
      await page.context().close()
    })

    test('sheet-closes: Escape closes the open sheet, and the page scrolls again after it closed', async () => {
      const page = await openPage(browser, settingsSheet('sheet-escape', 'right') + tallContent)
      await create(page, '#sheet-escape')
      await page.getByRole('button', { name: 'Open sheet-escape' }).click()
      assert.equal(await isOpen(page, 'sheet-escape', true), true)

      // The page behind an open modal sheet does not scroll (D-21).
      await page.mouse.move(100, 300)
      await page.mouse.wheel(0, 400)
      assert.equal(await settledScrollY(page), 0)

      await page.keyboard.press('Escape')
      assert.equal(await isOpen(page, 'sheet-escape', false), false)
      await page.mouse.wheel(0, 400)
      assert.ok(await settledScrollY(page) > 0, 'the page did not scroll after the sheet closed')
      await page.context().close()
    })

    test('sheet-closes: a click on the backdrop closes the sheet, a click inside does not', async () => {
      const page = await openPage(browser, settingsSheet('sheet-backdrop', 'right'))
      await create(page, '#sheet-backdrop')
      await page.getByRole('button', { name: 'Open sheet-backdrop' }).click()
      assert.equal(await isOpen(page, 'sheet-backdrop', true), true)

      await page.getByText('Display preferences for this browser.').click()
      assert.equal(await isOpen(page, 'sheet-backdrop', true), true, 'a click on the description closed it')

      const sheet = await box(page, '#sheet-backdrop')
      await page.mouse.click(sheet.left + 4, sheet.bottom - 4)
      assert.equal(await isOpen(page, 'sheet-backdrop', true), true, "a click on the sheet's padding closed it")

      // A press that starts inside the sheet and ends on the backdrop is not a backdrop click.
      await page.mouse.move(sheet.left + 10, sheet.top + 10)
      await page.mouse.down()
      await page.mouse.move(10, 590)
      await page.mouse.up()
      assert.equal(await isOpen(page, 'sheet-backdrop', true), true, 'a press inside released on the backdrop closed it')

      await clickBackdrop(page)
      assert.equal(await isOpen(page, 'sheet-backdrop', false), false)
      await page.waitForFunction(() => window.closeEvents > 0, null, { timeout: 1000 }).catch(() => {})
      assert.equal(await page.evaluate(() => window.closeEvents), 1)
      assert.equal(await page.evaluate(() => window.cancelEvents), 0, 'a backdrop click fired cancel')
      assert.equal(await focused(page), 'Open sheet-backdrop')
      await page.context().close()
    })

    test('sheet-named-by-label: the aria-label names the sheet, which has no close button', async () => {
      const page = await openPage(browser, labeledSheet)
      await create(page, '#filters')
      await page.getByRole('button', { name: 'Filters' }).click()
      assert.equal(await isOpen(page, 'filters', true), true)

      assert.equal(await page.getByRole('dialog', { name: 'Filters' }).count(), 1)
      assert.equal(await page.locator('#filters .y2-sheet-close').count(), 0)
      await page.keyboard.press('Escape')
      assert.equal(await isOpen(page, 'filters', false), false)
      await page.context().close()
    })

    test('controller: two sheets on one page keep their own options [LIB-13]', async () => {
      const page = await openPage(browser, settingsSheet('sheet-a', 'right') + settingsSheet('sheet-b', 'left'))
      assert.equal(await create(page, '#sheet-a'), null)
      assert.equal(await create(page, '#sheet-b', { closeOnBackdropClick: false }), null)

      await page.getByRole('button', { name: 'Open sheet-a' }).click()
      assert.equal(await isOpen(page, 'sheet-a', true), true)
      await clickBackdrop(page)
      assert.equal(await isOpen(page, 'sheet-a', false), false)

      await page.getByRole('button', { name: 'Open sheet-b' }).click()
      assert.equal(await isOpen(page, 'sheet-b', true), true)
      await clickBackdrop(page, 789)
      assert.equal(await isOpen(page, 'sheet-b', true), true, 'a backdrop click closed the sheet without the option')
      await page.keyboard.press('Escape')
      assert.equal(await isOpen(page, 'sheet-b', false), false)
      await page.context().close()
    })

    test('controller: a second createSheet on the same sheet raises invalid-state', async () => {
      const page = await openPage(browser, settingsSheet('sheet-dup', 'right'))
      await create(page, '#sheet-dup')
      const once = await listeners(page, listenerTargets('sheet-dup'))

      const error = await create(page, '#sheet-dup', {})
      assert.deepEqual(
        { ...error, message: undefined },
        { isYesteryearError: true, name: 'YesteryearError', category: 'invalid-state', code: 'sheet/already-enhanced', message: undefined },
      )
      assert.ok(error.message.length > 0)
      assert.deepEqual(await listeners(page, listenerTargets('sheet-dup')), once)

      // The first controller keeps working.
      await page.getByRole('button', { name: 'Open sheet-dup' }).click()
      assert.equal(await isOpen(page, 'sheet-dup', true), true)
      await clickBackdrop(page)
      assert.equal(await isOpen(page, 'sheet-dup', false), false)
      await page.context().close()
    })

    test('controller: wrong markup or options raise an error and change nothing', async () => {
      const page = await openPage(browser, settingsSheet('sheet-invalid', 'right'))
      const initial = await html(page)
      const initialListeners = await listeners(page, listenerTargets('sheet-invalid'))

      for (const selector of [null, '.y2-sheet-description', '[commandfor="sheet-invalid"]']) {
        const error = await create(page, selector)
        assert.deepEqual(
          { ...error, message: undefined },
          { isYesteryearError: true, name: 'YesteryearError', category: 'invalid-markup', code: 'sheet/not-a-dialog', message: undefined },
          `createSheet(${selector})`,
        )
        assert.ok(error.message.length > 0)
      }
      for (const options of [null, 'yes', { closeOnBackdropClick: 'no' }]) {
        const error = await create(page, '#sheet-invalid', options)
        assert.deepEqual(
          { ...error, message: undefined },
          { isYesteryearError: true, name: 'YesteryearError', category: 'invalid-argument', code: 'sheet/invalid-option', message: undefined },
          `createSheet(sheet, ${JSON.stringify(options)})`,
        )
        assert.ok(error.message.length > 0)
      }
      assert.equal(await html(page), initial)
      assert.deepEqual(await listeners(page, listenerTargets('sheet-invalid')), initialListeners)

      // None of the failed calls marked the sheet as enhanced.
      assert.equal(await create(page, '#sheet-invalid'), null)
      await page.context().close()
    })

    test('controller: destroy() removes what the controller added, and the sheet can be enhanced again', async () => {
      const page = await openPage(browser, settingsSheet('sheet-destroy', 'right'))
      const initial = await html(page)
      const initialListeners = await listeners(page, listenerTargets('sheet-destroy'))

      await create(page, '#sheet-destroy')
      assert.equal(await html(page), initial, 'the controller added an attribute or an element')
      await destroy(page, '#sheet-destroy')
      assert.deepEqual(await listeners(page, listenerTargets('sheet-destroy')), initialListeners)
      assert.equal(await html(page), initial)
      assert.equal(await page.evaluate(() => Object.getOwnPropertySymbols(document.getElementById('sheet-destroy')).length), 0)

      await page.getByRole('button', { name: 'Open sheet-destroy' }).click()
      assert.equal(await isOpen(page, 'sheet-destroy', true), false, 'the trigger opened the sheet after destroy()')
      await page.evaluate(() => document.getElementById('sheet-destroy').showModal())
      await clickBackdrop(page)
      assert.equal(await isOpen(page, 'sheet-destroy', true), true, 'a backdrop click closed the sheet after destroy()')

      // A second destroy() does nothing, and destroy() leaves an open sheet open.
      await destroy(page, '#sheet-destroy')
      assert.equal(await isOpen(page, 'sheet-destroy', true), true)
      await page.keyboard.press('Escape')
      assert.equal(await isOpen(page, 'sheet-destroy', false), false)

      await page.evaluate(() => { window.destroyed = window.handles['#sheet-destroy'] })
      assert.equal(await create(page, '#sheet-destroy'), null)
      await page.getByRole('button', { name: 'Open sheet-destroy' }).click()
      assert.equal(await isOpen(page, 'sheet-destroy', true), true)
      await clickBackdrop(page)
      assert.equal(await isOpen(page, 'sheet-destroy', false), false)

      // The handle of the destroyed controller leaves the new controller as it is.
      await page.evaluate(() => window.destroyed.destroy())
      assert.equal((await create(page, '#sheet-destroy'))?.code, 'sheet/already-enhanced')
      await page.getByRole('button', { name: 'Open sheet-destroy' }).click()
      assert.equal(await isOpen(page, 'sheet-destroy', true), true)
      await page.context().close()
    })

    test('controller: importing the entry enhances no sheet and adds no listener', async () => {
      const page = await openPage(browser, settingsSheet('sheet-import', 'right'))
      const initial = await listeners(page, listenerTargets('sheet-import'))
      await page.evaluate(() => import('/index.js').then(() => undefined))
      assert.deepEqual(await listeners(page, listenerTargets('sheet-import')), initial)

      await page.getByRole('button', { name: 'Open sheet-import' }).click()
      assert.equal(await isOpen(page, 'sheet-import', true), false)
      await page.context().close()
    })
  })
}

test('controller: the controller module sets no timer', () => {
  const source = readFileSync(join(DIST, 'sheet/sheet.js'), 'utf8')
  assert.doesNotMatch(source, /\b(setTimeout|setInterval|requestAnimationFrame|requestIdleCallback)\b/)
})
