// The evidence harness of UI-064: records the customizable <select>'s rich content, form
// participation and fallback in one engine, without ever driving the native picker (once a native
// picker opens, a headless driver blocks).
//
//   node scripts/customizable-select-probe.mjs chromium|firefox|webkit
//
// Every read happens in page.evaluate: no click, no selectOption, no keyboard. The open picker's
// top-layer display and positioning are the platform's and are recorded as not driven.
import { chromium, firefox, webkit } from 'playwright'

const engine = process.argv[2]
const launcher = { chromium, firefox, webkit }[engine]
if (!launcher) throw new Error('usage: node scripts/customizable-select-probe.mjs chromium|firefox|webkit')

const page = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<style>
  #area, #area::picker(select) { appearance: base-select; }
  #area { width: 16rem; }
  .swatch { display: inline-block; width: 12px; height: 12px; border: 1px solid #000; vertical-align: middle; margin-right: 6px; }
</style></head>
<body style="margin: 24px">
<form id="form">
  <label for="area">Area color</label>
  <select id="area" name="area" required>
    <button type="button"><selectedcontent></selectedcontent></button>
    <option value="" disabled>Choose a color</option>
    <option value="red"><span class="swatch" style="background:#e00"></span>Red</option>
    <option value="blue" selected><span class="swatch" style="background:#00e"></span>Blue</option>
    <option value="green" disabled><span class="swatch" style="background:#0a0"></span>Green</option>
  </select>
  <button type="submit" id="submit">Submit</button>
  <button type="reset" id="reset">Reset</button>
  <output id="submitted"></output>
</form>
<script>
  document.getElementById('form').addEventListener('submit', event => {
    event.preventDefault()
    window.lastSubmission = { area: new FormData(event.target).get('area') }
    document.getElementById('submitted').textContent = JSON.stringify(window.lastSubmission)
  })
</script>
</body></html>`

const browser = await launcher.launch()
try {
  const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
  await context.route('http://y2.test/**', route => route.fulfill({ contentType: 'text/html', body: page }))
  const p = await context.newPage()
  await p.goto('http://y2.test/')
  const record = await p.evaluate(() => {
    const select = document.getElementById('area')
    const selectedContent = select.querySelector('selectedcontent')
    const shown = () => ({
      value: select.value,
      selectedContentHTML: selectedContent?.innerHTML ?? null,
      renderedText: select.innerText.trim().replace(/\s+/g, ' '),
    })
    const record = {
      supportsBaseSelect: CSS.supports('appearance', 'base-select'),
      appearance: getComputedStyle(select).appearance,
      closed: {
        ...shown(),
        selectedContentChildren: selectedContent?.childElementCount ?? null,
        selectedOptionHTML: select.selectedOptions[0]?.innerHTML ?? null,
        selectedOptionText: select.selectedOptions[0]?.textContent ?? null,
      },
    }
    // The value changes without the picker, as a programmatic consumer does.
    select.value = 'red'
    select.dispatchEvent(new Event('input', { bubbles: true }))
    select.dispatchEvent(new Event('change', { bubbles: true }))
    record.afterChange = shown()
    // Form behavior through the DOM: no invalid requestSubmit, which would open a validation
    // bubble and block the driver.
    const form = document.getElementById('form')
    const formRecord = { formTag: form.tagName, hasReset: typeof form.reset === 'function' }
    select.value = ''
    formRecord.validEmpty = select.checkValidity()
    formRecord.matchesInvalid = select.matches(':invalid')
    select.value = 'blue'
    form.requestSubmit()
    formRecord.submitted = window.lastSubmission
    select.value = 'red'
    HTMLFormElement.prototype.reset.call(form)
    formRecord.afterReset = select.value
    select.value = 'green'
    formRecord.disabledOptionSelectable = select.value === 'green'
    record.form = formRecord
    return record
  })
  console.log(JSON.stringify({ engine, browserVersion: browser.version(), ...record }))
} finally {
  await browser.close()
}
