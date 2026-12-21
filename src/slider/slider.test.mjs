// Feature: the native Slider. Boundary: the slider markup, dist/styles.css and createSlider from
// dist/, loaded into a page of a real browser as a consumer loads them, and driven with trusted
// keyboard and pointer input through Playwright. Run `npm run build` first.
//
// The range steps through the browser's default action for a trusted key, which a synthetic
// KeyboardEvent does not run, and a pointer drag is the browser's too (the dialog.test.mjs
// precedent), so the stepping criteria, the fill criteria, the engines and the controller's
// lifecycle are tested here. The fill rendering each story asserts runs as the play functions of
// Slider.stories.ts, which the deployed Storybook runs outside Vitest.
//
// The tests run in Chromium. UI_ENGINES=chromium,firefox,webkit runs them in each listed engine, as
// CI does.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import * as playwright from 'playwright'

const DIST = fileURLToPath(new URL('../../dist/', import.meta.url))
assert.ok(existsSync(join(DIST, 'index.js')), 'dist/index.js is missing: run `npm run build` first')

const ORIGIN = 'http://ui.test'
const ENGINES = (process.env.UI_ENGINES ?? 'chromium').split(',').map(name => name.trim())

// One range with the attributes the test needs. The explicit-fill variants set the custom
// property inline, as the documented consumer override does.
const range = (attributes = '', extra = '') =>
  `<input class="y2-slider" type="range" ${attributes} aria-label="Opacity" style="width: 240px${extra}">`

const pageHtml = body => `<!doctype html>
<html lang="en" data-palette="teal" data-mode="light">
<head>
  <meta charset="utf-8">
  <title>Slider</title>
  <link rel="stylesheet" href="/styles.css">
</head>
<body style="margin: 0">${body}</body>
</html>`

// Serves `body` at the origin's root and the build output beside it.
async function openPage(browser, body) {
  const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
  await context.route(`${ORIGIN}/**`, route => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: pageHtml(body) })
    const file = join(DIST, pathname)
    return existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 })
  })
  const page = await context.newPage()
  await page.goto(`${ORIGIN}/`)
  await page.evaluate(() => document.fonts.ready)
  return page
}

// Enhances the range with the controller and keeps the handle as window.handles[selector]. Returns
// the raised error, as plain data, or null.
const create = (page, selector = '.y2-slider') => page.evaluate(async selector => {
  const { createSlider, YesteryearError } = await import('/index.js')
  const element = selector === null ? null : document.querySelector(selector)
  try {
    window.handles ??= {}
    window.handles[String(selector)] = createSlider(element)
    return null
  } catch (error) {
    return { isYesteryearError: error instanceof YesteryearError, name: error.name, category: error.category, code: error.code, message: error.message }
  }
}, selector)

const destroy = (page, selector = '.y2-slider') =>
  page.evaluate(selector => window.handles[String(selector)].destroy(), selector)

const value = (page, selector = '.y2-slider') => page.evaluate(selector => document.querySelector(selector).value, selector)

// The gradient the stylesheet paints, serialized: the fill's percentages show here, or 'none'
// when neither an explicit fill nor the synchronized one is set.
const fill = (page, selector = '.y2-slider') =>
  page.evaluate(selector => getComputedStyle(document.querySelector(selector)).backgroundImage, selector)

// The accent token's computed color, read off a probe element in the page's theme.
const accentColor = page => page.evaluate(() => {
  const probe = document.createElement('span')
  probe.style.color = 'var(--y2-color-accent)'
  document.body.append(probe)
  const color = getComputedStyle(probe).color
  probe.remove()
  return color
})

// A trusted drag of the range's thumb from 25 % to 75 % of the track's width.
async function drag(page, selector = '.y2-slider') {
  const box = await page.locator(selector).boundingBox()
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + box.width * 0.25, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.75, y, { steps: 5 })
  await page.mouse.up()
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

    test('fill-follows-keyboard: ArrowRight moves both the value and the fill to 61', async () => {
      const page = await openPage(browser, range('value="60" min="0" max="100"'))
      assert.equal(await create(page), null)
      await page.locator('.y2-slider').focus()
      assert.equal(await value(page), '60')
      assert.equal((await fill(page)).includes('60%'), true, 'the fill did not start at the value')

      await page.keyboard.press('ArrowRight')
      assert.equal(await value(page), '61')
      assert.equal((await fill(page)).includes('61%'), true, 'the fill did not follow the value to 61')
      await page.context().close()
    })

    test('fill-follows-bounds: End moves both the value and the fill to the maximum 100', async () => {
      const page = await openPage(browser, range('min="10" max="100" step="5" value="35"'))
      assert.equal(await create(page), null)
      await page.locator('.y2-slider').focus()
      assert.equal(await value(page), '35')

      await page.keyboard.press('End')
      assert.equal(await value(page), '100')
      // The synchronized property itself, not the gradient text: the gradient's last stop is a
      // literal 100%, which would make an includes() check pass for any value.
      assert.equal(await page.evaluate(() => document.querySelector('.y2-slider').style.getPropertyValue('--y2-slider-sync')), '100%', 'the fill did not follow the value to 100')
      await page.context().close()
    })

    test('fill-follows-pointer: a drag moves the value, and the fill represents the same value', async () => {
      const page = await openPage(browser, range('value="60" min="0" max="100" step="5"'))
      assert.equal(await create(page), null)
      await drag(page)
      const dragged = await value(page)
      assert.notEqual(dragged, '60', 'the drag did not move the value')
      assert.equal((await fill(page)).includes(`${dragged}%`), true, 'the fill did not represent the dragged value')
      await page.context().close()
    })

    test('fill-cross-engine: this engine shows the current value in its filled track, by key and by pointer', async () => {
      const page = await openPage(browser, range('value="60" min="0" max="100" step="5"'))
      assert.equal(await create(page), null)
      await page.locator('.y2-slider').focus()

      await page.keyboard.press('ArrowRight')
      const keyed = await value(page)
      assert.notEqual(keyed, '60', 'the key did not move the value')
      assert.equal((await fill(page)).includes(`${keyed}%`), true, `${engine} did not show the keyed value in the fill`)

      await drag(page)
      const dragged = await value(page)
      assert.equal((await fill(page)).includes(`${dragged}%`), true, `${engine} did not show the dragged value in the fill`)
      await page.context().close()
    })

    test('fill-explicit-style: an explicit --y2-slider-fill paints the fill, over the controller and over the native progress', async () => {
      const page = await openPage(browser, `
        ${range('value="60" min="0" max="100"', '; --y2-slider-fill: 25%')}
        ${range('value="60" min="0" max="100"', '; --y2-slider-fill: 25%').replace('aria-label="Opacity"', 'aria-label="Opacity 2"')}`)
      // Without the controller: the consumer's explicit fill paints.
      const plain = '.y2-slider[aria-label="Opacity"]'
      const enhanced = '.y2-slider[aria-label="Opacity 2"]'
      assert.equal((await fill(page, plain)).includes('25%'), true, 'the explicit fill did not paint without the controller')
      if (engine === 'firefox') {
        const progress = await page.evaluate(selector => getComputedStyle(document.querySelector(selector), '::-moz-range-progress').backgroundColor, plain)
        assert.equal(progress, 'rgba(0, 0, 0, 0)', 'the native progress covered the explicit fill')
      }

      // With the controller: the consumer's explicit fill still wins over the synchronization.
      assert.equal(await create(page, enhanced), null)
      await page.locator(enhanced).focus()
      await page.keyboard.press('ArrowRight')
      assert.equal(await value(page, enhanced), '61')
      assert.equal((await fill(page, enhanced)).includes('25%'), true, 'the controller overrode the explicit fill')
      await page.context().close()
    })

    test('without-controller: the fill is Firefox\'s live progress or none, never a stale one', async () => {
      const page = await openPage(browser, range('value="60" min="0" max="100"'))
      await page.locator('.y2-slider').focus()
      await page.keyboard.press('ArrowRight')
      assert.equal(await value(page), '61')

      if (engine === 'firefox') {
        const progress = await page.evaluate(() => getComputedStyle(document.querySelector('.y2-slider'), '::-moz-range-progress').backgroundColor)
        assert.equal(progress, await accentColor(page), 'the native progress did not paint the live fill')
      } else {
        assert.equal(await fill(page), 'none', 'a fill was painted without the controller or an explicit fill')
      }
      await page.context().close()
    })

    test('keyboard-step: ArrowRight steps the range named "Opacity" from 60 to 61', async () => {
      const page = await openPage(browser, range('value="60" min="0" max="100" id="keyboard-range"'))
      await page.locator('#keyboard-range').focus()
      assert.equal(await value(page, '#keyboard-range'), '60')

      await page.keyboard.press('ArrowRight')
      assert.equal(await value(page, '#keyboard-range'), '61')
      await page.context().close()
    })

    test('bounds-and-step: End jumps to the maximum 100, and ArrowLeft steps back by 5 to 95', async () => {
      const page = await openPage(browser, range('min="10" max="100" step="5" value="35" id="bounds-range"'))
      await page.locator('#bounds-range').focus()
      assert.equal(await value(page, '#bounds-range'), '35')

      await page.keyboard.press('End')
      assert.equal(await value(page, '#bounds-range'), '100')
      await page.keyboard.press('ArrowLeft')
      assert.equal(await value(page, '#bounds-range'), '95')
      await page.context().close()
    })

    test('disabled: neither Tab nor ArrowRight reaches the disabled range', async () => {
      const page = await openPage(browser, `
        <button type="button" id="before">Before</button>
        ${range('value="60" disabled id="disabled-range"')}`)
      assert.equal(await page.evaluate(() => document.querySelector('#disabled-range').disabled), true)

      // Script focus reaches no disabled control.
      await page.evaluate(() => document.querySelector('#disabled-range').focus())
      assert.equal(await page.evaluate(() => document.activeElement === document.querySelector('#disabled-range')), false,
        'script focus reached the disabled range')

      // Tab enters the page at its one focusable control, the button, and no key changes the value.
      await page.keyboard.press('Tab')
      assert.equal(await page.evaluate(() => document.activeElement.id), 'before', 'Tab reached the disabled range')
      await page.keyboard.press('ArrowRight')
      assert.equal(await value(page, '#disabled-range'), '60', 'a key changed the disabled range')
      await page.context().close()
    })

    test('controller: a second createSlider raises invalid-state, and the first keeps the fill live', async () => {
      const page = await openPage(browser, range('value="60" min="0" max="100"'))
      assert.equal(await create(page), null)
      const error = await create(page)
      assert.deepEqual(
        { ...error, message: undefined },
        { isYesteryearError: true, name: 'YesteryearError', category: 'invalid-state', code: 'slider/already-enhanced', message: undefined },
      )
      assert.ok(error.message.length > 0)

      await page.locator('.y2-slider').focus()
      await page.keyboard.press('ArrowRight')
      assert.equal(await value(page), '61')
      assert.equal((await fill(page)).includes('61%'), true, 'the first controller lost the fill')
      await page.context().close()
    })

    test('controller: wrong markup raises an error and changes nothing', async () => {
      const page = await openPage(browser, `
        ${range('value="60" min="0" max="100"')}
        <input class="y2-slider" type="text" value="60" aria-label="No range" style="width: 240px">
        <div class="y2-slider">not a range</div>`)
      const initial = await page.evaluate(() => document.documentElement.outerHTML)
      for (const selector of ['.y2-slider[type="text"]', 'div.y2-slider', null]) {
        const error = await create(page, selector)
        assert.deepEqual(
          { ...error, message: undefined },
          { isYesteryearError: true, name: 'YesteryearError', category: 'invalid-markup', code: 'slider/not-a-range', message: undefined },
          `createSlider(${selector})`,
        )
        assert.ok(error.message.length > 0)
      }
      assert.equal(await page.evaluate(() => document.documentElement.outerHTML), initial, 'a failed createSlider changed the DOM')

      // None of the failed calls marked a range.
      assert.equal(await create(page), null)
      assert.equal((await fill(page)).includes('60%'), true)
      await page.context().close()
    })

    test('controller: destroy() removes the synchronized fill and the mark, and re-enhancement works', async () => {
      const page = await openPage(browser, range('value="60" min="0" max="100"'))
      assert.equal(await create(page), null)
      assert.equal((await fill(page)).includes('60%'), true)

      await destroy(page)
      assert.equal(await fill(page), 'none', 'the synchronized fill survived destroy()')
      assert.equal(await page.evaluate(() => document.querySelector('.y2-slider').style.getPropertyValue('--y2-slider-sync')), '')
      assert.equal(await page.evaluate(() => Object.getOwnPropertySymbols(document.querySelector('.y2-slider')).length), 0, 'destroy() left the mark')

      // A second destroy() does nothing, and the destroyed handle raises for sync().
      await destroy(page)
      assert.equal(await page.evaluate(() => {
        try {
          window.handles['.y2-slider'].sync()
          return null
        } catch (error) {
          return error.code
        }
      }), 'slider/destroyed')

      assert.equal(await create(page), null)
      assert.equal((await fill(page)).includes('60%'), true, 're-enhancement did not paint the fill')
      await page.locator('.y2-slider').focus()
      await page.keyboard.press('ArrowRight')
      assert.equal((await fill(page)).includes('61%'), true, 'the re-created controller did not follow the value')
      await page.context().close()
    })

    test('rtl: the inherited direction puts the fill and the thumb at the same end', async () => {
      // A range in a right-to-left scope: the browser puts the thumb of a low value at the right,
      // and the stylesheet runs the fill from the right too. The shipped selector is the
      // :lang(...) form the CSS build derives from :dir(rtl), so the scope declares the language.
      const page = await openPage(browser, '<div dir="rtl" lang="ar" style="width: 320px"><input class="y2-slider" type="range" id="rtl-range" min="0" max="100" value="25" aria-label="Opacity"></div>')
      assert.equal(await create(page, '#rtl-range'), null)
      const state = await page.evaluate(() => {
        const input = document.getElementById('rtl-range')
        return {
          direction: getComputedStyle(input).direction,
          sync: input.style.getPropertyValue('--y2-slider-sync').trim(),
          image: getComputedStyle(input).backgroundImage,
        }
      })
      assert.equal(state.direction, 'rtl')
      // The controller reports the value's share, and the gradient runs to the left, from the
      // minimum's end, as the thumb does.
      assert.equal(state.sync, '25%')
      assert.match(state.image, /to left/)
      await page.context().close()
    })

    test('controller: importing the entry changes nothing', async () => {
      const page = await openPage(browser, range('value="60" min="0" max="100"'))
      const initial = await page.evaluate(() => document.documentElement.outerHTML)
      const pageErrors = []
      page.on('pageerror', error => pageErrors.push(error.message))
      await page.evaluate(() => import('/index.js').then(() => undefined))
      assert.equal(await page.evaluate(() => document.documentElement.outerHTML), initial, 'importing the entry changed the DOM')
      assert.equal(await fill(page), 'none')
      assert.deepEqual(pageErrors, [])
      await page.context().close()
    })
  })
}

test('controller: the controller module sets no timer', () => {
  const source = readFileSync(join(DIST, 'slider', 'slider.js'), 'utf8')
  assert.doesNotMatch(source, /\b(setTimeout|setInterval|requestAnimationFrame|requestIdleCallback)\b/)
})
