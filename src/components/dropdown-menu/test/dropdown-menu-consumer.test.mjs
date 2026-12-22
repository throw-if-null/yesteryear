// The consumer proof of dropdown-menu: its page (dropdown-menu.html) served from the non-root path /ui/ of a real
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

const PAGE = 'dropdown-menu.html'
const READY = 'dropdownMenuReady'
const FAMILIES = ['dropdown-menu']

const smoke = async (page) => {
      await page.click('#country-trigger')
      assert.equal(await page.locator('#country-menu').isVisible(), true, 'the trigger did not open the menu')
      await page.click('#country-menu [role="menuitemradio"][value="United Kingdom"]')
      assert.equal(await page.evaluate(() => window.lastCountry), 'United Kingdom')
      assert.equal(await page.getAttribute('#country-menu [value="United Kingdom"]', 'aria-checked'), 'true')
      await page.waitForSelector('#country-menu', { state: 'hidden' })
    }

const withoutScripts = async (page) => {
      await assertOpensAndClosesNatively(page, '#country-trigger', '#country-menu')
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
