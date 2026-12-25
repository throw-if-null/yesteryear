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

const PAGE = 'tag-input.html'
const READY = 'tagInputReady'
const FAMILIES = ['tag-input']

const smoke = async (page) => {
  await page.waitForFunction(() => window.tagInputReady === true, { timeout: 5000 })
  const chips = await page.locator('#basic .y2-tag-input-tag')
  await assert.equal(await chips.count(), 2)
  // add
  await page.fill('#basic .y2-tag-input-entry', 'publishing')
  await page.press('#basic .y2-tag-input-entry', 'Enter')
  await assert.equal(await page.locator('#basic .y2-tag-input-tag').count(), 3)
  // remove
  await page.click('#basic .y2-tag-input-remove >> nth=0')
}

const withoutScripts = async (page) => {
  const hidden = await page.getAttribute('#basic .y2-tag-input-hidden', 'value')
  assert.equal(hidden, 'retro, design-system')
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