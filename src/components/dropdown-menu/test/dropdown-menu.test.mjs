// Feature: the native DropdownMenu. Boundary: the trigger and menu markup, dist/styles.css and
// createDropdownMenu from dist/, loaded into a page of a real browser as a consumer loads
// them, and driven with trusted keyboard and pointer input through Playwright. Run `npm run build`
// first; the browsers are Playwright's (`npx playwright install chromium`).
//
// The story play functions in DropdownMenu.stories.ts emulate input with Testing Library. The
// controller handles every key in script, so the emulated keys reach it, but trusted input checks
// the real gestures and what the browser does around them: the popover's light dismissal, the
// Escape close request, and the click that follows a trigger press. The criteria whose trigger is a
// user gesture, the positioning, and the controller's lifecycle are tested here, as dialog.test.mjs
// does (D-21).
//
// The tests run in Chromium. UI_ENGINES=chromium,firefox,webkit runs them in each listed engine, as
// CI does.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import * as playwright from 'playwright'
import { installListeners, listenerSnapshot } from '../../../../testing/listeners.test-support.mjs'

const DIST = fileURLToPath(new URL('../../../../dist/', import.meta.url))
assert.ok(existsSync(join(DIST, 'index.js')), 'dist/index.js is missing: run `npm run build` first')

const ORIGIN = 'http://ui.test'
const ENGINES = (process.env.UI_ENGINES ?? 'chromium').split(',').map(name => name.trim())

// The markup of the action menu of the stories: the DOM capture in
// docs/migration/dom-baseline/components-dropdownmenu.html without what Base UI adds. The items are
// real buttons; Archive is disabled. "Add country…", Copy and Cut share no letter except through
// Copy and Cut, which the typeahead cycles between.
const menuMarkup = (id, label = 'Sweden', triggerStyle = '') => `
  <button type="button" class="y2-button" data-y2-variant="ghost" popovertarget="${id}" aria-haspopup="menu" id="${id}-trigger"${triggerStyle ? ` style="${triggerStyle}"` : ''}>${label}</button>
  <div popover class="y2-chrome y2-menu" id="${id}" role="menu" tabindex="-1" aria-label="Country">
    <button type="button" class="y2-menu-item" role="menuitem" id="${id}-add">Add country…</button>
    <button type="button" class="y2-menu-item" role="menuitem" id="${id}-copy">Copy</button>
    <button type="button" class="y2-menu-item" role="menuitem" id="${id}-cut">Cut</button>
    <button type="button" class="y2-menu-item" role="menuitem" id="${id}-archive" disabled>Archive</button>
    <div class="y2-menu-separator" role="separator"></div>
    <button type="button" class="y2-menu-item" role="menuitem" id="${id}-paste">Paste</button>
  </div>`

// A menu of thirty items, taller than the space under its trigger in the test viewport.
const tallMenu = id => `
  <button type="button" class="y2-button" data-y2-variant="ghost" popovertarget="${id}" aria-haspopup="menu" id="${id}-trigger">Actions</button>
  <div popover class="y2-chrome y2-menu" id="${id}" role="menu" tabindex="-1" aria-label="Actions">
    ${Array.from({ length: 30 }, (_, i) => `<button type="button" class="y2-menu-item" role="menuitem" id="${id}-i${i}">Item ${i}</button>`).join('\n')}
  </div>`

// The legacy radio menu: a `<div role="group">` of `role="menuitemradio"` items, each with a value
// and an initial aria-checked, carrying the radio mark and dot.
const radioMenuMarkup = (id, label = 'Sweden') => `
  <button type="button" class="y2-button" data-y2-variant="ghost" popovertarget="${id}" aria-haspopup="menu" id="${id}-trigger">${label}</button>
  <div popover class="y2-chrome y2-menu" id="${id}" role="menu" tabindex="-1" aria-label="Country">
    <div role="group">
      <button type="button" class="y2-menu-item" role="menuitemradio" aria-checked="true" value="Sweden" id="${id}-sweden">
        <span class="y2-menu-radio-mark" aria-hidden="true"><span class="y2-menu-radio-dot"></span></span>Sweden
      </button>
      <button type="button" class="y2-menu-item" role="menuitemradio" aria-checked="false" value="United Kingdom" id="${id}-uk">
        <span class="y2-menu-radio-mark" aria-hidden="true"><span class="y2-menu-radio-dot"></span></span>United Kingdom
      </button>
    </div>
    <div class="y2-menu-separator" role="separator"></div>
    <button type="button" class="y2-menu-item" role="menuitem" id="${id}-add">Add country…</button>
  </div>`

// Two independent radio groups in one menu, as the legacy markup supports.
const radioGroupsMarkup = id => `
  <button type="button" class="y2-button" data-y2-variant="ghost" popovertarget="${id}" aria-haspopup="menu" id="${id}-trigger">Settings</button>
  <div popover class="y2-chrome y2-menu" id="${id}" role="menu" tabindex="-1" aria-label="Settings">
    <div role="group">
      <button type="button" class="y2-menu-item" role="menuitemradio" aria-checked="true" value="Sweden" id="${id}-a-sweden">Sweden</button>
      <button type="button" class="y2-menu-item" role="menuitemradio" aria-checked="false" value="United Kingdom" id="${id}-a-uk">United Kingdom</button>
    </div>
    <div class="y2-menu-separator" role="separator"></div>
    <div role="group">
      <button type="button" class="y2-menu-item" role="menuitemradio" aria-checked="true" value="Light" id="${id}-b-light">Light</button>
      <button type="button" class="y2-menu-item" role="menuitemradio" aria-checked="false" value="Dark" id="${id}-b-dark">Dark</button>
    </div>
  </div>`

const outsideButton = '<button type="button" class="y2-button" id="outside">Outside</button>'

// A trigger pinned against the bottom edge, with too little space below to hold any menu.
const flipTrigger = `
  <button type="button" class="y2-button" data-y2-variant="ghost" popovertarget="menu" aria-haspopup="menu" id="menu-trigger" style="position: absolute; bottom: 12px; left: 24px">Sweden</button>
  <div popover class="y2-chrome y2-menu" id="menu" role="menu" tabindex="-1" aria-label="Country">
    <button type="button" class="y2-menu-item" role="menuitem" id="menu-add">Add country…</button>
  </div>`

// A trigger pinned against the right edge, start-aligned with a menu wider than the space left.
const shiftTrigger = `
  <button type="button" class="y2-button" data-y2-variant="ghost" popovertarget="menu" aria-haspopup="menu" id="menu-trigger" style="position: absolute; right: 12px; top: 160px; width: 240px">Sweden</button>
  <div popover class="y2-chrome y2-menu" id="menu" role="menu" tabindex="-1" aria-label="Country" style="min-width: 320px">
    <button type="button" class="y2-menu-item" role="menuitem" id="menu-add">Add country…</button>
  </div>`

// A trigger pinned against the top edge, for a top placement that must flip down.
const topTrigger = `
  <button type="button" class="y2-button" data-y2-variant="ghost" popovertarget="menu" aria-haspopup="menu" id="menu-trigger" style="position: absolute; top: 8px; left: 24px">Sweden</button>
  <div popover class="y2-chrome y2-menu" id="menu" role="menu" tabindex="-1" aria-label="Country">
    ${Array.from({ length: 30 }, (_, i) => `<button type="button" class="y2-menu-item" role="menuitem" id="menu-i${i}">Item ${i}</button>`).join('\n')}
  </div>`

// The trigger inside a scrollable container, so that a scroll of the container moves it.
const scroller = (id, label) => `
  <div id="scroller" style="height: 200px; overflow: auto; border: var(--y2-border-width) solid var(--y2-color-border)">
    <div style="height: 600px; padding: 8px">
      <div style="height: 120px"></div>
      <button type="button" class="y2-button" data-y2-variant="ghost" popovertarget="${id}" aria-haspopup="menu" id="${id}-trigger">${label}</button>
    </div>
  </div>`

const scrollerMenu = `
  ${scroller('menu', 'Sweden')}
  <div popover class="y2-chrome y2-menu" id="menu" role="menu" tabindex="-1" aria-label="Country">
    <button type="button" class="y2-menu-item" role="menuitem" id="menu-add">Add country…</button>
  </div>`

// The markup of the wrong-markup cases.
const brokenTriggers = `
  <div id="not-a-button" class="y2-menu">not a trigger</div>
  <button type="button" class="y2-button" id="no-haspopup">Sweden</button>
  <button type="button" class="y2-button" id="wrong-haspopup" aria-haspopup="dialog" popovertarget="menu">Sweden</button>
  <button type="button" class="y2-button" id="no-target" aria-haspopup="menu">Sweden</button>
  <button type="button" class="y2-button" id="missing-target" aria-haspopup="menu" popovertarget="missing">Sweden</button>
  <button type="button" class="y2-button" id="plain-target" aria-haspopup="menu" popovertarget="not-a-popover">Sweden</button>
  <div id="not-a-popover">not a popover</div>
  ${menuMarkup('menu')}`

const pageHtml = (body, { viewport } = {}) => `<!doctype html>
<html lang="en" data-palette="teal" data-mode="light">
<head>
  <meta charset="utf-8">
  <title>DropdownMenu</title>
  <link rel="stylesheet" href="/styles.css">
  <script>
    // What the boundary shows: item clicks (the activation event), the default-prevented state of
    // each Escape keydown as the page sees it after dispatch, and the menu's toggle events.
    window.itemClicks = 0
    window.outsideClicks = 0
    window.changeEvents = []
    document.addEventListener('DOMContentLoaded', () => {
      document.getElementById('outside')?.addEventListener('click', () => window.outsideClicks++)
    })
    document.addEventListener('click', event => {
      if (event.target.closest?.('button[role="menuitem"]')) window.itemClicks++
    })
    document.addEventListener('y2:dropdown-menu-change', event => {
      window.changeEvents.push({ value: event.detail.value })
    })
    window.escapeDefaultPrevented = null
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') window.escapeDefaultPrevented = event.defaultPrevented
    })
    window.outsidePointerCancelled = null
    document.addEventListener('pointerdown', event => {
      if (event.target?.id === 'outside') window.outsidePointerCancelled = event.defaultPrevented
    })
    window.toggleEvents = 0
    document.addEventListener('toggle', event => {
      if (event.target?.popover !== undefined) window.toggleEvents++
    }, { capture: true })
  </script>
</head>
<body style="margin: 0">${body}</body>
</html>`

// Serves `body` at the origin's root and the build output beside it. A `frame` body is served at
// `/frame` for a same-origin iframe, so a controller can be created on an element of another
// document of the same origin.
async function openPage(browser, body, { viewport = { width: 800, height: 600 }, frame } = {}) {
  const context = await browser.newContext({ viewport })
  await context.route(`${ORIGIN}/**`, route => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: pageHtml(body) })
    if (pathname === '/frame' && frame !== undefined) return route.fulfill({ contentType: 'text/html', body: pageHtml(frame) })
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
    const { createDropdownMenu, YesteryearError } = await import('/index.js')
    const element = selector === null ? null : document.querySelector(selector)
    try {
      window.handles ??= {}
      window.handles[selector] = options === undefined ? createDropdownMenu(element) : createDropdownMenu(element, options)
      return null
    } catch (error) {
      return { isYesteryearError: error instanceof YesteryearError, name: error.name, category: error.category, code: error.code, message: error.message }
    }
  }, [selector, options])
}

const destroy = (page, selector) => page.evaluate(selector => window.handles[selector].destroy(), selector)

const isOpen = (page, id) => page.evaluate(id => document.getElementById(id).matches(':popover-open'), id)

// Waits until the menu has had a chance to reach `expected`, then returns the state it reached.
async function settledOpen(page, id, expected) {
  await page.waitForFunction(([id, open]) => document.getElementById(id).matches(':popover-open') === open, [id, expected], { timeout: 1000 })
    .catch(() => {})
  return isOpen(page, id)
}

// The id of the focused element, or its text if it has no id.
const focused = page => page.evaluate(() => document.activeElement.id || document.activeElement.textContent.trim())

const geometry = (page, selector) => page.evaluate(elementSelector => {
  const element = document.querySelector(elementSelector)
  const rect = element.getBoundingClientRect()
  const style = getComputedStyle(element)
  return {
    top: rect.top,
    left: rect.left,
    right: rect.right,
    bottom: rect.bottom,
    width: rect.width,
    height: rect.height,
    side: element.dataset.y2Side ?? null,
    align: element.dataset.align ?? null,
    availableHeight: style.getPropertyValue('--available-height').trim(),
    anchorWidth: style.getPropertyValue('--anchor-width').trim(),
    origin: element.style.getPropertyValue('--transform-origin').trim(),
    maxHeight: style.maxHeight,
    open: element.matches(':popover-open'),
    scrollHeight: element.scrollHeight,
    clientHeight: element.clientHeight,
    styleLeft: element.style.left,
    styleTop: element.style.top,
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
  }
}, selector)

// Waits until the open menu's entry transition has ended, so that a rect is the laid-out box and
// not the scaled one the @starting-style transition runs.
const settle = page => page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {}))))

// The serialized document: attributes and styles a controller adds show here.
const html = page => page.evaluate(() => document.documentElement.outerHTML)

// The event types of the listeners on each target, read through the Chrome DevTools Protocol.
// Chromium only; elsewhere null.
const listeners = (page, expressions) => listenerSnapshot(page, expressions)

const listenerTargets = (trigger, menu) => [
  'window',
  'document',
  `document.getElementById('${trigger}')`,
  `document.getElementById('${menu}')`,
]

for (const engine of ENGINES) {
  describe(engine, () => {
    let browser
    before(async () => {
      browser = await playwright[engine].launch()
    })
    after(async () => {
      await browser?.close()
    })

    test('action-once-and-close: activating "Add country…" emits one click and closes the menu', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${menuMarkup('menu')}</div>`)
      await create(page, '#menu-trigger')
      await page.getByRole('button', { name: 'Sweden' }).click()
      assert.equal(await settledOpen(page, 'menu', true), true)

      await page.getByRole('menuitem', { name: 'Add country…' }).click()
      assert.equal(await page.evaluate(() => window.itemClicks), 1, 'the activation was not one click')
      assert.equal(await settledOpen(page, 'menu', false), false)
      assert.equal(await focused(page), 'menu-trigger', 'focus did not return to the trigger')
      await page.context().close()
    })

    test('keyboard-open: Enter, Space and ArrowDown open with focus on the first item, ArrowUp with the last', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${menuMarkup('menu')}</div>`)
      await create(page, '#menu-trigger')
      const first = `${'menu'}-add`
      const last = 'menu-paste'

      for (const key of ['Enter', 'Space', 'ArrowDown']) {
        await page.evaluate(() => document.getElementById('menu-trigger').focus())
        await page.keyboard.press(key)
        assert.equal(await settledOpen(page, 'menu', true), true, `opening with ${key}`)
        assert.equal(await focused(page), first, `focus after opening with ${key}`)
        await page.keyboard.press('Escape')
        assert.equal(await settledOpen(page, 'menu', false), false, `closing after ${key}`)
      }

      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('ArrowUp')
      assert.equal(await settledOpen(page, 'menu', true), true)
      assert.equal(await focused(page), last, 'focus after opening with ArrowUp')
      await page.context().close()
    })

    test('keyboard-navigate: ArrowDown and ArrowUp wrap, Home and End jump, a letter moves to the next match, disabled items are skipped', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${menuMarkup('menu')}</div>`)
      await create(page, '#menu-trigger')
      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('ArrowDown')
      assert.equal(await focused(page), 'menu-add', 'the first item')

      // ArrowDown skips the disabled Archive between Cut and Paste, and wraps to the first item.
      for (const expected of ['menu-copy', 'menu-cut', 'menu-paste', 'menu-add']) {
        await page.keyboard.press('ArrowDown')
        assert.equal(await focused(page), expected, 'after ArrowDown')
      }

      // ArrowUp wraps to the last item.
      await page.keyboard.press('ArrowUp')
      assert.equal(await focused(page), 'menu-paste', 'after ArrowUp from the first item')

      await page.keyboard.press('Home')
      assert.equal(await focused(page), 'menu-add', 'after Home')
      await page.keyboard.press('End')
      assert.equal(await focused(page), 'menu-paste', 'after End')

      // The typeahead moves to the next matching item and cycles: c runs Copy, Cut, Copy.
      await page.keyboard.press('c')
      assert.equal(await focused(page), 'menu-copy', 'after c')
      await page.keyboard.press('c')
      assert.equal(await focused(page), 'menu-cut', 'after a second c')
      await page.keyboard.press('c')
      assert.equal(await focused(page), 'menu-copy', 'after a third c')

      // p skips the disabled Archive between Cut and Paste.
      await page.keyboard.press('p')
      assert.equal(await focused(page), 'menu-paste', 'after p')

      // A letter that matches no item leaves the focus where it is.
      await page.keyboard.press('z')
      assert.equal(await focused(page), 'menu-paste', 'after z')
      await page.context().close()
    })

    test('dismiss-returns-focus: Escape and an outside click close the menu and return focus to the trigger, and the Escape keydown is cancelled', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${outsideButton}${menuMarkup('menu')}</div>`)
      await create(page, '#menu-trigger')
      await page.getByRole('button', { name: 'Sweden' }).click()
      assert.equal(await settledOpen(page, 'menu', true), true)

      await page.keyboard.press('Escape')
      assert.equal(await settledOpen(page, 'menu', false), false)
      assert.equal(await focused(page), 'menu-trigger', 'focus did not return to the trigger after Escape')
      await page.waitForFunction(() => window.escapeDefaultPrevented !== null, null, { timeout: 1000 })
      assert.equal(await page.evaluate(() => window.escapeDefaultPrevented), true, 'the Escape keydown was not cancelled')

      await page.getByRole('button', { name: 'Sweden' }).click()
      assert.equal(await settledOpen(page, 'menu', true), true)
      await page.getByRole('button', { name: 'Outside' }).click()
      assert.equal(await settledOpen(page, 'menu', false), false, 'the outside click did not close the menu')
      assert.equal(await focused(page), 'menu-trigger', 'focus did not return to the trigger after the outside click')
      assert.equal(await page.evaluate(() => window.outsideClicks), 1, 'the outside press did not reach the outside button')
      assert.equal(await page.evaluate(() => window.outsidePointerCancelled), true, 'the controller did not cancel the outside press')
      await page.context().close()
    })

    test('trigger-state: the trigger has aria-haspopup="menu" and aria-expanded matching the state', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${menuMarkup('menu')}</div>`)
      await create(page, '#menu-trigger')
      const state = () => page.evaluate(() => {
        const trigger = document.getElementById('menu-trigger')
        return { haspopup: trigger.getAttribute('aria-haspopup'), expanded: trigger.getAttribute('aria-expanded') }
      })
      assert.deepEqual(await state(), { haspopup: 'menu', expanded: 'false' })

      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('Enter')
      assert.equal(await settledOpen(page, 'menu', true), true)
      assert.deepEqual(await state(), { haspopup: 'menu', expanded: 'true' })

      await page.keyboard.press('Escape')
      assert.equal(await settledOpen(page, 'menu', false), false)
      assert.deepEqual(await state(), { haspopup: 'menu', expanded: 'false' })
      await page.context().close()
    })

    test('the open trigger closes on a click, and a closed one opens', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${menuMarkup('menu')}</div>`)
      await create(page, '#menu-trigger')
      const trigger = page.getByRole('button', { name: 'Sweden' })
      await trigger.click()
      assert.equal(await settledOpen(page, 'menu', true), true)
      await trigger.click()
      assert.equal(await settledOpen(page, 'menu', false), false, 'the click on the open trigger reopened the menu')
      await trigger.click()
      assert.equal(await settledOpen(page, 'menu', true), true)
      await page.context().close()
    })

    test('placement: the menu opens below, start-aligned, 6 px away', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${menuMarkup('menu')}</div>`)
      await create(page, '#menu-trigger')
      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('Enter')
      assert.equal(await settledOpen(page, 'menu', true), true)
      await settle(page)

      const menu = await geometry(page, '#menu')
      const trigger = await geometry(page, '#menu-trigger')
      assert.ok(Math.abs(menu.top - (trigger.bottom + 6)) <= 1, `the menu sits ${menu.top - trigger.bottom}px under the trigger`)
      assert.ok(Math.abs(menu.left - trigger.left) <= 1, `the menu is ${menu.left - trigger.left}px off the trigger's left edge`)
      assert.equal(menu.side, 'bottom')
      assert.equal(menu.align, 'start')
      assert.equal(menu.origin, 'top left', 'the transform origin is not the trigger-facing corner')
      assert.ok(Math.abs(parseFloat(menu.availableHeight) - (600 - 8 - trigger.bottom - 6)) <= 1, `--available-height is ${menu.availableHeight}`)
      assert.ok(Math.abs(parseFloat(menu.anchorWidth) - trigger.width) <= 1, `--anchor-width is ${menu.anchorWidth}`)
      await page.context().close()
    })

    test('placement: the menu flips above when the space below is short', async () => {
      const page = await openPage(browser, flipTrigger)
      await create(page, '#menu-trigger')
      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('Enter')
      assert.equal(await settledOpen(page, 'menu', true), true)
      await settle(page)

      const menu = await geometry(page, '#menu')
      const trigger = await geometry(page, '#menu-trigger')
      assert.ok(menu.bottom <= trigger.top + 0.5, `the menu bottom ${menu.bottom} is not above the trigger top ${trigger.top}`)
      assert.ok(menu.bottom <= menu.innerHeight - 8 + 0.5, `the menu bottom ${menu.bottom} overflows the viewport`)
      assert.equal(menu.side, 'top', `data-y2-side is ${menu.side}`)
      assert.equal(menu.align, 'start')
      assert.ok(Math.abs(parseFloat(menu.availableHeight) - Math.round(trigger.top - 6 - 8)) <= 1, `--available-height is ${menu.availableHeight}`)
      assert.equal(menu.origin, 'bottom left', 'the transform origin is not the trigger-facing corner')
      await page.context().close()
    })

    test('placement: a top placement flips below when the space above is short', async () => {
      const page = await openPage(browser, topTrigger)
      await create(page, '#menu-trigger', { placement: 'top-start' })
      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('Enter')
      assert.equal(await settledOpen(page, 'menu', true), true)
      await settle(page)

      const menu = await geometry(page, '#menu')
      const trigger = await geometry(page, '#menu-trigger')
      assert.equal(menu.side, 'bottom', `data-y2-side is ${menu.side}`)
      assert.ok(menu.top >= trigger.bottom + 5.5, `the menu top ${menu.top} is not below the trigger bottom ${trigger.bottom}`)
      assert.ok(menu.bottom <= menu.innerHeight - 8 + 0.5, `the menu bottom ${menu.bottom} overflows the viewport`)
      await page.context().close()
    })

    test('placement: a menu taller than the space shrinks to --available-height and scrolls', async () => {
      const page = await openPage(browser, tallMenu('menu'))
      await create(page, '#menu-trigger')
      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('Enter')
      assert.equal(await settledOpen(page, 'menu', true), true)
      await settle(page)

      const menu = await geometry(page, '#menu')
      assert.ok(menu.bottom <= menu.innerHeight - 8 + 0.5, `the menu bottom ${menu.bottom} overflows the viewport`)
      const trigger = await geometry(page, '#menu-trigger')
      assert.ok(Math.abs(menu.top - (trigger.bottom + 6)) <= 1, `the clamped menu top ${menu.top} is not below the trigger bottom ${trigger.bottom}`)
      assert.ok(Math.abs(menu.height - parseFloat(menu.availableHeight)) <= 1, `the menu height ${menu.height} is not --available-height ${menu.availableHeight}`)
      assert.ok(Math.abs(parseFloat(menu.maxHeight) - parseFloat(menu.availableHeight)) <= 1, 'the CSS does not clamp the menu with --available-height')
      assert.ok(menu.scrollHeight > menu.clientHeight, `the menu does not scroll (${menu.scrollHeight} content in ${menu.clientHeight})`)
      await page.context().close()
    })

    test('placement: the menu shifts back into the viewport when an edge overflows', async () => {
      const page = await openPage(browser, shiftTrigger)
      await create(page, '#menu-trigger')
      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('Enter')
      assert.equal(await settledOpen(page, 'menu', true), true)
      await settle(page)

      const menu = await geometry(page, '#menu')
      assert.ok(menu.right <= menu.innerWidth - 8 + 0.5, `the menu right ${menu.right} overflows the viewport width ${menu.innerWidth}`)
      assert.ok(menu.left >= 8 - 0.5, `the menu left ${menu.left} is inside the viewport padding`)
      assert.ok(menu.width >= 320 - 0.5, `the menu width ${menu.width} lost its min-width`)
      assert.ok(Math.abs(parseFloat(menu.anchorWidth) - 240) <= 1, `--anchor-width is ${menu.anchorWidth}`)
      await page.context().close()
    })

    test('placement: a centered placement centers the menu on the trigger', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${menuMarkup('menu', 'Sweden', 'width: 300px')}</div>`)
      await create(page, '#menu-trigger', { placement: 'bottom' })
      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('Enter')
      assert.equal(await settledOpen(page, 'menu', true), true)
      await settle(page)

      const menu = await geometry(page, '#menu')
      const trigger = await geometry(page, '#menu-trigger')
      assert.equal(menu.align, 'center')
      const centered = Math.abs((menu.left + menu.right) / 2 - (trigger.left + trigger.right) / 2)
      assert.ok(centered <= 1, `the menu is not centered on the trigger (${centered}px)`)
      assert.equal(menu.origin, 'top center', `the transform origin is ${menu.origin}`)
      await page.context().close()
    })

    test('placement: the menu follows a scroll of an ancestor while it is open, and stops on close', async () => {
      const page = await openPage(browser, scrollerMenu)
      await create(page, '#menu-trigger')
      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('Enter')
      assert.equal(await settledOpen(page, 'menu', true), true)

      const before = await geometry(page, '#menu')
      const triggerBefore = await geometry(page, '#menu-trigger')
      await page.evaluate(() => { document.getElementById('scroller').scrollTop = 60 })
      await page.waitForTimeout(100)
      const after = await geometry(page, '#menu')
      const triggerAfter = await geometry(page, '#menu-trigger')
      const scrollDelta = triggerBefore.top - triggerAfter.top
      assert.ok(Math.abs((before.top - after.top) - scrollDelta) <= 2, `the menu moved ${before.top - after.top}px while the trigger moved ${scrollDelta}px`)
      assert.ok(Math.abs((after.top - triggerAfter.bottom) - 6) <= 2, `the menu is ${after.top - triggerAfter.bottom}px under the trigger after the scroll`)

      await page.keyboard.press('Escape')
      assert.equal(await settledOpen(page, 'menu', false), false)
      const styleLeft = await page.evaluate(() => document.getElementById('menu').style.left)
      await page.evaluate(() => { document.getElementById('scroller').scrollTop = 0 })
      await page.waitForTimeout(100)
      assert.equal(await page.evaluate(() => document.getElementById('menu').style.left), styleLeft, 'a closed menu was repositioned')
      await page.context().close()
    })

    test('placement: the menu repositions on a window resize while it is open', async () => {
      const page = await openPage(browser, shiftTrigger)
      await create(page, '#menu-trigger')
      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('Enter')
      assert.equal(await settledOpen(page, 'menu', true), true)

      await page.setViewportSize({ width: 500, height: 400 })
      await page.waitForTimeout(100)
      const menu = await geometry(page, '#menu')
      assert.ok(menu.right <= menu.innerWidth - 8 + 0.5, `the menu right ${menu.right} overflows the resized viewport ${menu.innerWidth}`)
      assert.ok(menu.left >= 8 - 0.5, `the menu left ${menu.left} is inside the resized viewport padding`)
      await page.context().close()
    })

    test('controller: two menus with different configuration keep their own state [LIB-13]', async () => {
      const page = await openPage(browser, `
        <div style="margin: 260px 0 0 24px">${menuMarkup('bottom-menu')}</div>
        <div style="margin: 8px 0 0 24px">${menuMarkup('top-menu', 'Actions', 'width: 300px')}</div>`)
      await create(page, '#bottom-menu-trigger')
      await create(page, '#top-menu-trigger', { placement: 'top-end', sideOffset: 12 })

      const bottomTrigger = page.getByRole('button', { name: 'Sweden' })
      const topTrigger = page.getByRole('button', { name: 'Actions' })
      await bottomTrigger.click()
      assert.equal(await settledOpen(page, 'bottom-menu', true), true)
      assert.equal(await settledOpen(page, 'top-menu', false), false, 'the other menu is open')
      let menu = await geometry(page, '#bottom-menu')
      let trigger = await geometry(page, '#bottom-menu-trigger')
      assert.equal(menu.side, 'bottom')
      assert.equal(menu.align, 'start')
      assert.ok(Math.abs(menu.top - (trigger.bottom + 6)) <= 1, `the default menu sits ${menu.top - trigger.bottom}px under its trigger`)
      assert.ok(Math.abs(menu.left - trigger.left) <= 1, 'the default menu is not start-aligned')

      await page.keyboard.press('Escape')
      assert.equal(await settledOpen(page, 'bottom-menu', false), false)
      await topTrigger.click()
      assert.equal(await settledOpen(page, 'top-menu', true), true)
      assert.equal(await settledOpen(page, 'bottom-menu', false), false, 'the first menu reopened')
      menu = await geometry(page, '#top-menu')
      trigger = await geometry(page, '#top-menu-trigger')
      assert.equal(menu.side, 'top')
      assert.equal(menu.align, 'end')
      assert.ok(Math.abs(trigger.top - (menu.bottom + 12)) <= 1, `the configured menu is ${trigger.top - menu.bottom - 12}px off its 12px offset`)
      assert.ok(Math.abs(menu.right - trigger.right) <= 1, 'the configured menu is not end-aligned')
      await page.context().close()
    })

    test('controller: a second createDropdownMenu raises invalid-state, and the first keeps control', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${menuMarkup('menu')}</div>`)
      await create(page, '#menu-trigger')
      const once = await listeners(page, listenerTargets('menu-trigger', 'menu'))

      const error = await create(page, '#menu-trigger', {})
      assert.deepEqual(
        { ...error, message: undefined },
        { isYesteryearError: true, name: 'YesteryearError', category: 'invalid-state', code: 'dropdown-menu/already-enhanced', message: undefined },
      )
      assert.ok(error.message.length > 0)
      assert.deepEqual(await listeners(page, listenerTargets('menu-trigger', 'menu')), once)

      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('Enter')
      assert.equal(await settledOpen(page, 'menu', true), true)
      await page.context().close()
    })

    test('controller: wrong markup or options raise an error and change nothing', async () => {
      const page = await openPage(browser, brokenTriggers)
      const initial = await html(page)
      const initialListeners = await listeners(page, listenerTargets('menu-trigger', 'menu'))

      const cases = [
        [null, undefined, 'dropdown-menu/not-a-button'],
        ['#not-a-button', undefined, 'dropdown-menu/not-a-button'],
        ['#no-haspopup', undefined, 'dropdown-menu/not-a-trigger'],
        ['#wrong-haspopup', undefined, 'dropdown-menu/not-a-trigger'],
        ['#no-target', undefined, 'dropdown-menu/no-menu'],
        ['#missing-target', undefined, 'dropdown-menu/no-menu'],
        ['#plain-target', undefined, 'dropdown-menu/no-menu'],
        ['#menu-trigger', 'yes', 'dropdown-menu/invalid-option'],
        ['#menu-trigger', null, 'dropdown-menu/invalid-option'],
        ['#menu-trigger', { placement: 'left' }, 'dropdown-menu/invalid-option'],
        ['#menu-trigger', { sideOffset: -1 }, 'dropdown-menu/invalid-option'],
        ['#menu-trigger', { sideOffset: '6' }, 'dropdown-menu/invalid-option'],
      ]
      for (const [selector, options, code] of cases) {
        const error = await create(page, selector, options)
        assert.deepEqual(
          { ...error, message: undefined },
          { isYesteryearError: true, name: 'YesteryearError', category: code === 'dropdown-menu/invalid-option' ? 'invalid-argument' : 'invalid-markup', code, message: undefined },
          `createDropdownMenu(${JSON.stringify(selector)}, ${JSON.stringify(options)})`,
        )
        assert.ok(error.message.length > 0)
      }
      assert.equal(await html(page), initial, 'a failed call changed the markup')
      assert.deepEqual(await listeners(page, listenerTargets('menu-trigger', 'menu')), initialListeners)

      // None of the failed calls marked the trigger as enhanced.
      assert.equal(await create(page, '#menu-trigger'), null)
      await page.context().close()
    })

    test('controller: destroy() removes listeners, added attributes and the positioning writes, and re-enhancement works', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${menuMarkup('menu')}</div>`)
      const initial = await html(page)
      // One open and close through popovertarget warms up the window listeners Playwright adds on
      // its first action, so that the baseline below holds only the controller's listeners.
      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('Enter')
      assert.equal(await settledOpen(page, 'menu', true), true)
      await page.keyboard.press('Escape')
      assert.equal(await settledOpen(page, 'menu', false), false)
      const initialListeners = await listeners(page, listenerTargets('menu-trigger', 'menu'))

      await create(page, '#menu-trigger')
      await page.keyboard.press('Enter')
      assert.equal(await settledOpen(page, 'menu', true), true)
      const enhanced = await html(page)
      assert.notEqual(enhanced, initial, 'the controller added nothing while it lived')

      await destroy(page, '#menu-trigger')
      assert.equal(await settledOpen(page, 'menu', false), false, 'destroy() left the menu open')
      assert.deepEqual(await listeners(page, listenerTargets('menu-trigger', 'menu')), initialListeners)
      assert.equal(await html(page), initial, 'destroy() left an added attribute or a positioning write')
      assert.equal(await page.evaluate(() => Object.getOwnPropertySymbols(document.getElementById('menu-trigger')).length), 0)
      assert.equal(await page.evaluate(() => Object.getOwnPropertySymbols(document.getElementById('menu')).length), 0)

      // A second destroy() does nothing, and destroy() leaves the markup clean for a new controller.
      await destroy(page, '#menu-trigger')
      assert.equal(await html(page), initial)
      await create(page, '#menu-trigger')
      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('Enter')
      assert.equal(await settledOpen(page, 'menu', true), true)
      await page.context().close()
    })

    test('controller: importing the entry enhances nothing and adds no listener', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${menuMarkup('menu')}</div>`)
      const initial = await listeners(page, listenerTargets('menu-trigger', 'menu'))
      await page.evaluate(() => import('/index.js').then(() => undefined))
      assert.deepEqual(await listeners(page, listenerTargets('menu-trigger', 'menu')), initial)
      await page.context().close()
    })

    test('without the controller, popovertarget opens the menu, an item does not close it, and the browser dismisses it', async () => {
      const page = await openPage(browser, `<div style="padding: 300px 0 0 24px">${menuMarkup('menu')}</div>`)
      await page.getByRole('button', { name: 'Sweden' }).click()
      assert.equal(await settledOpen(page, 'menu', true), true, 'popovertarget did not open the menu')
      await page.getByRole('menuitem', { name: 'Add country…' }).click()
      assert.equal(await page.evaluate(() => window.itemClicks), 1, 'the click did not reach the item')
      assert.equal(await settledOpen(page, 'menu', true), true, 'the item closed the menu without the controller')
      await page.keyboard.press('Escape')
      assert.equal(await settledOpen(page, 'menu', false), false, 'the browser did not close the menu on Escape')
      await page.context().close()
    })

    test('hover: hovering an enabled item focuses it, a disabled one keeps the focus', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${menuMarkup('menu')}</div>`)
      await create(page, '#menu-trigger')
      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('ArrowDown')
      assert.equal(await focused(page), 'menu-add')

      await page.getByRole('menuitem', { name: 'Paste' }).hover()
      assert.equal(await focused(page), 'menu-paste', 'hovering Paste did not focus it')

      await page.getByRole('menuitem', { name: 'Archive' }).hover()
      assert.equal(await focused(page), 'menu-paste', 'hovering the disabled Archive moved the focus')
      await page.context().close()
    })

    test('radio-selects-and-closes: activating "United Kingdom" checks it alone, reports one change, closes the menu, and reopening works', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${radioMenuMarkup('menu')}</div>`)
      await create(page, '#menu-trigger')
      assert.equal(await page.evaluate(() => window.handles['#menu-trigger'].value), 'Sweden', 'the handle did not read the initial checked state')

      await page.locator('#menu-trigger').click()
      assert.equal(await settledOpen(page, 'menu', true), true)
      const checked = () => page.evaluate(() =>
        [...document.querySelectorAll('button[role="menuitemradio"]')].map(item => item.getAttribute('aria-checked')))
      assert.deepEqual(await checked(), ['true', 'false'], 'the initial checked state')

      await page.getByRole('menuitemradio', { name: 'United Kingdom' }).click()
      assert.deepEqual(await checked(), ['false', 'true'], 'the checked state after the activation')
      assert.deepEqual(await page.evaluate(() => window.changeEvents), [{ value: 'United Kingdom' }], 'the change events')
      assert.equal(await page.evaluate(() => window.handles['#menu-trigger'].value), 'United Kingdom', 'the handle value after the selection')
      assert.equal(await settledOpen(page, 'menu', false), false, 'the menu did not close on the selection')
      assert.equal(await focused(page), 'menu-trigger', 'focus did not return to the trigger')

      await page.locator('#menu-trigger').click()
      assert.equal(await settledOpen(page, 'menu', true), true, 'the menu did not reopen')
      assert.deepEqual(await checked(), ['false', 'true'], 'the selection was not kept')
      await page.context().close()
    })

    test('radio-stays-open: with closeOnClick: false, activating an item selects it and the menu stays open', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${radioMenuMarkup('menu')}</div>`)
      await create(page, '#menu-trigger', { closeOnClick: false })
      await page.locator('#menu-trigger').click()
      assert.equal(await settledOpen(page, 'menu', true), true)

      await page.getByRole('menuitemradio', { name: 'United Kingdom' }).click()
      assert.equal(await settledOpen(page, 'menu', true), true, 'the menu closed on the radio selection')
      assert.deepEqual(
        await page.evaluate(() => [...document.querySelectorAll('button[role="menuitemradio"]')].map(item => item.getAttribute('aria-checked'))),
        ['false', 'true'],
        'the checked state after the activation',
      )
      assert.deepEqual(await page.evaluate(() => window.changeEvents), [{ value: 'United Kingdom' }], 'the change events')

      await page.getByRole('menuitem', { name: 'Add country…' }).click()
      assert.equal(await settledOpen(page, 'menu', true), true, 'the menu closed on the item activation')
      await page.context().close()
    })

    test('radio-groups: a selection unchecks only its own group', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${radioGroupsMarkup('menu')}</div>`)
      await create(page, '#menu-trigger')
      await page.locator('#menu-trigger').click()
      assert.equal(await settledOpen(page, 'menu', true), true)
      const groupChecks = () => page.evaluate(() =>
        [...document.querySelectorAll('[role="group"]')].map(group =>
          [...group.querySelectorAll('button[role="menuitemradio"]')].map(item => item.getAttribute('aria-checked'))))
      assert.deepEqual(await groupChecks(), [['true', 'false'], ['true', 'false']], 'the initial checked state')

      await page.getByRole('menuitemradio', { name: 'Dark' }).click()
      assert.deepEqual(await groupChecks(), [['true', 'false'], ['false', 'true']], 'the checked state after the activation')
      assert.deepEqual(await page.evaluate(() => window.changeEvents), [{ value: 'Dark' }], 'the change events')
      assert.equal(await page.evaluate(() => window.handles['#menu-trigger'].value), 'Dark', 'the handle value after the selection')
      await page.context().close()
    })

    test('lifecycle: the value of a destroyed handle raises invalid-state', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${radioMenuMarkup('menu')}</div>`)
      await create(page, '#menu-trigger')
      await destroy(page, '#menu-trigger')
      const error = await page.evaluate(async () => {
        try {
          void window.handles['#menu-trigger'].value
          return null
        } catch (error) {
          const { YesteryearError } = await import('/index.js')
          return { isYesteryearError: error instanceof YesteryearError, name: error.name, category: error.category, code: error.code }
        }
      })
      assert.deepEqual(error, { isYesteryearError: true, name: 'YesteryearError', category: 'invalid-state', code: 'dropdown-menu/destroyed' })
      await page.context().close()
    })

    test('controller: a non-boolean closeOnClick raises invalid-option and changes nothing', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${menuMarkup('menu')}</div>`)
      const initial = await html(page)
      const error = await create(page, '#menu-trigger', { closeOnClick: 'yes' })
      assert.deepEqual(
        { ...error, message: undefined },
        { isYesteryearError: true, name: 'YesteryearError', category: 'invalid-argument', code: 'dropdown-menu/invalid-option', message: undefined },
      )
      assert.ok(error.message.length > 0)
      assert.equal(await html(page), initial, 'a failed call changed the markup')
      assert.equal(await create(page, '#menu-trigger'), null)
      await page.context().close()
    })

    test('realm-iframe: a trigger inside a same-origin iframe opens, navigates, repositions, closes and returns focus in its own document', async () => {
      const frameMenu = `
        <div style="height: 1000px; padding: 8px">
          <div style="height: 170px"></div>
          <button type="button" class="y2-button" data-y2-variant="ghost" popovertarget="frame-menu" aria-haspopup="menu" id="frame-trigger">Sweden</button>
          <div popover class="y2-chrome y2-menu" id="frame-menu" role="menu" tabindex="-1" aria-label="Country">
            <button type="button" class="y2-menu-item" role="menuitem" id="frame-add">Add country…</button>
            <button type="button" class="y2-menu-item" role="menuitem" id="frame-copy">Copy</button>
          </div>
        </div>`
      const page = await openPage(browser, '<iframe id="frame" src="/frame" style="width: 360px; height: 260px; border: 0"></iframe>', { frame: frameMenu })
      await page.waitForFunction(() => document.getElementById('frame')?.contentDocument?.getElementById('frame-trigger') !== null)

      // The controller is created by the parent document on an element of the frame's document.
      const created = await page.evaluate(async () => {
        const { createDropdownMenu, YesteryearError } = await import('/index.js')
        const doc = document.getElementById('frame').contentDocument
        try {
          window.frameHandle = createDropdownMenu(doc.getElementById('frame-trigger'))
          return null
        } catch (error) {
          return { isYesteryearError: error instanceof YesteryearError, category: error.category, code: error.code, message: error.message }
        }
      })
      assert.equal(created, null, 'a same-origin frame element was rejected')

      const frameState = () => page.evaluate(() => {
        const frame = document.getElementById('frame')
        const doc = frame.contentDocument
        const menu = doc.getElementById('frame-menu')
        const trigger = doc.getElementById('frame-trigger')
        const menuTop = menu.style.top === '' ? null : parseFloat(menu.style.top)
        return {
          open: menu.matches(':popover-open'),
          active: doc.activeElement?.id ?? null,
          side: menu.dataset.y2Side ?? null,
          menuTop,
          menuBottom: menuTop === null ? null : menuTop + menu.offsetHeight,
          triggerTop: trigger.getBoundingClientRect().top,
          triggerBottom: trigger.getBoundingClientRect().bottom,
          innerHeight: doc.defaultView.innerHeight,
          scrollY: doc.defaultView.scrollY,
        }
      })

      await page.frameLocator('#frame').locator('#frame-trigger').click()
      let state = await frameState()
      assert.equal(state.open, true, 'the menu did not open')
      assert.equal(state.active, 'frame-add', 'focus did not land on the first item')
      assert.equal(state.side, 'top', 'the menu did not flip against the frame viewport')
      assert.ok(state.menuBottom <= state.triggerTop + 0.5, `the menu bottom ${state.menuBottom} is not above the trigger top ${state.triggerTop}`)
      assert.ok(state.menuBottom <= state.innerHeight - 8 + 0.5, `the menu overflows the frame viewport ${state.innerHeight}`)

      // The active element of the frame's document, not of the parent page, decides the next item.
      await page.keyboard.press('ArrowDown')
      state = await frameState()
      assert.equal(state.active, 'frame-copy', 'the frame document active element was not tracked')

      const before = await frameState()
      await page.evaluate(() => document.getElementById('frame').contentWindow.scrollTo(0, 100))
      await page.waitForTimeout(100)
      const after = await frameState()
      assert.ok(Math.abs(after.triggerTop - before.triggerTop) >= 90, `the trigger moved only ${before.triggerTop - after.triggerTop}px`)
      // The listener of the frame's document repositioned it: without it the menu keeps the top of
      // the unscrolled trigger.
      const adjacent = after.menuBottom <= after.triggerTop + 0.5 || after.menuTop >= after.triggerBottom + 5.5
      assert.ok(adjacent, `after scrolling ${after.scrollY - before.scrollY}px the menu (${after.menuTop}..${after.menuBottom}) is not beside the trigger (${after.triggerTop}..${after.triggerBottom})`)

      await page.keyboard.press('Escape')
      state = await frameState()
      assert.equal(state.open, false, 'Escape did not close the menu')
      assert.equal(state.active, 'frame-trigger', 'focus did not return to the trigger in the frame')
      await page.context().close()
    })

    test('realm-shadow: a trigger inside a shadow root opens, navigates, closes and returns focus in the shadow tree', async () => {
      const page = await openPage(browser, '<div id="host"></div>')
      await page.evaluate(markup => {
        const root = document.getElementById('host').attachShadow({ mode: 'open' })
        root.innerHTML = `<link rel="stylesheet" href="/styles.css">${markup}`
      }, menuMarkup('shadow-menu'))
      const error = await page.evaluate(async () => {
        const { createDropdownMenu, YesteryearError } = await import('/index.js')
        const root = document.getElementById('host').shadowRoot
        try {
          window.shadowHandle = createDropdownMenu(root.getElementById('shadow-menu-trigger'))
          return null
        } catch (error) {
          return { isYesteryearError: error instanceof YesteryearError, category: error.category, code: error.code, message: error.message }
        }
      })
      assert.equal(error, null, 'a shadow root element was rejected')

      const shadowState = () => page.evaluate(() => {
        const root = document.getElementById('host').shadowRoot
        return { open: root.getElementById('shadow-menu').matches(':popover-open'), active: root.activeElement?.id ?? null }
      })
      await page.locator('#shadow-menu-trigger').click()
      let state = await shadowState()
      assert.equal(state.open, true, 'the menu did not open')
      assert.equal(state.active, 'shadow-menu-add', 'focus did not land on the first item')
      // The document's activeElement is the shadow host; the item inside the root is the active one.
      await page.keyboard.press('ArrowDown')
      state = await shadowState()
      assert.equal(state.active, 'shadow-menu-copy', 'the active element inside the shadow root was not tracked')
      await page.keyboard.press('Escape')
      state = await shadowState()
      assert.equal(state.open, false, 'Escape did not close the menu')
      assert.equal(state.active, 'shadow-menu-trigger', 'focus did not return to the trigger in the shadow root')
      await page.context().close()
    })

    test('realm-unsupported: an element from a document without a window is rejected before anything changes', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${menuMarkup('menu')}</div>`)
      const result = await page.evaluate(async () => {
        const { createDropdownMenu, YesteryearError } = await import('/index.js')
        const detached = document.implementation.createHTMLDocument('detached')
        const trigger = detached.createElement('button')
        trigger.setAttribute('type', 'button')
        trigger.setAttribute('aria-haspopup', 'menu')
        trigger.setAttribute('popovertarget', 'menu')
        const before = trigger.outerHTML
        try {
          createDropdownMenu(trigger)
          return { error: null, changed: trigger.outerHTML !== before }
        } catch (error) {
          return {
            isYesteryearError: error instanceof YesteryearError,
            name: error.name,
            category: error.category,
            code: error.code,
            message: error.message,
            changed: trigger.outerHTML !== before,
            marked: Reflect.ownKeys(trigger).length > 0,
          }
        }
      })
      assert.deepEqual(
        { ...result, message: undefined },
        { isYesteryearError: true, name: 'YesteryearError', category: 'invalid-markup', code: 'yesteryear/unsupported-realm', message: undefined, changed: false, marked: false },
      )
      assert.ok(result.message.length > 0)
      await page.context().close()
    })

    test('mutation: items added, removed, relabeled or disabled after creation are read on the next interaction', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${menuMarkup('menu')}</div>`)
      await create(page, '#menu-trigger')
      await page.evaluate(() => {
        const menu = document.getElementById('menu')
        const added = document.createElement('button')
        added.type = 'button'
        added.className = 'y2-menu-item'
        added.setAttribute('role', 'menuitem')
        added.id = 'menu-new'
        added.textContent = 'New'
        menu.append(added)
        document.getElementById('menu-add').remove()
        document.getElementById('menu-copy').textContent = 'Duplicate'
        document.getElementById('menu-cut').setAttribute('aria-disabled', 'true')
      })
      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('ArrowDown')
      assert.equal(await focused(page), 'menu-copy', 'the removed item was still first, or the added one was not read')
      await page.keyboard.press('ArrowDown')
      assert.equal(await focused(page), 'menu-paste', 'the aria-disabled item was not skipped')
      await page.keyboard.press('ArrowDown')
      assert.equal(await focused(page), 'menu-new', 'the added item was not read')
      await page.context().close()
    })
  })
}

test('controller: the controller and positioning modules set no timer', () => {
  for (const file of ['components/dropdown-menu/dropdown-menu.js', 'positioning/positioning.js']) {
    const source = readFileSync(join(DIST, file), 'utf8')
    assert.doesNotMatch(source, /\b(setTimeout|setInterval|requestAnimationFrame|requestIdleCallback)\b/)
  }
})
