// The evidence harness of UI-063 (D-21): compares the current controller path with a native-only
// path for invoker commands and closedby across engines, and prints the observable events.
//
//   npm run build
//   node scripts/dialog-commands-probe.mjs
import { chromium, firefox, webkit } from 'playwright'
import { readFileSync } from 'node:fs'
const DIST = '/home/backsippan/gh/tin/ui/dist/'
const page = `<!doctype html><html lang="en"><head><link rel="stylesheet" href="/styles.css"></head><body style="margin: 0; height: 2000px">
  <button type="button" id="controlled-trigger" commandfor="controlled" command="show-modal">Open controlled</button>
  <dialog class="y2-chrome y2-dialog" id="controlled" aria-labelledby="controlled-title">
    <div class="y2-chrome-titlebar y2-dialog-header"><h2 class="y2-chrome-title" id="controlled-title">Controlled</h2></div>
    <p class="y2-dialog-description"><input id="controlled-input"></p>
    <form method="dialog"><button class="y2-button" id="controlled-close">Close</button></form>
  </dialog>
  <button type="button" id="native-trigger" commandfor="native" command="show-modal">Open native</button>
  <dialog class="y2-chrome y2-dialog" id="native" aria-labelledby="native-title">
    <div class="y2-chrome-titlebar y2-dialog-header"><h2 class="y2-chrome-title" id="native-title">Native</h2></div>
    <p class="y2-dialog-description"><input id="native-input"></p>
    <form method="dialog"><button class="y2-button" id="native-close">Close</button></form>
  </dialog>
  <button type="button" id="alert-trigger" commandfor="alert" command="show-modal">Open alert</button>
  <dialog role="alertdialog" class="y2-chrome y2-alert-dialog" id="alert" aria-labelledby="alert-title">
    <div class="y2-chrome-titlebar y2-alert-dialog-header"><h2 class="y2-chrome-title" id="alert-title">Alert</h2></div>
    <form method="dialog"><button class="y2-button" id="alert-cancel" value="cancel">Cancel</button></form>
  </dialog>
</body></html>`

const results = []
for (const engine of ['chromium', 'firefox', 'webkit']) {
  const browser = await (engine === 'chromium' ? chromium : engine === 'firefox' ? firefox : webkit).launch()
  const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
  await context.route('http://y2.test/**', route => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: page })
    try { return route.fulfill({ path: DIST + pathname }) } catch { return route.fulfill({ status: 404 }) }
  })
  const p = await context.newPage()
  await p.goto('http://y2.test/')
  const features = await p.evaluate(() => ({ invoker: 'commandForElement' in HTMLButtonElement.prototype, closedby: 'closedBy' in HTMLDialogElement.prototype }))
  await p.evaluate(async () => {
    const { createDialog, createAlertDialog } = await import('/index.js')
    window.handles = { controlled: createDialog(document.getElementById('controlled')), alert: createAlertDialog(document.getElementById('alert')) }
    window.log = []
    for (const id of ['controlled', 'native', 'alert']) {
      const dialog = document.getElementById(id)
      dialog.addEventListener('cancel', event => { window.log.push(id + ':cancel'); if (window.vetoCancel === id) { event.preventDefault(); window.log.push(id + ':cancel-prevented') } })
      dialog.addEventListener('close', () => window.log.push(id + ':close'))
    }
    for (const id of ['controlled', 'native']) {
      document.getElementById(id + '-trigger').addEventListener('command', event => { window.log.push(id + ':command'); if (window.vetoCommand === id) { event.preventDefault(); window.log.push(id + ':command-prevented') } })
    }
  })

  // Closes whatever is open and drains the asynchronous close events before the next scenario.
  const reset = async () => {
    await p.evaluate(() => { window.vetoCommand = null; window.vetoCancel = null; for (const id of ['controlled', 'native', 'alert']) { const d = document.getElementById(id); if (d.open) d.close(); d.removeAttribute('closedby'); d.returnValue = '' } })
    await p.waitForTimeout(100)
    await p.evaluate(() => { window.log = [] })
  }
  const state = id => p.evaluate(id => { const d = document.getElementById(id); return { open: d.open, active: d.matches(':modal') ? document.activeElement.id : null, returnValue: d.returnValue, log: window.log.splice(0) } }, id)
  const record = (engine, scenario, id, value) => results.push({ engine, scenario, id, ...value })

  // A. A cancelled command event.
  await reset()
  await p.evaluate(() => { window.vetoCommand = 'controlled' })
  await p.click('#controlled-trigger')
  record(engine, 'command cancelled', 'controlled', await state('controlled'))
  await reset()
  await p.evaluate(() => { window.vetoCommand = 'native' })
  await p.click('#native-trigger')
  record(engine, 'command cancelled', 'native', await state('native'))

  // B. A normal trigger: open, focus, inertness.
  await reset()
  await p.click('#controlled-trigger')
  record(engine, 'trigger', 'controlled', await state('controlled'))
  await reset()
  await p.click('#native-trigger')
  record(engine, 'trigger', 'native', await state('native'))

  // C. Backdrop press, without and with closedby="any".
  for (const closedby of ['default', 'any']) {
    for (const id of ['controlled', 'native']) {
      await reset()
      if (closedby === 'any') await p.evaluate(id => document.getElementById(id).setAttribute('closedby', 'any'), id)
      await p.click(`#${id}-trigger`)
      await p.evaluate(() => { window.log.splice(0) })
      await p.mouse.click(5, 5)
      record(engine, `backdrop (closedby ${closedby})`, id, await state(id))
    }
  }

  // D. Escape, with and without a cancel veto.
  for (const veto of [false, true]) {
    await reset()
    await p.click('#controlled-trigger')
    await p.evaluate(() => { window.log.splice(0) })
    if (veto) await p.evaluate(() => { window.vetoCancel = 'controlled' })
    await p.keyboard.press('Escape')
    record(engine, `escape (veto ${veto})`, 'controlled', await state('controlled'))
  }

  // E. A press inside that ends on the backdrop.
  await reset()
  await p.click('#controlled-trigger')
  await p.evaluate(() => { window.log.splice(0) })
  const box = await p.locator('#controlled').boundingBox()
  await p.mouse.move(box.x + box.width / 2, box.y + 20)
  await p.mouse.down()
  await p.mouse.move(5, 5)
  await p.mouse.up()
  record(engine, 'inside drag out', 'controlled', await state('controlled'))

  // F. The alert dialog's backdrop.
  await reset()
  await p.click('#alert-trigger')
  await p.evaluate(() => { window.log.splice(0) })
  await p.mouse.click(5, 5)
  record(engine, 'alert backdrop', 'alert', await state('alert'))

  results.push({ engine, features })
  await browser.close()
}
console.log(JSON.stringify(results, null, 1))
