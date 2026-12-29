import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'
import * as playwright from 'playwright'
import { ENGINES, MOUNT, openPage, startServer, stopServer } from '../../../../testing/consumer-support.mjs'

const PAGE = 'combobox.html'

for (const engine of ENGINES) {
  describe(engine, () => {
    let browser
    before(async () => {
      browser = await playwright[engine].launch()
    })
    after(async () => {
      await browser?.close()
    })

    test('combobox-page: loads', async () => {
      const harness = await startServer()
      try {
        const { context, page } = await openPage(browser, { viewport: { width: 800, height: 600 } })
        await page.goto(`${harness.origin}${MOUNT}${PAGE}`)
        assert.ok(await page.title())
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })
  })
}