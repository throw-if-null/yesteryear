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

const PAGE = 'table-of-contents.html'
const READY = 'tableOfContentsReady'
const FAMILIES = ['table-of-contents']

const smoke = async (page) => {
  // active link updates on scroll
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(50)
  const active0 = await page.getAttribute('#toc a[aria-current="location"]', 'href')
  // scroll to conclusion
  await page.evaluate(() => {
    const el = document.getElementById('conclusion')
    el.scrollIntoView()
  })
  await page.waitForTimeout(100)
  const active1 = await page.getAttribute('#toc a[aria-current="location"]', 'href')
  assert.equal(active1, '#conclusion', `expected conclusion active, got ${active1}`)

  // destroy clears active
  await page.evaluate(() => window.tableOfContentsHandle.destroy())
  await page.waitForTimeout(50)
  const anyActive = await page.locator('#toc a[aria-current="location"]').count()
  assert.equal(anyActive, 0, 'active state not cleared on destroy')
}

const withoutScripts = async (page) => {
  const link = await page.locator('#toc a[href="#intro"]')
  assert.ok(await link.isVisible())
  // anchors present
  assert.equal(await page.locator('#toc a').count(), 6)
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
