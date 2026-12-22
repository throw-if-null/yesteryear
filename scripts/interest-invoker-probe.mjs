// The evidence harness of UI-065: compares the current Tooltip controller with an interest-invoker
// tooltip (interestfor + popover="hint") in one engine, recording open/close timing, immediate
// focus behavior, Escape and the hoverable path. Interest invokers are Chromium-only today, so the
// other engines prove the invoker path inert and the controller working.
//
//   npm run build
//   node scripts/interest-invoker-probe.mjs chromium|firefox|webkit
//
// Not driven: the group's :interest-source/:has() instant-open rule (it must first be authored in
// CSS, and it is Chromium-only), and the layering of a hint popover over an open Menu or Dialog
// (the probe records the popover type and leaves the top-layer question to a future experiment).
import { chromium, firefox, webkit } from 'playwright'

const engine = process.argv[2]
const launcher = { chromium, firefox, webkit }[engine]
if (!launcher) throw new Error('usage: node scripts/interest-invoker-probe.mjs chromium|firefox|webkit')
const DIST = new URL('../dist/', import.meta.url).pathname

const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="/styles.css"></head>
<body style="margin: 24px; height: 1200px">
  <button type="button" id="current-trigger" class="y2-button" aria-describedby="current-tip">Current</button>
  <div id="current-tip" popover="manual" class="y2-tooltip" role="tooltip">Current hint</div>
  <button type="button" id="interest-trigger" class="y2-button" interestfor="interest-tip">Interest</button>
  <div id="interest-tip" popover="hint" class="y2-tooltip" role="tooltip">Interest hint</div>
  <button type="button" id="outside" class="y2-button" style="margin-left: 40px">Outside</button>
</body></html>`

const browser = await launcher.launch()
const record = { engine, version: browser.version() }
try {
  const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
  await context.route('http://y2.test/**', route => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: page })
    try { return route.fulfill({ path: DIST + pathname }) } catch { return route.fulfill({ status: 404 }) }
  })
  const p = await context.newPage()
  await p.goto('http://y2.test/')
  await p.evaluate(async () => {
    const { createTooltip } = await import('/index.js')
    createTooltip(document.getElementById('current-trigger'), { delay: 50, closeDelay: 50 })
  })
  record.features = await p.evaluate(() => ({
    interestInvoker: 'interestForElement' in HTMLButtonElement.prototype,
    interestDelay: CSS.supports('interest-delay: 1s'),
    hintPopover: (() => { const el = document.createElement('div'); el.popover = 'hint'; return el.popover === 'hint' })(),
  }))

  const isOpen = id => p.evaluate(id => document.getElementById(id).matches(':popover-open'), id)
  // Opens by hover and measures how long the open takes, or records that it never opened.
  const hoverAndTime = async (trigger, tip, limit = 1500) => {
    const started = Date.now()
    await p.hover(trigger)
    try {
      await p.waitForFunction(id => document.getElementById(id).matches(':popover-open'), tip, { timeout: limit })
      return Date.now() - started
    } catch {
      return 'not opened'
    }
  }
  const leaveAndTime = async (tip, limit = 1500) => {
    const started = Date.now()
    await p.mouse.move(600, 400)
    try {
      await p.waitForFunction(id => !document.getElementById(id).matches(':popover-open'), tip, { timeout: limit })
      return Date.now() - started
    } catch {
      return 'not closed'
    }
  }

  record.controller = { hoverOpenedMs: await hoverAndTime('#current-trigger', 'current-tip'), hoverClosedMs: null }
  record.controller.hoverClosedMs = await leaveAndTime('current-tip')
  record.interest = { hoverOpenedMs: await hoverAndTime('#interest-trigger', 'interest-tip'), hoverClosedMs: null }
  record.interest.hoverClosedMs = await leaveAndTime('interest-tip')

  // Keyboard focus: the controller opens instantly; the interest path's focus behavior is recorded.
  await p.focus('#outside')
  await p.focus('#current-trigger')
  record.controller.focusOpensAtOnce = await isOpen('current-tip')
  await p.focus('#outside')
  await p.focus('#interest-trigger')
  record.interest.focusOpensAtOnce = await isOpen('interest-tip')

  // Escape: closes, and the keydown's default is recorded as prevented or not.
  await p.evaluate(() => {
    window.escapeDefaultPrevented = null
    document.addEventListener('keydown', event => { if (event.key === 'Escape') window.escapeDefaultPrevented = event.defaultPrevented })
  })
  await p.keyboard.press('Escape')
  record.interest.closedByEscape = !(await isOpen('interest-tip'))
  record.interest.escapePrevented = await p.evaluate(() => window.escapeDefaultPrevented)

  // WCAG 1.4.13 hoverable: the pointer moves from the trigger onto the open tooltip.
  await hoverAndTime('#interest-trigger', 'interest-tip')
  const box = await p.locator('#interest-tip').boundingBox()
  if (box) await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await p.waitForTimeout(300)
  record.interest.hoverableOntoTooltip = await isOpen('interest-tip')
  console.log(JSON.stringify(record))
} finally {
  await browser.close()
}
