// Feature: the native Select. Boundary: the trigger and popup markup, dist/styles.css and
// createSelect from dist/, loaded into a page of a real browser as a consumer loads them,
// and driven with trusted keyboard and pointer input through Playwright. Run `npm run build`
// first; the browsers are Playwright's (`npx playwright install chromium`).
//
// The story play functions in Select.stories.ts emulate input with Testing Library. The
// controller handles every key in script, so the emulated keys reach it, but trusted input checks
// the real gestures and what the browser does around them: the popover's light dismissal, the
// Escape close request, and the click that follows a trigger press. The criteria whose trigger is
// a user gesture, the placement, and the controller's lifecycle are tested here, as
// dropdown-menu.test.mjs does (D-21).
//
// The tests run in Chromium. UI_ENGINES=chromium,firefox,webkit runs them in each listed engine,
// as CI does.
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

const CHEVRON = '<span class="y2-select-icon" aria-hidden="true"><svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6l4 4 4-4"/></svg></span>'
const INDICATOR = '<span class="y2-select-indicator" aria-hidden="true"><svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M3.5 8.5l3 3 6-7"/></svg></span>'
const SWATCH = '<span style="width: 12px; height: 12px; background: #3b82f6; border: 2px solid currentColor"></span>'

// One option of the listbox. The controller owns the roving tabindex, so the markup writes none.
const optionMarkup = (id, value, text, { selected = false, disabled = false, swatch = false } = {}) =>
  `<div class="y2-select-item" role="option" aria-selected="${selected}"${disabled ? ' aria-disabled="true"' : ''} data-y2-value="${value}" id="${id}">${INDICATOR}<div class="y2-select-item-text">${swatch ? SWATCH : ''}${text}</div></div>`

// The country select of the stories: "Last used" above a separator, then the three countries. The
// value span holds `valueText`, which may be the raw value, and the controller writes the label.
const countrySelect = (id, {
  selected = 'SE',
  valueText = 'Sweden',
  label = 'Default country',
  chevron = true,
  triggerStyle = '',
  popupStyle = '',
} = {}) => `
  <div class="y2-select-root" id="${id}-root">
    <label class="y2-label" id="${id}-label">${label}</label>
    <button type="button" class="y2-select-trigger" role="combobox" aria-haspopup="listbox" aria-controls="${id}-list" aria-labelledby="${id}-label" popovertarget="${id}-popup" id="${id}-trigger"${triggerStyle ? ` style="${triggerStyle}"` : ''}><span class="y2-select-value">${valueText}</span>${chevron ? CHEVRON : ''}</button>
    <div popover class="y2-chrome y2-select-popup" id="${id}-popup" role="presentation" tabindex="-1"${popupStyle ? ` style="${popupStyle}"` : ''}>
      <div class="y2-select-list" role="listbox" id="${id}-list" aria-labelledby="${id}-label">${optionMarkup(`${id}-last`, 'last', 'Last used')}<div class="y2-select-separator" role="presentation"></div>${optionMarkup(`${id}-se`, 'SE', 'Sweden', { selected: selected === 'SE' })}${optionMarkup(`${id}-gb`, 'GB', 'United Kingdom', { selected: selected === 'GB' })}${optionMarkup(`${id}-fi`, 'FI', 'Finland', { selected: selected === 'FI' })}</div>
    </div>
  </div>`

// A select whose options carry a color swatch and text, and whose trigger shows a swatch only.
const swatchSelect = id => `
  <div class="y2-select-root" id="${id}-root">
    <button type="button" class="y2-select-trigger" role="combobox" aria-haspopup="listbox" aria-controls="${id}-list" aria-label="Area color" popovertarget="${id}-popup" id="${id}-trigger"><span style="width: 14px; height: 14px; background: #3b82f6; border: 2px solid currentColor"></span></button>
    <div popover class="y2-chrome y2-select-popup" id="${id}-popup" role="presentation" tabindex="-1">
      <div class="y2-select-list" role="listbox" id="${id}-list" aria-label="Area color">${optionMarkup(`${id}-red`, 'red', 'Red', { swatch: true })}${optionMarkup(`${id}-blue`, 'blue', 'Blue', { selected: true, swatch: true })}</div>
    </div>
  </div>`

// A select with a disabled option: it takes the highlight, and nothing selects it.
const disabledSelect = id => `
  <div class="y2-select-root" id="${id}-root">
    <button type="button" class="y2-select-trigger" role="combobox" aria-haspopup="listbox" aria-controls="${id}-list" aria-label="Country" popovertarget="${id}-popup" id="${id}-trigger"><span class="y2-select-value">United Kingdom</span>${CHEVRON}</button>
    <div popover class="y2-chrome y2-select-popup" id="${id}-popup" role="presentation" tabindex="-1">
      <div class="y2-select-list" role="listbox" id="${id}-list" aria-label="Country">${optionMarkup(`${id}-gb`, 'GB', 'United Kingdom', { selected: true })}${optionMarkup(`${id}-se`, 'SE', 'Sweden', { disabled: true })}${optionMarkup(`${id}-fi`, 'FI', 'Finland')}</div>
    </div>
  </div>`

// The markup of the wrong-markup cases.
const brokenTriggers = `
  <div id="not-a-button" class="y2-select-trigger">not a trigger</div>
  <button type="button" class="y2-select-trigger" id="no-haspopup">Sweden</button>
  <button type="button" class="y2-select-trigger" id="wrong-haspopup" aria-haspopup="menu" popovertarget="popup">Sweden</button>
  <button type="button" class="y2-select-trigger" id="no-target" aria-haspopup="listbox">Sweden</button>
  <button type="button" class="y2-select-trigger" id="missing-target" aria-haspopup="listbox" popovertarget="missing">Sweden</button>
  <button type="button" class="y2-select-trigger" id="plain-target" aria-haspopup="listbox" popovertarget="plain">Sweden</button>
  <div id="plain">not a popover</div>
  <button type="button" class="y2-select-trigger" id="plain-with-listbox" aria-haspopup="listbox" popovertarget="plainlist">Sweden</button>
  <div id="plainlist" class="y2-chrome y2-select-popup" role="presentation" tabindex="-1"><div class="y2-select-list" role="listbox" id="plainlist-list">${optionMarkup('plain-opt', 'SE', 'Sweden', { selected: true })}</div></div>
  <button type="button" class="y2-select-trigger" id="no-options" aria-haspopup="listbox" popovertarget="empty-popup">Sweden</button>
  <div popover class="y2-chrome y2-select-popup" id="empty-popup" role="presentation" tabindex="-1"><div class="y2-select-list" role="listbox" id="empty-list"></div></div>
  <button type="button" class="y2-select-trigger" id="bare-popup" aria-haspopup="listbox" popovertarget="bare">Sweden</button>
  <div popover class="y2-chrome y2-select-popup" id="bare" role="presentation" tabindex="-1"></div>
  <button type="button" class="y2-select-trigger" id="no-value" aria-haspopup="listbox" popovertarget="no-value-popup">Sweden</button>
  <div popover class="y2-chrome y2-select-popup" id="no-value-popup" role="presentation" tabindex="-1"><div class="y2-select-list" role="listbox" id="no-value-list">${optionMarkup('no-value-option', '', 'Sweden')}</div></div>
  <button type="button" class="y2-select-trigger" id="dup-value" aria-haspopup="listbox" popovertarget="dup-popup">Sweden</button>
  <div popover class="y2-chrome y2-select-popup" id="dup-popup" role="presentation" tabindex="-1"><div class="y2-select-list" role="listbox" id="dup-list">${optionMarkup('dup-a', 'SE', 'Sweden', { selected: true })}${optionMarkup('dup-b', 'SE', 'Sverige')}</div></div>
  <button type="button" class="y2-select-trigger" id="bad-selected" aria-haspopup="listbox" popovertarget="bad-popup">Sweden</button>
  <div popover class="y2-chrome y2-select-popup" id="bad-popup" role="presentation" tabindex="-1"><div class="y2-select-list" role="listbox" id="bad-list">${optionMarkup('bad-option', 'SE', 'Sweden', { selected: true })}<div role="option" aria-selected="maybe" data-y2-value="GB">United Kingdom</div></div></div>
  <button type="button" class="y2-select-trigger" id="two-selected" aria-haspopup="listbox" popovertarget="two-popup">Sweden</button>
  <div popover class="y2-chrome y2-select-popup" id="two-popup" role="presentation" tabindex="-1"><div class="y2-select-list" role="listbox" id="two-list">${optionMarkup('two-a', 'SE', 'Sweden', { selected: true })}${optionMarkup('two-b', 'GB', 'United Kingdom', { selected: true })}</div></div>
  ${countrySelect('menu')}`

const outsideButton = '<button type="button" class="y2-button" id="outside">Outside</button>'

const pageHtml = (body, { viewport } = {}) => `<!doctype html>
<html lang="en" data-palette="teal" data-mode="light">
<head>
  <meta charset="utf-8">
  <title>Select</title>
  <link rel="stylesheet" href="/styles.css">
  <script>
    // What the boundary shows: the change events with their event properties, the option clicks,
    // and the default-prevented state of each Escape keydown as the page sees it after dispatch.
    window.changes = []
    document.addEventListener('y2:select-change', event => {
      window.changes.push({ value: event.detail.value, bubbles: event.bubbles, cancelable: event.cancelable, composed: event.composed })
      window.changeTargets.push(event.target.id)
    })
    window.changeTargets = []
    window.optionClicks = 0
    document.addEventListener('click', event => {
      if (event.target.closest?.('[role="option"]')) window.optionClicks++
    })
    window.outsideClicks = 0
    document.addEventListener('DOMContentLoaded', () => {
      document.getElementById('outside')?.addEventListener('click', () => window.outsideClicks++)
    })
    window.escapeDefaultPrevented = null
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') window.escapeDefaultPrevented = event.defaultPrevented
    })
    window.outsidePointerCancelled = null
    document.addEventListener('pointerdown', event => {
      if (event.target?.id === 'outside') window.outsidePointerCancelled = event.defaultPrevented
    })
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

const destroy = (page, selector) => page.evaluate(selector => window.handles[selector].destroy(), selector)

const handleValue = (page, selector) => page.evaluate(selector => window.handles[selector].value, selector)

const isOpen = (page, id) => page.evaluate(id => document.getElementById(id).matches(':popover-open'), id)

// Waits until the popup has had a chance to reach `expected`, then returns the state it reached.
// Two seconds, because five sibling sessions share this machine.
async function settledOpen(page, id, expected) {
  await page.waitForFunction(([id, open]) => document.getElementById(id).matches(':popover-open') === open, [id, expected], { timeout: 2000 })
    .catch(() => {})
  return isOpen(page, id)
}

// The id of the focused element, or its text if it has no id.
const focused = page => page.evaluate(() => document.activeElement.id || document.activeElement.textContent.trim())

const changes = page => page.evaluate(() => window.changes)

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

// Waits until the open popup's entry transition has ended, so that a rect is the laid-out box and
// not the scaled one the @starting-style transition runs.
const settle = page => page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {}))))

// The serialized document: attributes and styles a controller adds show here.
const html = page => page.evaluate(() => document.documentElement.outerHTML)

// The event types of the listeners on each target, read through the Chrome DevTools Protocol.
// Chromium only; elsewhere null.
const listeners = (page, expressions) => listenerSnapshot(page, expressions)

const listenerTargets = (trigger, popup) => [
  'window',
  'document',
  `document.getElementById('${trigger}')`,
  `document.getElementById('${popup}')`,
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

    test('shows-label: the trigger shows the selected option\u2019s label, not its raw value', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${countrySelect('menu', { valueText: 'SE' })}</div>`)
      await create(page, '#menu-trigger')
      const trigger = page.getByRole('combobox', { name: 'Default country' })
      assert.equal(await trigger.textContent(), 'Sweden', 'the trigger shows the raw value')
      assert.equal(await handleValue(page, '#menu-trigger'), 'SE')
      await page.context().close()
    })

    test('select-closes: choosing "United Kingdom" closes the listbox, shows its label and emits one change event with GB', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${countrySelect('menu')}</div>`)
      await create(page, '#menu-trigger')
      const trigger = page.getByRole('combobox', { name: 'Default country' })
      await trigger.click()
      assert.equal(await settledOpen(page, 'menu-popup', true), true)

      await page.getByRole('option', { name: 'United Kingdom' }).click()
      assert.equal(await page.evaluate(() => window.optionClicks), 1, 'the option click did not reach the option')
      assert.equal(await settledOpen(page, 'menu-popup', false), false, 'the listbox did not close')
      assert.equal(await focused(page), 'menu-trigger', 'focus did not return to the trigger')
      assert.equal(await trigger.textContent(), 'United Kingdom', 'the trigger does not show the new label')
      assert.deepEqual(await changes(page), [
        { value: 'GB', bubbles: true, cancelable: false, composed: false },
      ], 'the change event is not one y2:select-change with GB')
      assert.deepEqual(await page.evaluate(() => window.changeTargets), ['menu-trigger'], 'the change event did not dispatch on the trigger')
      assert.equal(await handleValue(page, '#menu-trigger'), 'GB')

      // Choosing the selected option applies no new state and dispatches nothing.
      await trigger.click()
      assert.equal(await settledOpen(page, 'menu-popup', true), true)
      await page.getByRole('option', { name: 'United Kingdom' }).click()
      assert.equal(await settledOpen(page, 'menu-popup', false), false)
      assert.deepEqual(await changes(page), [{ value: 'GB', bubbles: true, cancelable: false, composed: false }], 're-choosing the selected option dispatched a change event')
      await page.context().close()
    })

    test('no-chevron: the no-chevron trigger has no chevron and still selects', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${swatchSelect('color')}</div>`)
      await create(page, '#color-trigger')
      const trigger = page.getByRole('combobox', { name: 'Area color' })
      assert.equal(await page.evaluate(() => document.getElementById('color-trigger').querySelectorAll('svg').length), 0, 'the trigger holds a chevron')

      await trigger.click()
      assert.equal(await settledOpen(page, 'color-popup', true), true)
      await page.getByRole('option', { name: 'Red' }).click()
      assert.equal(await settledOpen(page, 'color-popup', false), false)
      assert.equal(await handleValue(page, '#color-trigger'), 'red')
      assert.deepEqual(await changes(page), [{ value: 'red', bubbles: true, cancelable: false, composed: false }])
      await page.context().close()
    })

    test('rich-options: an option with a swatch and text is named by its text', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${swatchSelect('color')}</div>`)
      await create(page, '#color-trigger')
      const trigger = page.getByRole('combobox', { name: 'Area color' })
      await trigger.click()
      assert.equal(await settledOpen(page, 'color-popup', true), true)
      // The role query resolves only through the accessible name, so it asserts the name is the
      // text and not the swatch or the markup around it.
      const red = page.getByRole('option', { name: 'Red', exact: true })
      await red.waitFor()
      assert.equal(await red.getAttribute('data-y2-value'), 'red')
      await red.click()
      assert.equal(await settledOpen(page, 'color-popup', false), false)
      assert.equal(await handleValue(page, '#color-trigger'), 'red')
      await page.context().close()
    })

    test('keyboard-open: Enter, Space, ArrowDown and Alt+ArrowDown open with focus on the selected option, and the popup when nothing is selected', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${countrySelect('menu')}${countrySelect('empty', { selected: null, valueText: 'Choose a country', label: 'Empty country' })}</div>`)
      await create(page, '#menu-trigger')
      await create(page, '#empty-trigger')

      for (const key of ['Enter', ' ', 'ArrowDown', 'Alt+ArrowDown']) {
        await page.evaluate(() => document.getElementById('menu-trigger').focus())
        await page.keyboard.press(key)
        assert.equal(await settledOpen(page, 'menu-popup', true), true, `opening with ${key}`)
        assert.equal(await focused(page), 'menu-se', `focus after opening with ${key}`)
        await page.keyboard.press('Escape')
        assert.equal(await settledOpen(page, 'menu-popup', false), false, `closing after ${key}`)
      }

      // With nothing selected, opening puts the focus on the popup, as the legacy markup does.
      await page.evaluate(() => document.getElementById('empty-trigger').focus())
      await page.keyboard.press('ArrowDown')
      assert.equal(await settledOpen(page, 'empty-popup', true), true)
      assert.equal(await focused(page), 'empty-popup', 'focus after opening with nothing selected')
      assert.equal(await handleValue(page, '#empty-trigger'), null)
      await page.context().close()
    })

    test('keyboard-navigate: the arrows wrap, Home and End jump, typeahead moves, and the highlighted option has DOM focus', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${countrySelect('menu')}</div>`)
      await create(page, '#menu-trigger')
      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('ArrowDown')
      assert.equal(await focused(page), 'menu-se', 'the selected option')

      for (const expected of ['menu-gb', 'menu-fi', 'menu-last']) {
        await page.keyboard.press('ArrowDown')
        assert.equal(await focused(page), expected, 'after ArrowDown')
      }

      // ArrowUp wraps to the last option.
      await page.keyboard.press('ArrowUp')
      assert.equal(await focused(page), 'menu-fi', 'after ArrowUp from the first option')

      await page.keyboard.press('Home')
      assert.equal(await focused(page), 'menu-last', 'after Home')
      await page.keyboard.press('End')
      assert.equal(await focused(page), 'menu-fi', 'after End')

      // The typeahead moves to the next option whose text starts with the letter and wraps.
      await page.keyboard.press('l')
      assert.equal(await focused(page), 'menu-last', 'after l')
      await page.keyboard.press('u')
      assert.equal(await focused(page), 'menu-gb', 'after u')
      await page.keyboard.press('s')
      assert.equal(await focused(page), 'menu-se', 'after s, wrapping past Finland and Last used')

      // A letter that matches no option leaves the focus where it is.
      await page.keyboard.press('z')
      assert.equal(await focused(page), 'menu-se', 'after z')

      // The highlight of D-13 is the `:focus` style; the probe reads the token off a styled
      // element, as the computed background serializes its colors.
      const highlight = await page.evaluate(() => {
        const probe = document.createElement('span')
        probe.style.display = 'none'
        probe.style.backgroundColor = 'var(--y2-color-highlight)'
        document.body.append(probe)
        const value = getComputedStyle(probe).backgroundColor
        probe.remove()
        return value
      })
      assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('menu-se')).backgroundColor), highlight, 'the highlighted option carries no highlight')
      assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('menu-gb')).backgroundColor), 'rgba(0, 0, 0, 0)', 'an unfocused option carries the highlight')
      await page.context().close()
    })

    test('keyboard-select: Enter and Space select the focused option; a disabled option takes the highlight and nothing else', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${countrySelect('menu')}${disabledSelect('mixed')}</div>`)
      await create(page, '#menu-trigger')
      await create(page, '#mixed-trigger')

      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('ArrowDown')
      assert.equal(await focused(page), 'menu-gb')
      await page.keyboard.press('Enter')
      assert.equal(await settledOpen(page, 'menu-popup', false), false, 'Enter did not close the listbox')
      assert.equal(await handleValue(page, '#menu-trigger'), 'GB')
      assert.equal(await focused(page), 'menu-trigger', 'focus did not return to the trigger')
      assert.deepEqual(await changes(page), [{ value: 'GB', bubbles: true, cancelable: false, composed: false }])

      await page.getByRole('combobox', { name: 'Default country' }).click()
      assert.equal(await settledOpen(page, 'menu-popup', true), true)
      await page.keyboard.press('End')
      await page.keyboard.press(' ')
      assert.equal(await settledOpen(page, 'menu-popup', false), false, 'Space did not close the listbox')
      assert.equal(await handleValue(page, '#menu-trigger'), 'FI')
      assert.equal((await changes(page)).length, 2, 'Space dispatched a second change event')

      // The disabled option takes the highlight, and Enter and a click select nothing on it.
      await page.evaluate(() => document.getElementById('mixed-trigger').focus())
      await page.keyboard.press('ArrowDown')
      assert.equal(await focused(page), 'mixed-gb', 'the selected option')
      await page.keyboard.press('ArrowDown')
      assert.equal(await focused(page), 'mixed-se', 'the disabled option is not skipped')
      await page.keyboard.press('Enter')
      assert.equal(await settledOpen(page, 'mixed-popup', true), true, 'Enter on the disabled option closed the listbox')
      assert.equal(await handleValue(page, '#mixed-trigger'), 'GB', 'Enter on the disabled option changed the value')
      assert.equal((await changes(page)).length, 2, 'Enter on the disabled option dispatched a change event')
      await page.locator('#mixed-root').getByRole('option', { name: 'Sweden' }).click({ force: true })
      assert.equal(await settledOpen(page, 'mixed-popup', true), true, 'a click on the disabled option closed the listbox')
      assert.equal(await handleValue(page, '#mixed-trigger'), 'GB', 'a click on the disabled option changed the value')
      await page.context().close()
    })

    test('dismiss-escape: Escape closes without changing the value, cancels the keydown, and returns focus', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${countrySelect('menu')}</div>`)
      await create(page, '#menu-trigger')
      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('ArrowDown')
      assert.equal(await settledOpen(page, 'menu-popup', true), true)
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('ArrowDown')
      assert.equal(await focused(page), 'menu-fi')

      await page.keyboard.press('Escape')
      assert.equal(await settledOpen(page, 'menu-popup', false), false)
      assert.equal(await focused(page), 'menu-trigger', 'focus did not return to the trigger')
      await page.waitForFunction(() => window.escapeDefaultPrevented !== null, null, { timeout: 1000 })
      assert.equal(await page.evaluate(() => window.escapeDefaultPrevented), true, 'the Escape keydown was not cancelled')
      assert.equal(await handleValue(page, '#menu-trigger'), 'SE', 'Escape changed the value')
      assert.deepEqual(await changes(page), [], 'Escape dispatched a change event')
      assert.equal(await page.getByRole('combobox', { name: 'Default country' }).textContent(), 'Sweden', 'Escape changed the label')
      await page.context().close()
    })

    test('dismiss-outside: an outside press closes without change and returns focus, and its click reaches the element outside', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${outsideButton}${countrySelect('menu')}</div>`)
      await create(page, '#menu-trigger')
      await page.getByRole('combobox', { name: 'Default country' }).click()
      assert.equal(await settledOpen(page, 'menu-popup', true), true)

      await page.getByRole('button', { name: 'Outside' }).click()
      assert.equal(await settledOpen(page, 'menu-popup', false), false, 'the outside press did not close the listbox')
      assert.equal(await focused(page), 'menu-trigger', 'focus did not return to the trigger')
      assert.equal(await page.evaluate(() => window.outsideClicks), 1, 'the outside press did not reach the outside button')
      assert.equal(await page.evaluate(() => window.outsidePointerCancelled), true, 'the controller did not cancel the outside press')
      assert.deepEqual(await changes(page), [], 'an outside press dispatched a change event')
      await page.context().close()
    })

    test('trigger-state: the trigger keeps aria-haspopup="listbox" and the controller writes aria-expanded', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${countrySelect('menu')}</div>`)
      await create(page, '#menu-trigger')
      const state = () => page.evaluate(() => {
        const trigger = document.getElementById('menu-trigger')
        return { haspopup: trigger.getAttribute('aria-haspopup'), expanded: trigger.getAttribute('aria-expanded') }
      })
      assert.deepEqual(await state(), { haspopup: 'listbox', expanded: 'false' })

      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('Enter')
      assert.equal(await settledOpen(page, 'menu-popup', true), true)
      assert.deepEqual(await state(), { haspopup: 'listbox', expanded: 'true' })

      await page.keyboard.press('Escape')
      assert.equal(await settledOpen(page, 'menu-popup', false), false)
      assert.deepEqual(await state(), { haspopup: 'listbox', expanded: 'false' })
      await page.context().close()
    })

    test('the open trigger closes on a press, and a closed one opens', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${countrySelect('menu')}</div>`)
      await create(page, '#menu-trigger')
      const trigger = page.getByRole('combobox', { name: 'Default country' })
      await trigger.click()
      assert.equal(await settledOpen(page, 'menu-popup', true), true)
      await trigger.click()
      assert.equal(await settledOpen(page, 'menu-popup', false), false, 'the press on the open trigger reopened the listbox')
      await trigger.click()
      assert.equal(await settledOpen(page, 'menu-popup', true), true)
      await page.context().close()
    })

    test('hover: hovering an option focuses it', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${countrySelect('menu')}</div>`)
      await create(page, '#menu-trigger')
      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('ArrowDown')
      assert.equal(await focused(page), 'menu-se')

      await page.getByRole('option', { name: 'Finland' }).hover()
      assert.equal(await focused(page), 'menu-fi', 'hovering Finland did not focus it')
      await page.context().close()
    })

    test('styles: the disabled option renders at half opacity, and the indicator shows only in the selected option', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${disabledSelect('mixed')}</div>`)
      await create(page, '#mixed-trigger')
      await page.getByRole('combobox', { name: 'Country' }).click()
      assert.equal(await settledOpen(page, 'mixed-popup', true), true)
      assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('mixed-se')).opacity), '0.5', 'the disabled option is not at half opacity')
      assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#mixed-gb .y2-select-indicator')).display), 'flex', 'the selected option\u2019s indicator is hidden')
      assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#mixed-fi .y2-select-indicator')).display), 'none', 'an unselected option shows the indicator')

      await page.locator('#mixed-root').getByRole('option', { name: 'Finland' }).click()
      assert.equal(await settledOpen(page, 'mixed-popup', false), false)
      assert.equal(await handleValue(page, '#mixed-trigger'), 'FI')
      await page.context().close()
    })

    test('placement: the listbox opens below, start-aligned, 6 px away, at least the trigger\u2019s width', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${countrySelect('menu')}</div>`)
      await create(page, '#menu-trigger')
      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('Enter')
      assert.equal(await settledOpen(page, 'menu-popup', true), true)
      await settle(page)

      const popup = await geometry(page, '#menu-popup')
      const trigger = await geometry(page, '#menu-trigger')
      assert.ok(Math.abs(popup.top - (trigger.bottom + 6)) <= 1, `the listbox sits ${popup.top - trigger.bottom}px under the trigger`)
      assert.ok(Math.abs(popup.left - trigger.left) <= 1, `the listbox is ${popup.left - trigger.left}px off the trigger's left edge`)
      assert.ok(popup.width >= trigger.width - 0.5, `the listbox is ${trigger.width - popup.width}px narrower than the trigger`)
      assert.equal(popup.side, 'bottom')
      assert.equal(popup.align, 'start')
      assert.equal(popup.origin, 'top left', 'the transform origin is not the trigger-facing corner')
      assert.ok(Math.abs(parseFloat(popup.anchorWidth) - trigger.width) <= 1, `--anchor-width is ${popup.anchorWidth}`)
      await page.context().close()
    })

    test('placement-end: with align="end" the listbox is at least the trigger\u2019s width and aligned to its end', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${countrySelect('menu', { triggerStyle: 'width: 320px' })}</div>`)
      await create(page, '#menu-trigger', { placement: 'bottom-end' })
      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('Enter')
      assert.equal(await settledOpen(page, 'menu-popup', true), true)
      await settle(page)

      const popup = await geometry(page, '#menu-popup')
      const trigger = await geometry(page, '#menu-trigger')
      assert.ok(Math.abs(popup.right - trigger.right) <= 1, `the listbox is ${popup.right - trigger.right}px off the trigger's right edge`)
      assert.ok(Math.abs(popup.top - (trigger.bottom + 6)) <= 1, `the listbox sits ${popup.top - trigger.bottom}px under the trigger`)
      assert.ok(popup.width >= trigger.width - 0.5, `the listbox is ${trigger.width - popup.width}px narrower than the trigger`)
      assert.equal(popup.align, 'end')
      assert.equal(popup.origin, 'top right', 'the transform origin is not the trigger-facing corner')
      await page.context().close()
    })

    test('controller: two selects with different values and placements keep their own state [LIB-13]', async () => {
      const page = await openPage(browser, `
        <div style="margin: 260px 0 0 24px">${countrySelect('bottom-menu')}</div>
        <div style="margin: 8px 0 0 24px">${countrySelect('end-menu', { selected: 'FI', valueText: 'Finland', label: 'End country', triggerStyle: 'width: 320px' })}</div>`)
      await create(page, '#bottom-menu-trigger')
      await create(page, '#end-menu-trigger', { placement: 'bottom-end', sideOffset: 12 })

      const bottomTrigger = page.getByRole('combobox', { name: 'Default country' })
      const endTrigger = page.getByRole('combobox', { name: 'End country' })
      assert.equal(await handleValue(page, '#bottom-menu-trigger'), 'SE')
      assert.equal(await handleValue(page, '#end-menu-trigger'), 'FI')

      await bottomTrigger.click()
      assert.equal(await settledOpen(page, 'bottom-menu-popup', true), true)
      await settle(page)
      assert.equal(await settledOpen(page, 'end-menu-popup', false), false, 'the other listbox is open')
      let popup = await geometry(page, '#bottom-menu-popup')
      let trigger = await geometry(page, '#bottom-menu-trigger')
      assert.equal(popup.side, 'bottom')
      assert.equal(popup.align, 'start')
      assert.ok(Math.abs(popup.top - (trigger.bottom + 6)) <= 1, `the default listbox sits ${popup.top - trigger.bottom}px under its trigger`)
      assert.ok(Math.abs(popup.left - trigger.left) <= 1, 'the default listbox is not start-aligned')

      await page.keyboard.press('Escape')
      assert.equal(await settledOpen(page, 'bottom-menu-popup', false), false)
      await endTrigger.click()
      assert.equal(await settledOpen(page, 'end-menu-popup', true), true)
      await settle(page)
      assert.equal(await settledOpen(page, 'bottom-menu-popup', false), false, 'the first listbox reopened')
      popup = await geometry(page, '#end-menu-popup')
      trigger = await geometry(page, '#end-menu-trigger')
      assert.equal(popup.align, 'end')
      assert.ok(Math.abs(popup.top - (trigger.bottom + 12)) <= 1, `the configured listbox is ${popup.top - trigger.bottom - 12}px off its 12px offset`)
      assert.ok(Math.abs(popup.right - trigger.right) <= 1, 'the configured listbox is not end-aligned')

      await page.locator('#end-menu-root').getByRole('option', { name: 'Sweden' }).click()
      assert.equal(await handleValue(page, '#end-menu-trigger'), 'SE')
      assert.equal(await handleValue(page, '#bottom-menu-trigger'), 'SE')
      assert.equal(await page.getByRole('combobox', { name: 'End country' }).textContent(), 'Sweden')
      await page.context().close()
    })

    test('controller: a second createSelect raises invalid-state, and the first keeps control', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${countrySelect('menu')}</div>`)
      await create(page, '#menu-trigger')
      const once = await listeners(page, listenerTargets('menu-trigger', 'menu-popup'))

      const error = await create(page, '#menu-trigger', {})
      assert.deepEqual(
        { ...error, message: undefined },
        { isYesteryearError: true, name: 'YesteryearError', category: 'invalid-state', code: 'select/already-enhanced', message: undefined },
      )
      assert.ok(error.message.length > 0)
      assert.deepEqual(await listeners(page, listenerTargets('menu-trigger', 'menu-popup')), once)

      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('Enter')
      assert.equal(await settledOpen(page, 'menu-popup', true), true)
      await page.context().close()
    })

    test('controller: wrong markup or options raise an error and change nothing', async () => {
      const page = await openPage(browser, brokenTriggers)
      const initial = await html(page)
      const initialListeners = await listeners(page, listenerTargets('menu-trigger', 'menu-popup'))

      const cases = [
        [null, undefined, 'select/not-a-button'],
        ['#not-a-button', undefined, 'select/not-a-button'],
        ['#no-haspopup', undefined, 'select/not-a-trigger'],
        ['#wrong-haspopup', undefined, 'select/not-a-trigger'],
        ['#no-target', undefined, 'select/no-listbox'],
        ['#missing-target', undefined, 'select/no-listbox'],
        ['#plain-target', undefined, 'select/no-listbox'],
        ['#plain-with-listbox', undefined, 'select/no-listbox'],
        ['#no-options', undefined, 'select/without-option'],
        ['#bare-popup', undefined, 'select/no-listbox'],
        ['#no-value', undefined, 'select/invalid-value'],
        ['#dup-value', undefined, 'select/duplicate-value'],
        ['#bad-selected', undefined, 'select/invalid-selected'],
        ['#two-selected', undefined, 'select/invalid-selected'],
        ['#menu-trigger', 'yes', 'select/invalid-option'],
        ['#menu-trigger', null, 'select/invalid-option'],
        ['#menu-trigger', { placement: 'left' }, 'select/invalid-option'],
        ['#menu-trigger', { sideOffset: -1 }, 'select/invalid-option'],
        ['#menu-trigger', { sideOffset: '6' }, 'select/invalid-option'],
      ]
      for (const [selector, options, code] of cases) {
        const error = await create(page, selector, options)
        assert.deepEqual(
          { ...error, message: undefined },
          { isYesteryearError: true, name: 'YesteryearError', category: code === 'select/invalid-option' ? 'invalid-argument' : 'invalid-markup', code, message: undefined },
          `createSelect(${JSON.stringify(selector)}, ${JSON.stringify(options)})`,
        )
        assert.ok(error.message.length > 0)
      }
      assert.equal(await html(page), initial, 'a failed call changed the markup')
      assert.deepEqual(await listeners(page, listenerTargets('menu-trigger', 'menu-popup')), initialListeners)

      // None of the failed calls marked the trigger as enhanced.
      assert.equal(await create(page, '#menu-trigger'), null)
      await page.context().close()
    })

    test('controller: destroy() removes listeners, added attributes, the roving tabindex and the positioning writes, and re-enhancement works', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${countrySelect('menu')}</div>`)
      const initial = await html(page)
      // One open and close through popovertarget warms up the window listeners Playwright adds on
      // its first action, so that the baseline below holds only the controller's listeners.
      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('Enter')
      assert.equal(await settledOpen(page, 'menu-popup', true), true)
      await page.keyboard.press('Escape')
      assert.equal(await settledOpen(page, 'menu-popup', false), false)
      const initialListeners = await listeners(page, listenerTargets('menu-trigger', 'menu-popup'))

      await create(page, '#menu-trigger')
      await page.keyboard.press('Enter')
      assert.equal(await settledOpen(page, 'menu-popup', true), true)
      const enhanced = await html(page)
      assert.notEqual(enhanced, initial, 'the controller added nothing while it lived')

      await destroy(page, '#menu-trigger')
      assert.equal(await settledOpen(page, 'menu-popup', false), false, 'destroy() left the listbox open')
      assert.deepEqual(await listeners(page, listenerTargets('menu-trigger', 'menu-popup')), initialListeners)
      assert.equal(await html(page), initial, 'destroy() left an added attribute, a tabindex or a positioning write')
      assert.equal(await page.evaluate(() => Object.getOwnPropertySymbols(document.getElementById('menu-trigger')).length), 0)
      assert.equal(await page.evaluate(() => Object.getOwnPropertySymbols(document.getElementById('menu-popup')).length), 0)

      // A second destroy() does nothing, and destroy() leaves the markup clean for a new controller.
      await destroy(page, '#menu-trigger')
      assert.equal(await html(page), initial)
      await create(page, '#menu-trigger')
      await page.evaluate(() => document.getElementById('menu-trigger').focus())
      await page.keyboard.press('Enter')
      assert.equal(await settledOpen(page, 'menu-popup', true), true)

      // After destroy(), `value` raises invalid-state select/destroyed.
      await destroy(page, '#menu-trigger')
      const error = await page.evaluate(selector => {
        try {
          void window.handles[selector].value
          return null
        } catch (caught) {
          return { category: caught.category, code: caught.code }
        }
      }, '#menu-trigger')
      assert.deepEqual(error, { category: 'invalid-state', code: 'select/destroyed' })
      await page.context().close()
    })

    test('controller: importing the entry enhances nothing and adds no listener', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${countrySelect('menu')}</div>`)
      const initial = await listeners(page, listenerTargets('menu-trigger', 'menu-popup'))
      await page.evaluate(() => import('/index.js').then(() => undefined))
      assert.deepEqual(await listeners(page, listenerTargets('menu-trigger', 'menu-popup')), initial)
      await page.context().close()
    })

    test('without the controller, popovertarget opens the listbox, Escape closes it uncancelled, and an option click does not select', async () => {
      const page = await openPage(browser, `<div style="padding: 300px 0 0 24px">${countrySelect('menu')}</div>`)
      await page.getByRole('combobox', { name: 'Default country' }).click()
      assert.equal(await settledOpen(page, 'menu-popup', true), true, 'popovertarget did not open the listbox')
      await page.getByRole('option', { name: 'United Kingdom' }).click()
      assert.equal(await page.evaluate(() => window.optionClicks), 1, 'the click did not reach the option')
      assert.equal(await settledOpen(page, 'menu-popup', true), true, 'the option closed the listbox without the controller')
      assert.equal(await page.evaluate(() => document.getElementById('menu-gb').getAttribute('aria-selected')), 'false', 'the option selected itself without the controller')
      await page.keyboard.press('Escape')
      assert.equal(await settledOpen(page, 'menu-popup', false), false, 'the browser did not close the listbox on Escape')
      await page.waitForFunction(() => window.escapeDefaultPrevented !== null, null, { timeout: 1000 })
      assert.equal(await page.evaluate(() => window.escapeDefaultPrevented), false, 'the Escape keydown was cancelled without the controller')
      await page.context().close()
    })

    test('placeholder: nothing selected keeps the muted value color, and selecting fills the value', async () => {
      const page = await openPage(browser, `<div style="padding: 24px 0 0 24px">${countrySelect('menu', { selected: null, valueText: 'Choose a country' })}</div>`)
      await create(page, '#menu-trigger')
      assert.equal(await handleValue(page, '#menu-trigger'), null)
      const color = () => page.evaluate(() => getComputedStyle(document.querySelector('#menu-trigger .y2-select-value')).color)
      // The muted color, read off a styled probe, as the computed style serializes it.
      const muted = await page.evaluate(() => {
        const probe = document.createElement('span')
        probe.style.display = 'none'
        probe.style.color = 'var(--y2-color-text-muted)'
        document.body.append(probe)
        const value = getComputedStyle(probe).color
        probe.remove()
        return value
      })
      assert.equal(await color(), muted, 'the placeholder value is not muted')

      await page.getByRole('combobox', { name: 'Default country' }).click()
      assert.equal(await settledOpen(page, 'menu-popup', true), true)
      await page.getByRole('option', { name: 'Sweden' }).click()
      assert.equal(await settledOpen(page, 'menu-popup', false), false)
      assert.equal(await handleValue(page, '#menu-trigger'), 'SE')
      assert.notEqual(await color(), muted, 'the selected value stayed muted')
      assert.equal(await page.getByRole('combobox', { name: 'Default country' }).textContent(), 'Sweden')
      await page.context().close()
    })

    test('native-tier-styled: a select.y2-select renders with the trigger styles without JavaScript', async () => {
      const page = await openPage(browser, `<div style="padding: 24px"><select class="y2-select" aria-label="Country"><option value="">Choose a country</option><option value="SE" selected>Sweden</option></select></div>`)
      const height = await page.evaluate(() => getComputedStyle(document.querySelector('select.y2-select')).height)
      const radius = await page.evaluate(() => getComputedStyle(document.querySelector('select.y2-select')).borderRadius)
      assert.equal(height, '32px', 'the native select is not the trigger height')
      assert.equal(radius, '4px', 'the native select is not the trigger radius')
      await page.context().close()
    })

    test('custom-form-value: a custom select with a name submits its value, and reset restores it', async () => {
      const page = await openPage(browser, `<div style="padding: 24px"><form id="country-form">${countrySelect('form').replace('id="form-trigger"', 'name="country" id="form-trigger"')}<button type="submit">Submit</button><button type="reset">Reset</button></form></div>`)
      await create(page, '#form-trigger')
      await page.evaluate(() => {
        window.submitted = null
        document.getElementById('country-form').addEventListener('submit', event => {
          event.preventDefault()
          window.submitted = new FormData(event.target).get('country')
        })
      })
      await page.evaluate(() => document.getElementById('country-form').requestSubmit())
      assert.equal(await page.evaluate(() => window.submitted), 'SE', 'the initial value is not submitted')

      await page.getByRole('combobox', { name: 'Default country' }).click()
      assert.equal(await settledOpen(page, 'form-popup', true), true)
      await page.getByRole('option', { name: 'United Kingdom' }).click()
      assert.equal(await settledOpen(page, 'form-popup', false), false)
      await page.evaluate(() => document.getElementById('country-form').requestSubmit())
      assert.equal(await page.evaluate(() => window.submitted), 'GB', 'the selected value is not submitted')

      await page.evaluate(() => document.getElementById('country-form').reset())
      await page.waitForTimeout(50)
      assert.equal(await page.getByRole('combobox', { name: 'Default country' }).textContent(), 'Sweden', 'the trigger does not show the initial label after reset')
      await page.evaluate(() => document.getElementById('country-form').requestSubmit())
      assert.equal(await page.evaluate(() => window.submitted), 'SE', 'the initial value is not restored after reset')
      await page.context().close()
    })

    test('required-disabled: required blocks submission and disabled cannot be opened', async () => {
      const requiredMarkup = `<div class="y2-select-root">
        <label class="y2-label" id="req-label">Required country</label>
        <button type="button" class="y2-select-trigger" role="combobox" aria-haspopup="listbox" aria-controls="req-list" aria-labelledby="req-label" name="requiredCountry" required popovertarget="req-popup" id="req-trigger">
          <span class="y2-select-value">Choose a country</span>${CHEVRON}
        </button>
        <div popover class="y2-chrome y2-select-popup" id="req-popup" role="presentation" tabindex="-1">
          <div class="y2-select-list" role="listbox" id="req-list" aria-labelledby="req-label">${optionMarkup('req-se', 'SE', 'Sweden')}${optionMarkup('req-gb', 'GB', 'United Kingdom')}</div>
        </div>
      </div>`
      const disabledMarkup = disabledSelect('dis').replace('id="dis-trigger"', 'disabled name="disabledCountry" id="dis-trigger"')
      const page = await openPage(browser, `<div style="padding: 24px"><form id="req-form">${requiredMarkup}<button type="submit">Submit</button></form><div style="margin-top: 16px">${disabledMarkup}</div></div>`)
      await create(page, '#req-trigger')
      await create(page, '#dis-trigger')

      await page.evaluate(() => {
        window.reqSubmitted = false
        document.getElementById('req-form').addEventListener('submit', () => { window.reqSubmitted = true })
      })
      await page.evaluate(() => { try { document.getElementById('req-form').requestSubmit() } catch (error) { window.reqError = error && error.message } })
      await page.waitForTimeout(100)
      assert.equal(await page.evaluate(() => window.reqSubmitted), false, 'the required select submitted without a value')
      const valid = await page.evaluate(() => document.querySelector('input.y2-__select-input[name="requiredCountry"]')?.checkValidity())
      assert.equal(valid, false, 'the hidden input is not invalid when empty')

      await page.evaluate(() => document.getElementById('dis-trigger').click())
      await page.waitForTimeout(100)
      assert.equal(await page.evaluate(() => document.getElementById('dis-popup').matches(':popover-open')), false, 'the disabled select opened on click')
      await page.context().close()
    })

    test('realm-iframe: a trigger inside a same-origin iframe opens, navigates, selects and cancels an outside press in its own document', async () => {
      const frameBody = `
        <div style="height: 1000px; padding: 8px">
          <button type="button" class="y2-button" id="frame-outside">Outside</button>
          ${countrySelect('frame')}
        </div>
        <script>
          window.outsidePointerCancelled = null
          document.addEventListener('pointerdown', event => {
            if (event.target?.id === 'frame-outside') window.outsidePointerCancelled = event.defaultPrevented
          })
        </script>`
      const page = await openPage(browser, '<iframe id="frame" src="/frame" style="width: 420px; height: 320px; border: 0"></iframe>', { frame: frameBody })
      await page.waitForFunction(() => document.getElementById('frame')?.contentDocument?.getElementById('frame-trigger') !== null)

      // The controller is created by the parent document on an element of the frame's document.
      const created = await page.evaluate(async () => {
        const { createSelect, YesteryearError } = await import('/index.js')
        const doc = document.getElementById('frame').contentDocument
        try {
          window.frameSelect = createSelect(doc.getElementById('frame-trigger'), { name: 'country' })
          return null
        } catch (error) {
          return { isYesteryearError: error instanceof YesteryearError, category: error.category, code: error.code, message: error.message }
        }
      })
      assert.equal(created, null, 'a same-origin frame element was rejected')

      // The hidden input the controller created for form participation belongs to the frame.
      assert.equal(await page.evaluate(() => {
        const doc = document.getElementById('frame').contentDocument
        const input = doc.querySelector('input.y2-__select-input')
        return input !== null && input.ownerDocument === doc && input.name === 'country'
      }), true, 'the form input was not created in the frame document')

      const frameState = () => page.evaluate(() => {
        const doc = document.getElementById('frame').contentDocument
        return {
          open: doc.getElementById('frame-popup').matches(':popover-open'),
          active: doc.activeElement?.id ?? null,
          selected: doc.querySelector('#frame-list [aria-selected="true"]')?.id ?? null,
          text: doc.querySelector('#frame-trigger .y2-select-value')?.textContent,
        }
      })

      await page.frameLocator('#frame').locator('#frame-trigger').click()
      let state = await frameState()
      assert.equal(state.open, true, 'the listbox did not open')
      assert.equal(state.active, 'frame-se', 'focus did not land on the selected option')

      // The active element of the frame's document decides the next option.
      await page.keyboard.press('ArrowDown')
      state = await frameState()
      assert.equal(state.active, 'frame-gb', 'the frame document active element was not tracked')
      await page.keyboard.press('Enter')
      state = await frameState()
      assert.equal(state.open, false, 'Enter did not close the listbox')
      assert.equal(state.selected, 'frame-gb', 'the chosen option was not selected')
      assert.equal(state.text, 'United Kingdom', 'the trigger did not show the chosen label')
      assert.equal(await page.evaluate(() => window.frameSelect.value), 'GB', 'the handle did not report the chosen value')
      assert.equal(state.active, 'frame-trigger', 'the browser did not return focus to the trigger')

      // An outside press in the frame is cancelled by the controller's listener on the frame's
      // document, which is what keeps the focus and the selection on the trigger.
      await page.frameLocator('#frame').locator('#frame-trigger').click()
      assert.equal((await frameState()).open, true)
      await page.frameLocator('#frame').locator('#frame-outside').click()
      assert.equal(await page.evaluate(() => document.getElementById('frame').contentWindow.outsidePointerCancelled), true, 'the outside press of the frame was not cancelled')
      assert.equal((await frameState()).open, false, 'the outside press of the frame did not close the listbox')
      await page.context().close()
    })
  })
}

test('controller: the controller and positioning modules set no timer', () => {
  for (const file of ['components/select/select.js', 'positioning/positioning.js']) {
    const source = readFileSync(join(DIST, file), 'utf8')
    assert.doesNotMatch(source, /\b(setTimeout|setInterval|requestAnimationFrame|requestIdleCallback)\b/)
  }
})
