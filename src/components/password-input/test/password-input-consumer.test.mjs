import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'
import * as playwright from 'playwright'
import {
  ENGINES,
  MOUNT,
  SHARED_MODULES,
  moduleFamilies,
  openPage,
  requestedUrls,
  servedModules,
  startServer,
  stopServer,
} from '../../../../testing/consumer-support.mjs'

const PAGE = 'password-input.html'
const READY = 'passwordInputReady'
const FAMILIES = ['password-input']

const smoke = async (page) => {
  await page.click('#field .y2-password-input-toggle')
  assert.equal(await page.getAttribute('#password', 'type'), 'text')
  assert.equal(await page.getAttribute('#field .y2-password-input-toggle', 'aria-pressed'), 'true')
  assert.equal(await page.getAttribute('#field .y2-password-input-toggle', 'aria-label'), 'Hide password')
  // value preserved
  assert.equal(await page.inputValue('#password'), 'secret')
  // toggle back
  await page.click('#field .y2-password-input-toggle')
  assert.equal(await page.getAttribute('#password', 'type'), 'password')
  assert.equal(await page.getAttribute('#field .y2-password-input-toggle', 'aria-label'), 'Show password')
}

const withoutScripts = async (page) => {
  const input = await page.locator('#password')
  assert.equal(await input.getAttribute('type'), 'password')
  const toggle = await page.locator('#field .y2-password-input-toggle')
  await assert.ok(await toggle.isVisible())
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