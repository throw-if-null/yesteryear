// Feature: the native Tooltip. Boundary: the trigger and tooltip markup, dist/styles.css and
// createTooltip from dist/, loaded into a page of a real browser as a consumer loads them,
// and driven with trusted keyboard and pointer input through Playwright. Run `npm run build`
// first; the browsers are Playwright's (`npx playwright install chromium`).
//
// The story play functions in Tooltip.stories.ts emulate input with Testing Library, which the
// browser does not treat as user input. The controller handles hover, focus and Escape in script,
// so the emulated input reaches it, but trusted input checks the real gestures and what the
// browser does around them: the pointer paths of WCAG 1.4.13, the delays, and the popover state.
// The criteria whose trigger is a user gesture, the positioning, and the controller's lifecycle are
// tested here, as dialog.test.mjs and dropdown-menu.test.mjs do (D-21).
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

// The canonical markup: the trigger names itself and references the tooltip through
// aria-describedby; the tooltip is a manual popover with the tooltip role.
const pinTooltip = (id, { label = 'Place pin', text = 'Place pin (P)', triggerStyle = '', tooltipStyle = '' } = {}) => `
  <button type="button" class="y2-button" aria-label="${label}" aria-describedby="${id}" id="${id}-trigger"${triggerStyle ? ` style="${triggerStyle}"` : ''}>${label}</button>
  <div id="${id}" popover="manual" class="y2-tooltip" role="tooltip"${tooltipStyle ? ` style="${tooltipStyle}"` : ''}>${text}</div>`

// The markup of the wrong-markup cases.
const brokenTriggers = `
  <div id="not-a-button" class="y2-tooltip">not a trigger</div>
  <button type="button" class="y2-button" id="no-describedby">${'Pin'}</button>
  <button type="button" class="y2-button" id="empty-describedby" aria-describedby=" ">${'Pin'}</button>
  <button type="button" class="y2-button" id="missing-target" aria-describedby="missing">${'Pin'}</button>
  <button type="button" class="y2-button" id="plain-target" aria-describedby="plain">${'Pin'}</button>
  <div id="plain">no popover attribute</div>
  ${pinTooltip('tooltip')}`

// A trigger pinned against the top edge, with too little space above to hold the tooltip.
const flipTrigger = `
  <button type="button" class="y2-button" aria-label="Place pin" aria-describedby="tooltip" id="tooltip-trigger" style="position: absolute; top: 8px; left: 24px">Place pin</button>
  <div id="tooltip" popover="manual" class="y2-tooltip" role="tooltip">Place pin (P)</div>`

// A trigger pinned against the right edge, with a tooltip wider than the space left.
const shiftTrigger = `
  <button type="button" class="y2-button" aria-label="Place pin" aria-describedby="tooltip" id="tooltip-trigger" style="position: absolute; right: 8px; top: 160px; width: 240px">Place pin</button>
  <div id="tooltip" popover="manual" class="y2-tooltip" role="tooltip" style="width: 320px">Place pin (P)</div>`

// A trigger inside a scrollable container, so that a scroll of the container moves it.
const scroller = `
  <div id="scroller" style="height: 200px; overflow: auto; border: var(--y2-border-width) solid var(--y2-color-border)">
    <div style="height: 600px; padding: 8px">
      <div style="height: 120px"></div>
      ${pinTooltip('tooltip')}
    </div>
  </div>`

const pageHtml = body => `<!doctype html>
<html lang="en" data-palette="pastel">
<head>
  <meta charset="utf-8">
  <title>Tooltip</title>
  <link rel="stylesheet" href="/styles.css">
  <script>
    // What the boundary shows: the default-prevented state of each Escape keydown as the page sees
    // it after dispatch.
    window.escapeDefaultPrevented = null
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') window.escapeDefaultPrevented = event.defaultPrevented
    })
  </script>
</head>
<body style="margin: 0">${body}</body>
</html>`

// Serves `body` at the origin's root and the build output beside it.
async function openPage(browser, body) {
  const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
  await context.route(`${ORIGIN}/**`, route => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: pageHtml(body) })
    const file = join(DIST, pathname)
    return existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 })
  })
  await installListeners(context)
  // UI_ENGINES covers the engines; none of them lacks anchor positioning, so Y2_FORCE_FALLBACK
  // fakes that lack to run the JavaScript fallback path of the Tooltip's positioning as well.
  if (process.env.Y2_FORCE_FALLBACK) {
    await context.addInitScript(() => {
      const supports = CSS.supports.bind(CSS)
      CSS.supports = (...args) => (/anchor|position-try/.test(String(args[0])) ? false : supports(...args))
    })
  }
  const page = await context.newPage()
  await page.goto(`${ORIGIN}/`)
  await page.evaluate(() => document.fonts.ready)
  return page
}

// Creates a controller in the page and keeps its handle as window.handles[selector]. Returns the
// YesteryearError it raises, as plain data, or null. A `groupOptions` in `options` creates the group in the
// page, in the same evaluate as the tooltip, so that the group object never leaves the page's
// realm: a group that crossed to Node and back would lose its mark.
function create(page, selector, options) {
  return page.evaluate(async ([selector, options]) => {
    const { createTooltip, createTooltipGroup, YesteryearError } = await import('/index.js')
    const element = selector === null ? null : document.querySelector(selector)
    try {
      window.handles ??= {}
      let callOptions = options
      if (options !== null && typeof options === 'object' && !Array.isArray(options)) {
        const { groupOptions, groupId, ...rest } = options
        if (groupOptions !== undefined) {
          // Tooltips of one group share it: `groupId` names the group in this page, so that a
          // second `create` with the same id joins the first group instead of a new one.
          const key = groupId ?? `group-${window.__groupSeq = (window.__groupSeq ?? 0) + 1}`
          window.groups ??= {}
          const group = window.groups[key] ?? (window.groups[key] = createTooltipGroup(groupOptions))
          callOptions = { ...rest, group }
        } else {
          callOptions = rest
        }
      }
      window.handles[selector] = callOptions === undefined ? createTooltip(element) : createTooltip(element, callOptions)
      return null
    } catch (error) {
      return { isYesteryearError: error instanceof YesteryearError, name: error.name, category: error.category, code: error.code, message: error.message }
    }
  }, [selector, options])
}

const destroy = (page, selector) => page.evaluate(selector => window.handles[selector].destroy(), selector)

const isOpen = (page, id) => page.evaluate(id => document.getElementById(id).matches(':popover-open'), id)

// Waits until the tooltip has had up to a second to reach `expected`, then returns the state it
// reached.
async function settledOpen(page, id, expected) {
  await page.waitForFunction(([id, open]) => document.getElementById(id).matches(':popover-open') === open, [id, expected], { timeout: 1000 })
    .catch(() => {})
  return isOpen(page, id)
}

// The id of the focused element, or its text if it has no id.
const focused = page => page.evaluate(() => document.activeElement.id || document.activeElement.textContent.trim())

// The center of the element, in viewport coordinates.
const center = async (page, selector) => page.evaluate(elementSelector => {
  const box = document.querySelector(elementSelector).getBoundingClientRect()
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
}, selector)

// Hovers an element with trusted pointer input, then waits `ms` ms: the show delay is a macrotask,
// and a wait bounds what could have happened in it.
async function hoverAndSettle(page, selector, ms) {
  const point = await center(page, selector)
  await page.mouse.move(point.x, point.y)
  await page.waitForTimeout(ms)
}

// Records, in the page's own clock, when the pointer enters and leaves a trigger and when its
// tooltip opens and closes. A bound the test reads from these times holds however long a Playwright
// round trip takes, which a check on the Node side cannot ("not open at 150 ms" races the round
// trip).
async function instrument(page, id) {
  await page.evaluate(id => {
    window.timing ??= {}
    const times = { enter: null, leave: null, open: null, close: null }
    window.timing[id] = times
    const t0 = performance.now()
    document.getElementById(`${id}-trigger`)?.addEventListener('pointerenter', () => { times.enter = performance.now() - t0 })
    document.getElementById(`${id}-trigger`)?.addEventListener('pointerleave', () => { times.leave = performance.now() - t0 })
    document.getElementById(id)?.addEventListener('toggle', event => {
      if (event.newState === 'open') times.open = performance.now() - t0
      else times.close = performance.now() - t0
    })
  }, id)
}

// The page's `toggle` event is queued, so `:popover-open` can already match when the time is read.
// Wait for the recorded transition, then measure the page's own clock: a pending task must not read
// as a missing transition or as an instant one.
const transitionAfter = (page, id, from, to) =>
  page.evaluate(async ([id, from, to]) => {
    const times = window.timing[id]
    const deadline = performance.now() + 1000
    while (times[from] !== null && times[to] === null && performance.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 0))
    }
    return times[from] === null || times[to] === null ? null : times[to] - times[from]
  }, [id, from, to])

// The milliseconds between the pointer entering a trigger and its tooltip opening, as the page saw
// them, or null while the tooltip has not opened.
const openedAfter = (page, id) => transitionAfter(page, id, 'enter', 'open')

// The milliseconds between the pointer leaving a trigger and its tooltip closing, as the page saw
// them, or null while the tooltip has not closed.
const closedAfter = (page, id) => transitionAfter(page, id, 'leave', 'close')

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
    open: element.matches(':popover-open'),
    transitionDuration: style.transitionDuration,
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
  }
}, selector)

// Waits until the open tooltip's entry transition has ended, so that a rect is the laid-out box and
// not the scaled one the @starting-style transition runs.
const settle = page => page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {}))))

// The serialized document: attributes and styles a controller adds show here.
const html = page => page.evaluate(() => document.documentElement.outerHTML)

// The event types of the listeners on each target, read through the Chrome DevTools Protocol.
// Chromium only; elsewhere null.
const listeners = (page, expressions) => listenerSnapshot(page, expressions)

const listenerTargets = (trigger, tooltip) => [
  'window',
  'document',
  `document.getElementById('${trigger}')`,
  `document.getElementById('${tooltip}')`,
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

    test('hover-shows-hides: hovering the trigger shows the tooltip after the delay, leaving the trigger hides it', async () => {
      const page = await openPage(browser, `<div style="padding: 300px 0 0 24px">${pinTooltip('tooltip', { triggerStyle: 'width: 160px' })}</div>`)
      await instrument(page, 'tooltip')
      await create(page, '#tooltip-trigger', { delay: 300 })

      await hoverAndSettle(page, '#tooltip-trigger', 50)
      assert.equal(await settledOpen(page, 'tooltip', true), true, 'the tooltip did not show after the delay')
      // The page saw the tooltip open no earlier than its delay after the pointer entered.
      const after = await openedAfter(page, 'tooltip')
      assert.ok(after !== null && after >= 270, `the tooltip opened ${String(after)}ms after the pointer entered, before its delay of 300ms had passed`)

      // The pointer leaves to an empty corner of the page: neither the trigger nor the tooltip.
      await page.mouse.move(700, 550)
      assert.equal(await settledOpen(page, 'tooltip', false), false, 'the tooltip stayed open after the pointer left')
      await page.context().close()
    })

    test('focus-shows: tabbing to the trigger shows the tooltip without the delay', async () => {
      const page = await openPage(browser, `<div style="padding: 300px 0 0 24px">${pinTooltip('tooltip')}</div>`)
      await create(page, '#tooltip-trigger', { delay: 600 })

      await page.keyboard.press('Tab')
      assert.equal(await focused(page), 'tooltip-trigger')
      assert.equal(await settledOpen(page, 'tooltip', true), true, 'the tooltip did not show on focus')
      await page.context().close()
    })

    test('escape-hides: Escape hides the tooltip and focus stays on the trigger', async () => {
      const page = await openPage(browser, `<div style="padding: 300px 0 0 24px">${pinTooltip('tooltip')}</div>`)
      await create(page, '#tooltip-trigger')

      await page.keyboard.press('Tab')
      assert.equal(await settledOpen(page, 'tooltip', true), true)
      await page.evaluate(() => { window.escapeDefaultPrevented = null })
      await page.keyboard.press('Escape')
      assert.equal(await settledOpen(page, 'tooltip', false), false)
      assert.equal(await focused(page), 'tooltip-trigger', 'focus did not stay on the trigger')
      await page.waitForFunction(() => window.escapeDefaultPrevented !== null, null, { timeout: 1000 })
      assert.equal(await page.evaluate(() => window.escapeDefaultPrevented), true, 'the Escape keydown was not cancelled')
      await page.context().close()
    })

    test('hoverable: the pointer moving from the trigger onto the tooltip keeps it open, leaving both hides it (WCAG 1.4.13)', async () => {
      const page = await openPage(browser, `<div style="padding: 300px 0 0 24px">${pinTooltip('tooltip', { triggerStyle: 'width: 160px' })}</div>`)
      await create(page, '#tooltip-trigger', { delay: 0 })

      await hoverAndSettle(page, '#tooltip-trigger', 200)
      assert.equal(await isOpen(page, 'tooltip'), true)
      await settle(page)

      // Onto the tooltip, which sits above the trigger.
      const tooltip = await center(page, '#tooltip')
      await page.mouse.move(tooltip.x, tooltip.y)
      await page.waitForTimeout(300)
      assert.equal(await isOpen(page, 'tooltip'), true, 'the tooltip closed while the pointer moved onto it')

      // Away from both.
      await page.mouse.move(700, 550)
      assert.equal(await settledOpen(page, 'tooltip', false), false, 'the tooltip stayed open after the pointer left both')
      await page.context().close()
    })

    test('described: the trigger references the tooltip through aria-describedby', async () => {
      const page = await openPage(browser, `<div style="padding: 300px 0 0 24px">${pinTooltip('tooltip')}</div>`)
      await create(page, '#tooltip-trigger')
      const reference = await page.evaluate(() => {
        const trigger = document.getElementById('tooltip-trigger')
        const id = trigger.getAttribute('aria-describedby')
        const tooltip = id === null ? null : document.getElementById(id)
        return { id, text: tooltip?.textContent ?? null, role: tooltip?.getAttribute('role') ?? null, popover: tooltip?.getAttribute('popover') ?? null }
      })
      assert.deepEqual(reference, { id: 'tooltip', text: 'Place pin (P)', role: 'tooltip', popover: 'manual' })

      // The controller adds no aria-describedby and never writes the one the markup carries.
      assert.equal(await page.evaluate(() => document.getElementById('tooltip-trigger').getAttribute('aria-describedby')), 'tooltip')
      await page.context().close()
    })

    test('group-delay: two tooltips in one caller-created group with delay 0 each show without delay [LIB-13]', async () => {
      const page = await openPage(browser, `<div style="padding: 300px 0 0 24px">${pinTooltip('a', { label: 'Place pin' })}${pinTooltip('b', { label: 'Rename pin', text: 'Rename pin (R)' })}</div>`)
      await instrument(page, 'a')
      await instrument(page, 'b')
      await create(page, '#a-trigger', { groupOptions: { delay: 0 }, groupId: 'shared' })
      await create(page, '#b-trigger', { groupOptions: { delay: 0 }, groupId: 'shared' })

      await hoverAndSettle(page, '#a-trigger', 50)
      assert.equal(await settledOpen(page, 'a', true), true, 'the first tooltip did not show')
      let after = await openedAfter(page, 'a')
      assert.ok(after !== null && after <= 150, `the first tooltip opened ${String(after)}ms after the pointer entered, later than its group delay of 0`)
      await page.mouse.move(700, 550)
      assert.equal(await settledOpen(page, 'a', false), false)

      await hoverAndSettle(page, '#b-trigger', 50)
      assert.equal(await settledOpen(page, 'b', true), true, 'the second tooltip did not show')
      after = await openedAfter(page, 'b')
      assert.ok(after !== null && after <= 150, `the second tooltip opened ${String(after)}ms after the pointer entered, later than its group delay of 0`)
      await page.context().close()
    })

    test('controller: two tooltips with different configuration keep their own timing and placement', async () => {
      const page = await openPage(browser, `<div style="padding: 300px 0 0 24px">${pinTooltip('a', { triggerStyle: 'width: 160px' })}${pinTooltip('b', { label: 'Rename pin', text: 'Rename pin (R)', triggerStyle: 'width: 160px; margin-left: 40px' })}</div>`)
      await instrument(page, 'a')
      await instrument(page, 'b')
      await create(page, '#a-trigger')
      // B carries a group whose delay is 900 ms and its own delay of 0: the own option wins.
      await create(page, '#b-trigger', { delay: 0, placement: 'bottom', sideOffset: 12, groupOptions: { delay: 900 }, groupId: 'b' })

      // The default tooltip waits its 600 ms delay and opens above.
      await hoverAndSettle(page, '#a-trigger', 50)
      assert.equal(await settledOpen(page, 'a', true), true, 'the default tooltip did not show')
      const afterA = await openedAfter(page, 'a')
      assert.ok(afterA !== null && afterA >= 570, `the default tooltip opened ${String(afterA)}ms after the pointer entered, before its delay of 600ms had passed`)
      await settle(page)
      let tooltip = await geometry(page, '#a')
      let trigger = await geometry(page, '#a-trigger')
      assert.equal(tooltip.side, 'top')
      assert.ok(tooltip.bottom <= trigger.top + 0.5, `the tooltip bottom ${tooltip.bottom} is not above the trigger top ${trigger.top}`)
      assert.ok(Math.abs(tooltip.bottom - (trigger.top - 6)) <= 1, `the tooltip is ${trigger.top - tooltip.bottom - 6}px off its 6px offset`)
      const centered = Math.abs((tooltip.left + tooltip.right) / 2 - (trigger.left + trigger.right) / 2)
      assert.ok(centered <= 1, 'the default tooltip is not centered on the trigger')
      assert.equal(tooltip.origin, 'bottom center')

      // The configured tooltip opens without its group's 900 ms delay — its own delay of 0 wins —,
      // below, 12 px away.
      await page.mouse.move(700, 550)
      await settledOpen(page, 'a', false)
      await hoverAndSettle(page, '#b-trigger', 50)
      assert.equal(await settledOpen(page, 'b', true), true, 'the configured tooltip did not show')
      const afterB = await openedAfter(page, 'b')
      assert.ok(afterB !== null && afterB <= 150, `the configured tooltip opened ${String(afterB)}ms after the pointer entered, later than its own delay of 0`)
      await settle(page)
      tooltip = await geometry(page, '#b')
      trigger = await geometry(page, '#b-trigger')
      assert.equal(tooltip.side, 'bottom')
      assert.ok(Math.abs(tooltip.top - (trigger.bottom + 12)) <= 1, `the tooltip is ${tooltip.top - trigger.bottom - 12}px off its 12px offset`)
      await page.context().close()
    })

    test('group-adjacent: a tooltip of a group opens without the delay while another tooltip of the group is shown', async () => {
      const page = await openPage(browser, `<div style="padding: 300px 0 0 24px">${pinTooltip('a', { label: 'Place pin', triggerStyle: 'width: 160px' })}${pinTooltip('b', { label: 'Rename pin', text: 'Rename pin (R)', triggerStyle: 'width: 160px; margin-left: 40px' })}</div>`)
      await instrument(page, 'a')
      await instrument(page, 'b')
      await create(page, '#a-trigger', { groupOptions: { delay: 300, closeDelay: 400 }, groupId: 'shared' })
      await create(page, '#b-trigger', { groupOptions: { delay: 300, closeDelay: 400 }, groupId: 'shared' })

      await hoverAndSettle(page, '#a-trigger', 50)
      assert.equal(await settledOpen(page, 'a', true), true, 'the first tooltip did not show after its group delay')
      const afterA = await openedAfter(page, 'a')
      assert.ok(afterA !== null && afterA >= 270, `the first tooltip opened ${String(afterA)}ms after the pointer entered, before its group delay of 300ms had passed`)

      // Onto the second trigger while the first tooltip is still within its close delay.
      await hoverAndSettle(page, '#b-trigger', 50)
      assert.equal(await settledOpen(page, 'b', true), true, 'the second tooltip did not show')
      const afterB = await openedAfter(page, 'b')
      assert.ok(afterB !== null && afterB <= 150, `the second tooltip opened ${String(afterB)}ms after the pointer entered, later than the instant open of its group`)
      await page.waitForTimeout(500)
      assert.equal(await isOpen(page, 'a'), false, 'the first tooltip did not close after its close delay')
      assert.equal(await isOpen(page, 'b'), true, 'the second tooltip closed with the first')
      // The page saw the first tooltip close no earlier than its group close delay after the
      // pointer left it.
      const linger = await closedAfter(page, 'a')
      assert.ok(linger !== null && linger >= 370, `the first tooltip closed ${String(linger)}ms after the pointer left, before its group close delay of 400ms had passed`)
      await page.context().close()
    })

    test('blur-hides: the focus leaving the trigger hides the tooltip', async () => {
      const page = await openPage(browser, `<div style="padding: 300px 0 0 24px">${pinTooltip('tooltip')}<input class="y2-input" id="after" aria-label="After"></div>`)
      await create(page, '#tooltip-trigger')

      await page.keyboard.press('Tab')
      assert.equal(await settledOpen(page, 'tooltip', true), true)
      await page.keyboard.press('Tab')
      assert.equal(await settledOpen(page, 'tooltip', false), false, 'the tooltip stayed open after the focus left the trigger')
      await page.context().close()
    })

    test('placement: the tooltip flips below when the space above is short', async () => {
      const page = await openPage(browser, flipTrigger)
      await create(page, '#tooltip-trigger')
      await page.keyboard.press('Tab')
      assert.equal(await settledOpen(page, 'tooltip', true), true)
      await settle(page)

      const tooltip = await geometry(page, '#tooltip')
      const trigger = await geometry(page, '#tooltip-trigger')
      assert.equal(tooltip.side, 'bottom', `data-y2-side is ${tooltip.side}`)
      assert.ok(tooltip.top >= trigger.bottom + 5.5, `the tooltip top ${tooltip.top} is not below the trigger bottom ${trigger.bottom}`)
      assert.ok(tooltip.bottom <= tooltip.innerHeight - 8 + 0.5, `the tooltip bottom ${tooltip.bottom} overflows the viewport`)
      await page.context().close()
    })

    test('placement: the tooltip shifts back into the viewport when an edge overflows', async () => {
      const page = await openPage(browser, shiftTrigger)
      await create(page, '#tooltip-trigger')
      await page.keyboard.press('Tab')
      assert.equal(await settledOpen(page, 'tooltip', true), true)
      await settle(page)

      const tooltip = await geometry(page, '#tooltip')
      assert.ok(tooltip.right <= tooltip.innerWidth - 8 + 0.5, `the tooltip right ${tooltip.right} overflows the viewport width ${tooltip.innerWidth}`)
      assert.ok(tooltip.left >= 8 - 0.5, `the tooltip left ${tooltip.left} is inside the viewport padding`)
      assert.ok(tooltip.width >= 320 - 0.5, `the tooltip width ${tooltip.width} lost its width`)
      const trigger = await geometry(page, '#tooltip-trigger')
      assert.ok(Math.abs(parseFloat(tooltip.anchorWidth) - trigger.width) <= 1, `--anchor-width is ${tooltip.anchorWidth}`)
      await page.context().close()
    })

    test('placement: a centered tooltip at the left edge shifts to the viewport padding', async () => {
      // The narrow icon trigger sits at the page's left edge, so a centered tooltip would start
      // left of the viewport: the shift keeps it inside the padding (UI-061).
      const page = await openPage(browser, pinTooltip('tooltip'))
      await create(page, '#tooltip-trigger', { delay: 0 })
      await hoverAndSettle(page, '#tooltip-trigger', 200)
      const tooltip = await geometry(page, '#tooltip')
      assert.ok(tooltip.left >= 8 - 0.5, `the tooltip left ${tooltip.left} is inside the viewport padding`)
      await page.context().close()
    })

    test('placement: the tooltip follows a scroll of an ancestor while it is open, and stops on close', async () => {
      const page = await openPage(browser, scroller)
      await create(page, '#tooltip-trigger')
      // Firefox gives a scroll container its own tab stop, so the first Tab can miss the trigger;
      // the open tooltip is the Given here, and focus-shows is its own criterion above.
      await page.evaluate(() => { document.getElementById('tooltip-trigger').focus() })
      assert.equal(await settledOpen(page, 'tooltip', true), true)

      const before = await geometry(page, '#tooltip')
      const triggerBefore = await geometry(page, '#tooltip-trigger')
      await page.evaluate(() => { document.getElementById('scroller').scrollTop = 60 })
      await page.waitForTimeout(100)
      const after = await geometry(page, '#tooltip')
      const triggerAfter = await geometry(page, '#tooltip-trigger')
      const scrollDelta = triggerBefore.top - triggerAfter.top
      assert.ok(Math.abs((before.top - after.top) - scrollDelta) <= 2, `the tooltip moved ${before.top - after.top}px while the trigger moved ${scrollDelta}px`)
      assert.ok(Math.abs((triggerAfter.top - after.bottom) - 6) <= 2, `the tooltip is ${triggerAfter.top - after.bottom - 6}px off its offset after the scroll`)

      await page.keyboard.press('Escape')
      assert.equal(await settledOpen(page, 'tooltip', false), false)
      const styleLeft = await page.evaluate(() => document.getElementById('tooltip').style.left)
      await page.evaluate(() => { document.getElementById('scroller').scrollTop = 0 })
      await page.waitForTimeout(100)
      assert.equal(await page.evaluate(() => document.getElementById('tooltip').style.left), styleLeft, 'a closed tooltip was repositioned')
      await page.context().close()
    })

    test('placement: a page scrolled before opening still places the tooltip against the trigger', async () => {
      // The positioning writes viewport coordinates, so the tooltip must be fixed in the viewport:
      // a static or absolute tooltip would read those coordinates in the document it scrolled with.
      const page = await openPage(browser, `<div style="padding: 300px 0 0 24px">${pinTooltip('tooltip')}<div style="height: 2000px"></div></div>`)
      await create(page, '#tooltip-trigger')
      await page.evaluate(() => { window.scrollTo(0, 200) })
      await page.waitForTimeout(50)
      await page.evaluate(() => { document.getElementById('tooltip-trigger').focus() })
      assert.equal(await settledOpen(page, 'tooltip', true), true)
      await page.waitForTimeout(100)
      const tooltip = await geometry(page, '#tooltip')
      const trigger = await geometry(page, '#tooltip-trigger')
      assert.ok(tooltip.bottom <= trigger.top + 0.5, `the tooltip bottom ${tooltip.bottom} is not above the trigger top ${trigger.top} after a page scroll`)
      assert.ok(Math.abs(trigger.top - tooltip.bottom - 6) <= 2, `the tooltip is ${trigger.top - tooltip.bottom - 6}px off its 6px offset after a page scroll`)
      await page.context().close()
    })

    test('reduced-motion: prefers-reduced-motion turns the fade off, and without it back on', async () => {
      const page = await openPage(browser, `<div style="padding: 300px 0 0 24px">${pinTooltip('tooltip')}</div>`)
      // The retro theme runs the motion at its own --y2-duration; read the token, not a number.
      const duration = await page.evaluate(() => {
        const probe = document.createElement('span')
        probe.style.transitionDuration = 'var(--y2-duration)'
        document.body.append(probe)
        const resolved = getComputedStyle(probe).transitionDuration
        probe.remove()
        return resolved
      })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await create(page, '#tooltip-trigger')
      await page.keyboard.press('Tab')
      assert.equal(await settledOpen(page, 'tooltip', true), true)
      assert.match(await page.evaluate(() => getComputedStyle(document.getElementById('tooltip')).transitionDuration), /^0s/, 'the transition did not stop under reduced motion')

      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await page.waitForTimeout(100)
      assert.match(await page.evaluate(() => getComputedStyle(document.getElementById('tooltip')).transitionDuration), new RegExp(duration.replace('.', '\\.')), 'the transition did not come back')
      await page.context().close()
    })

    test('controller: without the controller, hovering and focusing the trigger show nothing', async () => {
      const page = await openPage(browser, `<div style="padding: 300px 0 0 24px">${pinTooltip('tooltip')}</div>`)
      await hoverAndSettle(page, '#tooltip-trigger', 400)
      assert.equal(await isOpen(page, 'tooltip'), false, 'hovering opened the tooltip')
      await page.keyboard.press('Tab')
      assert.equal(await focused(page), 'tooltip-trigger')
      await page.waitForTimeout(200)
      assert.equal(await isOpen(page, 'tooltip'), false, 'focusing opened the tooltip')
      await page.context().close()
    })

    test('controller: importing the entry enhances nothing and changes nothing', async () => {
      const page = await openPage(browser, `<div style="padding: 300px 0 0 24px">${pinTooltip('tooltip')}</div>`)
      const initial = await listeners(page, listenerTargets('tooltip-trigger', 'tooltip'))
      await page.evaluate(() => import('/index.js').then(() => undefined))
      assert.deepEqual(await listeners(page, listenerTargets('tooltip-trigger', 'tooltip')), initial)
      await page.context().close()
    })

    test('controller: a second createTooltip raises invalid-state, and the first keeps control', async () => {
      const page = await openPage(browser, `<div style="padding: 300px 0 0 24px">${pinTooltip('tooltip')}</div>`)
      await create(page, '#tooltip-trigger')
      const once = await listeners(page, listenerTargets('tooltip-trigger', 'tooltip'))

      const error = await create(page, '#tooltip-trigger', {})
      assert.deepEqual(
        { ...error, message: undefined },
        { isYesteryearError: true, name: 'YesteryearError', category: 'invalid-state', code: 'tooltip/already-enhanced', message: undefined },
      )
      assert.ok(error.message.length > 0)
      assert.deepEqual(await listeners(page, listenerTargets('tooltip-trigger', 'tooltip')), once)

      await page.keyboard.press('Tab')
      assert.equal(await settledOpen(page, 'tooltip', true), true)
      await page.context().close()
    })

    test('controller: wrong markup or options raise an error and change nothing', async () => {
      const page = await openPage(browser, brokenTriggers)
      const initial = await html(page)
      const initialListeners = await listeners(page, listenerTargets('tooltip-trigger', 'tooltip'))

      const cases = [
        [null, undefined, 'tooltip/not-a-button'],
        ['#not-a-button', undefined, 'tooltip/not-a-button'],
        ['#no-describedby', undefined, 'tooltip/not-a-trigger'],
        ['#empty-describedby', undefined, 'tooltip/not-a-trigger'],
        ['#missing-target', undefined, 'tooltip/no-tooltip'],
        ['#plain-target', undefined, 'tooltip/no-tooltip'],
        ['#tooltip-trigger', 'yes', 'tooltip/invalid-option'],
        ['#tooltip-trigger', null, 'tooltip/invalid-option'],
        ['#tooltip-trigger', { delay: -1 }, 'tooltip/invalid-option'],
        ['#tooltip-trigger', { delay: '0' }, 'tooltip/invalid-option'],
        ['#tooltip-trigger', { closeDelay: -1 }, 'tooltip/invalid-option'],
        ['#tooltip-trigger', { placement: 'left' }, 'tooltip/invalid-option'],
        ['#tooltip-trigger', { sideOffset: -1 }, 'tooltip/invalid-option'],
        ['#tooltip-trigger', { group: {} }, 'tooltip/invalid-option'],
        ['#tooltip-trigger', { group: 'no' }, 'tooltip/invalid-option'],
      ]
      for (const [selector, options, code] of cases) {
        const error = await create(page, selector, options)
        assert.deepEqual(
          { ...error, message: undefined },
          { isYesteryearError: true, name: 'YesteryearError', category: code === 'tooltip/invalid-option' ? 'invalid-argument' : 'invalid-markup', code, message: undefined },
          `createTooltip(${JSON.stringify(selector)}, ${JSON.stringify(options)})`,
        )
        assert.ok(error.message.length > 0)
      }
      assert.equal(await html(page), initial, 'a failed call changed the markup')
      assert.deepEqual(await listeners(page, listenerTargets('tooltip-trigger', 'tooltip')), initialListeners)

      // None of the failed calls marked the trigger as enhanced.
      assert.equal(await create(page, '#tooltip-trigger'), null)
      await page.context().close()
    })

    test('controller: destroy() closes an open tooltip, removes everything it added, and the element can be enhanced again', async () => {
      const page = await openPage(browser, `<div style="padding: 300px 0 0 24px">${pinTooltip('tooltip', { triggerStyle: 'width: 160px' })}</div>`)
      const initial = await html(page)
      // One show and hide warms up the window listeners Playwright adds on its first input, so that
      // the baseline below holds only the controller's listeners.
      await create(page, '#tooltip-trigger', { delay: 0 })
      await hoverAndSettle(page, '#tooltip-trigger', 200)
      await page.mouse.move(700, 550)
      assert.equal(await settledOpen(page, 'tooltip', false), false)
      await destroy(page, '#tooltip-trigger')
      const initialListeners = await listeners(page, listenerTargets('tooltip-trigger', 'tooltip'))

      // A pending show timer must not survive destroy(): hover and destroy before the delay ends.
      await create(page, '#tooltip-trigger', { delay: 500 })
      await hoverAndSettle(page, '#tooltip-trigger', 100)
      await destroy(page, '#tooltip-trigger')
      await page.waitForTimeout(600)
      assert.equal(await isOpen(page, 'tooltip'), false, 'a show timer outlived destroy()')
      assert.deepEqual(await listeners(page, listenerTargets('tooltip-trigger', 'tooltip')), initialListeners)
      assert.equal(await html(page), initial, 'destroy() left an added attribute or a positioning write')
      assert.equal(await page.evaluate(() => Object.getOwnPropertySymbols(document.getElementById('tooltip-trigger')).length), 0)
      assert.equal(await page.evaluate(() => Object.getOwnPropertySymbols(document.getElementById('tooltip')).length), 0)

      // destroy() closes an open tooltip.
      await create(page, '#tooltip-trigger')
      await page.keyboard.press('Tab')
      assert.equal(await settledOpen(page, 'tooltip', true), true)
      await destroy(page, '#tooltip-trigger')
      assert.equal(await settledOpen(page, 'tooltip', false), false, 'destroy() left the tooltip open')
      assert.deepEqual(await listeners(page, listenerTargets('tooltip-trigger', 'tooltip')), initialListeners)
      assert.equal(await html(page), initial)

      // A second destroy() does nothing, and the markup stays clean for a new controller.
      await destroy(page, '#tooltip-trigger')
      assert.equal(await html(page), initial)
      // The focus still rests on the trigger; moving focus to it again shows the tooltip of the new
      // controller. (After a blur, Tab continues past the blurred element.)
      await page.evaluate(() => { document.activeElement instanceof HTMLElement && document.activeElement.blur() })
      await create(page, '#tooltip-trigger')
      await page.evaluate(() => { document.querySelector('#tooltip-trigger').focus() })
      assert.equal(await settledOpen(page, 'tooltip', true), true)
      await page.context().close()
    })

    test('detached: a trigger and tooltip in a detached tree owned by the document resolve before insertion', async () => {
      const page = await openPage(browser, '<div id="target"></div>')
      const result = await page.evaluate(async () => {
        const { createTooltip, YesteryearError } = await import('/index.js')
        // A detached tree whose ownerDocument is the page's document, as a container the
        // consumer fills with innerHTML before inserting it. (Template content belongs to an
        // inert document without a window, which the realm contract rejects: insert it first.)
        const holder = document.createElement('div')
        holder.innerHTML = `
          <button type="button" class="y2-button" aria-describedby="detached-tooltip" id="detached-trigger">Place pin</button>
          <div id="detached-tooltip" popover="manual" class="y2-tooltip" role="tooltip">Place pin (P)</div>`
        // The tree is not in the page yet: its root is the detached holder, which has no
        // getElementById, so the controller must resolve the id with querySelector.
        const trigger = holder.querySelector('#detached-trigger')
        try {
          window.detachedHandle = createTooltip(trigger)
        } catch (error) {
          return { isYesteryearError: error instanceof YesteryearError, category: error.category, code: error.code, message: error.message }
        }
        document.getElementById('target').append(holder)
        return null
      })
      assert.equal(result, null, 'the tooltip of a detached tree was not resolved')
      await page.evaluate(() => document.getElementById('detached-trigger').focus())
      assert.equal(await settledOpen(page, 'detached-tooltip', true), true, 'the inserted tooltip did not open on focus')
      await page.context().close()
    })
  })
}
