// The consumer proof of Select's native tier: its page (select.html) served from the non-root
// path /ui/ of a real HTTP server over dist/, in a real browser, with scripts enabled and
// disabled. The custom listbox controller is covered by select.test.mjs and its stories.
import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'
import * as playwright from 'playwright'
import { ENGINES, MOUNT, openPage, requestedUrls, startServer, stopServer } from '../../../../testing/consumer-support.mjs'

const PAGE = 'select.html'

for (const engine of ENGINES) {
  describe(engine, () => {
    let browser
    before(async () => {
      browser = await playwright[engine].launch()
    })
    after(async () => {
      await browser?.close()
    })

    test('native-select-page: a plain-text select is the native tier, with native form, events and no controller', async () => {
      const harness = await startServer()
      try {
        const { context, page } = await openPage(browser, { viewport: { width: 800, height: 600 } })
        const urls = requestedUrls(page)
        await page.goto(`${harness.origin}${MOUNT}${PAGE}`)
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
        const { context, page } = await openPage(browser, { javaScriptEnabled: false })
        await page.goto(`${harness.origin}${MOUNT}${PAGE}`)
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
