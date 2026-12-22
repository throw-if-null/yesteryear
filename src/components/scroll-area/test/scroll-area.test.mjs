// Feature: the native ScrollArea. Boundary: the scroll-area markup and dist/styles.css, loaded
// into a page of a real browser as a consumer loads them, and driven with trusted keyboard and
// wheel input through Playwright. Run `npm run build` first; the browsers are Playwright's
// (`npx playwright install chromium`).
//
// The story play functions emulate input with Testing Library, which the browser does not treat as
// user input: an emulated wheel scrolls nothing and an emulated ArrowDown scrolls nothing. The
// criteria whose trigger is a user gesture are tested here, as dialog.test.mjs does (D-21). The
// tests run in the engines CI lists in UI_ENGINES, Chromium by default.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import * as playwright from 'playwright'

const DIST = fileURLToPath(new URL('../../../../dist/', import.meta.url))
assert.ok(existsSync(join(DIST, 'styles.css')), 'dist/styles.css is missing: run `npm run build` first')

const ORIGIN = 'http://ui.test'
const ENGINES = (process.env.UI_ENGINES ?? 'chromium').split(',').map(name => name.trim())

const list = count =>
  `<ul style="margin: 0; padding: 0 16px">${Array.from({ length: count }, (_, i) => `<li>Item ${i + 1}</li>`).join('')}</ul>`

// The markup of the stories on a page that itself scrolls: a trusted wheel over the area scrolls
// it, and the page takes the overscroll only if `overscroll-behavior` fails.
const pageHtml = `<!doctype html>
<html lang="en" data-palette="teal" data-mode="light">
<head>
  <meta charset="utf-8">
  <title>ScrollArea</title>
  <link rel="stylesheet" href="/styles.css">
</head>
<body style="margin: 0">
  <button type="button" class="y2-button" id="before">Before</button>
  <div class="y2-scroll-area" id="area" tabindex="0" style="height: 160px; width: 240px">
    ${list(30)}
  </div>
  <div style="height: 3000px"></div>
</body>
</html>`

// Serves the page at the origin's root and the build output beside it.
async function openPage(browser) {
  const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
  await context.route(`${ORIGIN}/**`, route => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: pageHtml })
    const file = join(DIST, pathname)
    return existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 })
  })
  const page = await context.newPage()
  await page.goto(`${ORIGIN}/`)
  await page.evaluate(() => document.fonts.ready)
  return page
}

// The scroll position of the area and of the page, read in one evaluate.
const positions = page =>
  page.evaluate(() => {
    const area = document.getElementById('area')
    return { scrollTop: area.scrollTop, scrollY: window.scrollY, maxScrollTop: area.scrollHeight - area.clientHeight }
  })

for (const engine of ENGINES) {
  describe(engine, () => {
    let browser
    before(async () => {
      browser = await playwright[engine].launch()
    })
    after(async () => {
      await browser?.close()
    })

    test('bounded-scroll: the content scrolls inside the area and the overscroll never chains to the page', async () => {
      const page = await openPage(browser)
      const area = page.locator('#area')
      assert.ok((await positions(page)).maxScrollTop > 0, 'the list is taller than the bounded element')

      // Outside the area the page takes the wheel, so the assertions below have teeth.
      const box = await area.boundingBox()
      await page.mouse.move(box.x + box.width + 40, box.y + box.height + 40)
      await page.mouse.wheel(0, 240)
      await page.waitForFunction(() => window.scrollY > 0, undefined, { timeout: 1000 }).catch(() => {})
      assert.ok((await positions(page)).scrollY > 0, 'the page is scrollable')
      await page.evaluate(() => window.scrollTo(0, 0))

      // A wheel over the area scrolls it, and past its end the wheel does not chain to the page.
      // Playwright's Firefox delivers a trusted wheel to the root scroller only (the wheel event
      // reaches the list item and the page scrolls), so the Firefox run scrolls with the keyboard,
      // which reaches the focused area in every engine. `overscroll-behavior` holds for the wheel
      // in every engine at the floor.
      if (engine !== 'firefox') {
        await area.hover()
        for (let i = 0; i < 4; i++) await page.mouse.wheel(0, 240)
        await page.waitForFunction(() => document.getElementById('area').scrollTop > 0, undefined, { timeout: 1000 }).catch(() => {})
        const moved = await positions(page)
        assert.ok(moved.scrollTop > 0, 'the wheel scrolled the area')
        assert.equal(moved.scrollY, 0, 'the page did not scroll')

        for (let i = 0; i < 20; i++) await page.mouse.wheel(0, 240)
        await page.waitForFunction(() => {
          const area = document.getElementById('area')
          return area.scrollTop === area.scrollHeight - area.clientHeight
        }, undefined, { timeout: 1000 }).catch(() => {})
        const end = await positions(page)
        assert.equal(end.scrollTop, end.maxScrollTop)
        assert.equal(end.scrollY, 0)
      } else {
        await page.keyboard.press('Tab')
        await page.keyboard.press('Tab')
        assert.equal(await page.evaluate(() => document.activeElement.id), 'area')
        await page.keyboard.press('End')
        await page.waitForFunction(() => {
          const area = document.getElementById('area')
          return area.scrollTop === area.scrollHeight - area.clientHeight
        }, undefined, { timeout: 1000 }).catch(() => {})
        const end = await positions(page)
        assert.equal(end.scrollTop, end.maxScrollTop)
        assert.equal(end.scrollY, 0, 'the page did not scroll')
      }

      // Keyboard scrolling past either end chains to the page in Firefox and WebKit, which ignore
      // `overscroll-behavior` for keyboard scrolls, so no assertion covers it (the documentation
      // names it as a browser caveat).
      await page.context().close()
    })

    test('keyboard-scroll: Tab focuses the area, ArrowDown scrolls it, and the focus ring shows', async () => {
      const page = await openPage(browser)
      await page.keyboard.press('Tab')
      assert.equal(await page.evaluate(() => document.activeElement.id), 'before')
      await page.keyboard.press('Tab')
      assert.equal(await page.evaluate(() => document.activeElement.id), 'area')

      for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown')
      await page.waitForFunction(() => document.getElementById('area').scrollTop > 0, undefined, { timeout: 1000 }).catch(() => {})
      const { scrollTop, scrollY } = await positions(page)
      assert.ok(scrollTop > 0, 'ArrowDown scrolled the area')
      assert.equal(scrollY, 0)

      const ring = await page.evaluate(() => {
        const area = document.getElementById('area')
        const probe = document.body.appendChild(document.createElement('span'))
        probe.style.color = 'var(--y2-color-focus)'
        const color = getComputedStyle(probe).color
        probe.remove()
        const style = getComputedStyle(area)
        return { matchesFocusVisible: area.matches(':focus-visible'), outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth, outlineOffset: style.outlineOffset, outlineColor: style.outlineColor, color }
      })
      assert.equal(ring.matchesFocusVisible, true)
      assert.equal(ring.outlineStyle, 'solid')
      assert.equal(ring.outlineWidth, '2px')
      assert.equal(ring.outlineOffset, '-2px')
      assert.equal(ring.outlineColor, ring.color)
      await page.context().close()
    })
  })
}
