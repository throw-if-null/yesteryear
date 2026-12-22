// The consumer proof of sheet: its page (sheet.html) served from the non-root path /ui/ of a real
// HTTP server over dist/, in a real browser, with scripts enabled and disabled.
import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'
import * as playwright from 'playwright'
import {
  ENGINES,
  MOUNT,
  assertOpensAndClosesNatively,
  assertStaysClosedOrClosesNatively,
  SHARED_MODULES,
  moduleFamilies,
  openPage,
  requestedUrls,
  servedModules,
  startServer,
  stopServer,
} from '../../../../testing/consumer-support.mjs'

const PAGE = 'sheet.html'
const READY = 'sheetReady'
const FAMILIES = ['sheet']

const smoke = async (page) => {
      await page.click('#open-settings')
      assert.equal(await page.locator('#settings').isVisible(), true, 'the trigger did not open the sheet')
      await page.keyboard.press('Escape')
      await page.waitForSelector('#settings', { state: 'hidden' })
    }

const withoutScripts = async (page) => {
      await assertStaysClosedOrClosesNatively(page, '#open-settings', '#settings')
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

    test(`controller-page ${PAGE}: the family initializes from a selective relative import and works`, async () => {
      const harness = await startServer()
      try {
        const { context, page } = await openPage(browser)
        const urls = requestedUrls(page)
        await page.goto(`${harness.origin}${MOUNT}${PAGE}`)
        await page.waitForFunction(ready => window[ready] === true, READY, { timeout: 5000 })

        for (const url of urls) assert.ok(url.startsWith(harness.origin), `${url} left the local origin`)
        const modules = servedModules(harness)
        for (const path of modules) {
          assert.match(path, new RegExp(`^${MOUNT}(components/)?[^/]+/[^/]+\\.js$`), `${path} is not a native module`)
        }
        const families = moduleFamilies(modules)
        for (const family of FAMILIES) assert.ok(families.includes(family), `the page did not import ${family}`)
        assert.deepEqual(
          families.filter(family => !SHARED_MODULES.has(family)).sort(),
          [...FAMILIES].sort(),
          'the page imported another controller family',
        )

        await smoke(page)
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test(`no-js ${PAGE}: with scripts disabled, the family renders and degrades as documented`, async () => {
      const harness = await startServer()
      try {
        const { context, page } = await openPage(browser, { javaScriptEnabled: false })
        await page.goto(`${harness.origin}${MOUNT}${PAGE}`)
        assert.ok(harness.requests.some(request => request.path === `${MOUNT}styles.css`), 'the stylesheet was not served')
        assert.deepEqual(
          harness.requests.filter(request => request.path.endsWith('.js')),
          [],
          'the page requested design-system JS without scripts',
        )
        await withoutScripts(page)
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })
  })
}
