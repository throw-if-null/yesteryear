// Feature: the native TagInput. Boundary: the tag-input markup, dist/styles.css and createTagInput
// from dist/, loaded into a page of a real browser as a consumer loads them, and driven with
// trusted keyboard and pointer input through Playwright. Run `npm run build` first.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import * as playwright from 'playwright'

const DIST = fileURLToPath(new URL('../../../../dist/', import.meta.url))
assert.ok(existsSync(join(DIST, 'index.js')), 'dist/index.js is missing: run `npm run build` first')

const ORIGIN = 'http://ui.test'
const ENGINES = (process.env.UI_ENGINES ?? 'chromium').split(',').map(name => name.trim())

const canonical = (initial = 'retro, design-system') => `
  <div class="y2-tag-input" id="root">
    <ul class="y2-tag-input-list"></ul>
    <input class="y2-input y2-tag-input-entry" name="tags-entry" aria-label="Add a tag">
    <input type="hidden" class="y2-tag-input-hidden" name="tags" value="${initial}">
  </div>`

const pageHtml = body => `<!doctype html>
<html lang="en" data-palette="pastel">
<head>
  <meta charset="utf-8">
  <title>TagInput</title>
  <link rel="stylesheet" href="/styles.css">
</head>
<body style="margin: 0">${body}</body>
</html>`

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
  return { context, page }
}

const create = (page, selector = '#root', options) => page.evaluate(async ([selector, options]) => {
  const { createTagInput, YesteryearError } = await import('/index.js')
  const element = selector === null ? null : document.querySelector(selector)
  try {
    window.handles ??= {}
    window.handles[selector] = options === undefined ? createTagInput(element) : createTagInput(element, options)
    return null
  } catch (error) {
    return { isYesteryearError: error instanceof YesteryearError, category: error.category, code: error.code, message: error.message }
  }
}, [selector, options])

const destroy = (page, selector = '#root') => page.evaluate(selector => window.handles[selector].destroy(), selector)
const tags = (page, selector = '#root') => page.evaluate(selector => window.handles[selector].tags, selector)
const dispatchCapture = (page) => page.evaluate(() => {
  window.__events = []
  document.querySelector('#root').addEventListener('y2:tag-input-change', e => window.__events.push(e.detail.tags.slice()))
})
const capturedEvents = (page) => page.evaluate(() => window.__events)

for (const engine of ENGINES) {
  describe(engine, () => {
    let browser
    before(async () => { browser = await playwright[engine].launch() })
    after(async () => { await browser?.close() })

    test('initial chips render from the hidden value (trimmed, duplicates dropped)', async () => {
      const { context, page } = await openPage(browser, canonical('  retro , design-system , retro ,  '))
      await create(page)
      assert.equal(await page.locator('#root .y2-tag-input-tag').count(), 2)
      assert.deepEqual(await tags(page), ['retro', 'design-system'])
      assert.equal(await page.locator('#root .y2-tag-input-hidden').inputValue(), 'retro,design-system')
      await context.close()
    })

    test('typed add via Enter and comma splits multi-paste', async () => {
      const { context, page } = await openPage(browser, canonical(''))
      await create(page)
      await dispatchCapture(page)
      await page.fill('#root .y2-tag-input-entry', 'publishing')
      await page.press('#root .y2-tag-input-entry', 'Enter')
      assert.deepEqual(await tags(page), ['publishing'])
      assert.equal(await page.locator('#root .y2-tag-input-entry').inputValue(), '')
      // comma split via paste
      await page.fill('#root .y2-tag-input-entry', 'a, b , c')
      await page.press('#root .y2-tag-input-entry', 'Enter')
      assert.deepEqual(await tags(page), ['publishing', 'a', 'b', 'c'])
      const events = await capturedEvents(page)
      assert.ok(events.length >= 2)
      assert.deepEqual(events[events.length - 1], ['publishing', 'a', 'b', 'c'])
      await context.close()
    })

    test('Backspace on empty entry removes last tag', async () => {
      const { context, page } = await openPage(browser, canonical('one, two'))
      await create(page)
      await dispatchCapture(page)
      await page.click('#root .y2-tag-input-entry')
      await page.press('#root .y2-tag-input-entry', 'Backspace')
      assert.deepEqual(await tags(page), ['one'])
      const events = await capturedEvents(page)
      assert.deepEqual(events[events.length - 1], ['one'])
      await context.close()
    })

    test('remove button removes chip and moves focus (previous, else next, else entry)', async () => {
      const { context, page } = await openPage(browser, canonical('a, b, c'))
      await create(page)
      await dispatchCapture(page)
      // remove middle (b) -> focus previous remove button (a)
      const btns = page.locator('#root .y2-tag-input-remove')
      await btns.nth(1).click()
      assert.deepEqual(await tags(page), ['a', 'c'])
      // focus should be on first remove button (a's)
      const focused = await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('aria-label'))
      assert.equal(focused, 'Remove tag a')
      // remove first -> focus next (c)
      await page.locator('#root .y2-tag-input-remove').nth(0).click()
      assert.deepEqual(await tags(page), ['c'])
      const focused2 = await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('aria-label'))
      assert.equal(focused2, 'Remove tag c')
      // remove last -> focus entry
      await page.locator('#root .y2-tag-input-remove').nth(0).click()
      assert.deepEqual(await tags(page), [])
      const focused3 = await page.evaluate(() => document.activeElement === document.querySelector('#root .y2-tag-input-entry'))
      assert.equal(focused3, true)
      await context.close()
    })

    test('remove button works by keyboard (Enter/Space)', async () => {
      const { context, page } = await openPage(browser, canonical('a, b'))
      await create(page)
      await page.focus('#root .y2-tag-input-remove >> nth=0')
      await page.keyboard.press('Enter')
      assert.deepEqual(await tags(page), ['b'])
      await context.close()
    })

    test('duplicates are blocked interactively (no chip, no event); max keeps text', async () => {
      const { context, page } = await openPage(browser, canonical('a'))
      await create(page, '#root', { maxTags: 2 })
      await dispatchCapture(page)
      // duplicate
      await page.fill('#root .y2-tag-input-entry', 'a')
      await page.press('#root .y2-tag-input-entry', 'Enter')
      assert.deepEqual(await tags(page), ['a'])
      assert.equal(await page.locator('#root .y2-tag-input-entry').inputValue(), 'a')
      const events1 = await capturedEvents(page)
      assert.equal(events1.length, 0)
      // add new to reach max
      await page.fill('#root .y2-tag-input-entry', 'b')
      await page.press('#root .y2-tag-input-entry', 'Enter')
      assert.deepEqual(await tags(page), ['a', 'b'])
      // third new tag blocked, keeps text
      await page.fill('#root .y2-tag-input-entry', 'c')
      await page.press('#root .y2-tag-input-entry', 'Enter')
      assert.deepEqual(await tags(page), ['a', 'b'])
      assert.equal(await page.locator('#root .y2-tag-input-entry').inputValue(), 'c')
      const events2 = await capturedEvents(page)
      assert.equal(events2.length, 1)
      await context.close()
    })

    test('FormData carries tags comma-separated', async () => {
      const body = `<form id="f">
        <div class="y2-tag-input" id="root">
          <ul class="y2-tag-input-list"></ul>
          <input class="y2-input y2-tag-input-entry" name="tags-entry" aria-label="Add a tag">
          <input type="hidden" class="y2-tag-input-hidden" name="tags" value="value1,value2">
        </div>
        <button type="submit" id="s">Submit</button>
      </form>`
      const { context, page } = await openPage(browser, body)
      await create(page)
      const result = await page.evaluate(async () => {
        const form = document.getElementById('f')
        const data = new FormData(form)
        return data.get('tags')
      })
      assert.equal(result, 'value1,value2')
      await context.close()
    })

    test('programmatic addTag/removeTag strict raises', async () => {
      const { context, page } = await openPage(browser, canonical('a'))
      await create(page)
      const check = (fnName, arg) => page.evaluate(async ([fnName, arg]) => {
        try {
          window.handles['#root'][fnName](arg)
          return null
        } catch (e) {
          return { category: e.category, code: e.code }
        }
      }, [fnName, arg])
      // not-a-string
      assert.deepEqual(await check('addTag', 5), { category: 'invalid-argument', code: 'tag-input/not-a-string' })
      // empty
      assert.deepEqual(await check('addTag', '   '), { category: 'invalid-argument', code: 'tag-input/empty-tag' })
      // duplicate
      assert.deepEqual(await check('addTag', 'a'), { category: 'invalid-argument', code: 'tag-input/duplicate-tag' })
      // too many with max? no max here, so add b then c ok; test unknown remove
      assert.deepEqual(await check('removeTag', 'nope'), { category: 'invalid-argument', code: 'tag-input/unknown-tag' })
      assert.deepEqual(await check('removeTag', 5), { category: 'invalid-argument', code: 'tag-input/not-a-string' })
      // programmatic does not dispatch event
      await dispatchCapture(page)
      await page.evaluate(() => window.handles['#root'].addTag('b'))
      assert.deepEqual(await tags(page), ['a', 'b'])
      const events = await capturedEvents(page)
      assert.equal(events.length, 0)
      await page.evaluate(() => window.handles['#root'].removeTag('b'))
      assert.deepEqual(await tags(page), ['a'])
      const events2 = await capturedEvents(page)
      assert.equal(events2.length, 0)
      await context.close()
    })

    test('programmatic max raises too-many-tags', async () => {
      const { context, page } = await openPage(browser, canonical(''))
      await create(page, '#root', { maxTags: 1 })
      await page.evaluate(() => window.handles['#root'].addTag('a'))
      const res = await page.evaluate(async () => {
        try { window.handles['#root'].addTag('b'); return null }
        catch (e) { return { category: e.category, code: e.code } }
      })
      assert.deepEqual(res, { category: 'invalid-argument', code: 'tag-input/too-many-tags' })
      await context.close()
    })

    test('validation raises leave DOM unchanged', async () => {
      const cases = [
        { mutate: (html) => html.replace('y2-tag-input', 'y2-foo'), code: 'tag-input/not-a-tag-input' },
      ]
      // not-a-tag-input
      {
        const { context, page } = await openPage(browser, `<div class="y2-foo" id="root"><ul class="y2-tag-input-list"></ul><input class="y2-input y2-tag-input-entry" aria-label="x"><input type="hidden" class="y2-tag-input-hidden" name="tags" value="a"></div>`)
        const before = await page.evaluate(() => document.getElementById('root').outerHTML)
        const err = await create(page)
        assert.deepEqual(err, { isYesteryearError: true, category: 'invalid-markup', code: 'tag-input/not-a-tag-input', message: err.message })
        const after = await page.evaluate(() => document.getElementById('root').outerHTML)
        assert.equal(after, before)
        await context.close()
      }
      // missing entry
      {
        const { context, page } = await openPage(browser, `<div class="y2-tag-input" id="root"><ul class="y2-tag-input-list"></ul><input type="hidden" class="y2-tag-input-hidden" name="tags" value="a"></div>`)
        const err = await create(page)
        assert.equal(err.code, 'tag-input/missing-entry')
        await context.close()
      }
      // missing list
      {
        const { context, page } = await openPage(browser, `<div class="y2-tag-input" id="root"><input class="y2-input y2-tag-input-entry" aria-label="x"><input type="hidden" class="y2-tag-input-hidden" name="tags" value="a"></div>`)
        const err = await create(page)
        assert.equal(err.code, 'tag-input/missing-list')
        await context.close()
      }
      // invalid hidden
      {
        const { context, page } = await openPage(browser, `<div class="y2-tag-input" id="root"><ul class="y2-tag-input-list"></ul><input class="y2-input y2-tag-input-entry" aria-label="x"><input class="y2-tag-input-hidden" name="tags" value="a"></div>`)
        const err = await create(page)
        assert.equal(err.code, 'tag-input/invalid-hidden')
        await context.close()
      }
      // invalid option
      {
        const { context, page } = await openPage(browser, canonical(''))
        const err = await create(page, '#root', { maxTags: 0 })
        assert.equal(err.code, 'tag-input/invalid-option')
        await context.close()
      }
      // invalid option (non-object)
      {
        const { context, page } = await openPage(browser, canonical(''))
        const err = await create(page, '#root', 5)
        assert.equal(err.code, 'tag-input/invalid-option')
        await context.close()
      }
      // already enhanced
      {
        const { context, page } = await openPage(browser, canonical(''))
        await create(page)
        const before = await page.evaluate(() => document.getElementById('root').outerHTML)
        const err = await create(page)
        assert.equal(err.code, 'tag-input/already-enhanced')
        const after = await page.evaluate(() => document.getElementById('root').outerHTML)
        assert.equal(after, before)
        await context.close()
      }
      // realm rejection
      {
        const { context, page } = await openPage(browser, canonical(''))
        const err = await page.evaluate(async () => {
          const { createTagInput, YesteryearError } = await import('/index.js')
          const doc = document.implementation.createHTMLDocument()
          const el = doc.createElement('div')
          el.className = 'y2-tag-input'
          el.innerHTML = `<ul class="y2-tag-input-list"></ul><input class="y2-input y2-tag-input-entry" aria-label="x">`
          try { createTagInput(el); return null } catch (e) { return { code: e.code } }
        })
        assert.equal(err.code, 'yesteryear/unsupported-realm')
        await context.close()
      }
    })

    test('destroy is idempotent, handle raises afterwards, recreate works', async () => {
      const { context, page } = await openPage(browser, canonical('a, b'))
      await create(page)
      await destroy(page)
      // chips remain
      assert.equal(await page.locator('#root .y2-tag-input-tag').count(), 2)
      // handle raises
      const res = await page.evaluate(async () => {
        try { window.handles['#root'].tags; return null } catch (e) { return { code: e.code } }
      })
      assert.equal(res.code, 'tag-input/destroyed')
      const res2 = await page.evaluate(async () => {
        try { window.handles['#root'].addTag('c'); return null } catch (e) { return { code: e.code } }
      })
      assert.equal(res2.code, 'tag-input/destroyed')
      // idempotent
      await page.evaluate(() => window.handles['#root'].destroy())
      // recreate
      const err = await create(page)
      assert.equal(err, null)
      assert.deepEqual(await tags(page), ['a', 'b'])
      await context.close()
    })

    test('event fires only for user-initiated changes', async () => {
      const { context, page } = await openPage(browser, canonical(''))
      await create(page)
      await dispatchCapture(page)
      await page.evaluate(() => window.handles['#root'].addTag('x'))
      let events = await capturedEvents(page)
      assert.equal(events.length, 0)
      await page.fill('#root .y2-tag-input-entry', 'y')
      await page.press('#root .y2-tag-input-entry', 'Enter')
      events = await capturedEvents(page)
      assert.equal(events.length, 1)
      assert.deepEqual(events[0], ['x', 'y'])
      // programmatic remove no event
      await page.evaluate(() => window.handles['#root'].removeTag('x'))
      events = await capturedEvents(page)
      assert.equal(events.length, 1)
      await context.close()
    })

    test('comma in typed text splits', async () => {
      const { context, page } = await openPage(browser, canonical(''))
      await create(page)
      await page.fill('#root .y2-tag-input-entry', 'p,q')
      await page.waitForTimeout(50)
      assert.deepEqual(await tags(page), ['p', 'q'])
      await context.close()
    })

    test('chip and remove-button CSS contract', async () => {
      const { context, page } = await openPage(browser, canonical('a'))
      await create(page)
      const chip = await page.evaluate(() => {
        const el = document.querySelector('.y2-tag-input-tag')
        const s = getComputedStyle(el)
        return { display: s.display, padding: s.padding, borderRadius: s.borderRadius, backgroundColor: s.backgroundColor, fontSize: s.fontSize }
      })
      assert.equal(chip.display, 'inline-flex')
      assert.equal(chip.padding, '0px 4px 0px 8px')
      assert.equal(chip.borderRadius, '4px')
      assert.equal(chip.fontSize, '12px')
      const remove = await page.evaluate(() => {
        const el = document.querySelector('.y2-tag-input-remove')
        const s = getComputedStyle(el)
        return { display: s.display, padding: s.padding, color: s.color, cursor: s.cursor, borderRadius: s.borderRadius }
      })
      assert.equal(remove.display, 'flex')
      assert.equal(remove.padding, '4px')
      assert.equal(remove.cursor, 'pointer')
      assert.equal(remove.borderRadius, '4px')
      const wrapper = await page.evaluate(() => {
        const el = document.querySelector('.y2-tag-input')
        const s = getComputedStyle(el)
        return { display: s.display, flexWrap: s.flexWrap, gap: s.gap, backgroundColor: s.backgroundColor }
      })
      assert.equal(wrapper.display, 'flex')
      assert.equal(wrapper.flexWrap, 'wrap')
      assert.equal(wrapper.gap, '4px')
      // focus-within ring: check outline on focus
      await page.focus('.y2-tag-input-entry')
      const ring = await page.evaluate(() => {
        const el = document.querySelector('.y2-tag-input')
        const s = getComputedStyle(el)
        return { outline: s.outline, outlineWidth: s.outlineWidth }
      })
      assert.equal(ring.outlineWidth, '2px')
      await context.close()
    })
  })
}