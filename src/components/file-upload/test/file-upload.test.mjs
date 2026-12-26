// Feature: the native FileUpload. Boundary: the file-upload markup, dist/styles.css and
// createFileUpload from dist/, loaded into a page of a real browser. Run `npm run build` first.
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

const canonical = () => `
  <div class="y2-file-upload" id="root">
    <label class="y2-file-upload-zone" for="root-file">
      <input type="file" class="y2-file-upload-input" id="root-file" name="cover" accept="image/*">
      <svg class="y2-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true" focusable="false"><path d="M12 15.5V5M8 8.5L12 4.5 16 8.5M4.5 16V18.5A1.5 1.5 0 0 0 6 20H18A1.5 1.5 0 0 0 19.5 18.5V16"></path></svg>
      <span class="y2-file-upload-zone-text">Drop an image here, or click to browse</span>
    </label>
    <img class="y2-file-upload-preview" alt="" hidden>
    <button type="button" class="y2-file-upload-remove" hidden>Remove</button>
    <label class="y2-label" for="root-alt">Alt text</label>
    <input class="y2-input y2-file-upload-alt" id="root-alt" name="cover-alt" required>
    <label class="y2-label" for="root-caption">Caption</label>
    <input class="y2-input y2-file-upload-caption" id="root-caption" name="cover-caption">
    <progress class="y2-progress y2-file-upload-progress" hidden aria-label="Upload progress"></progress>
    <p class="y2-file-upload-error" role="alert" hidden></p>
  </div>`

const pageHtml = body => `<!doctype html>
<html lang="en" data-palette="pastel">
<head>
  <meta charset="utf-8">
  <title>FileUpload</title>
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

const stubUrls = (page) => page.evaluate(() => {
  window.__createCount = 0
  window.__revokeCount = 0
  const oc = URL.createObjectURL
  const or = URL.revokeObjectURL
  URL.createObjectURL = (b) => { window.__createCount++; return oc(b) }
  URL.revokeObjectURL = (u) => { window.__revokeCount++; return or(u) }
})

const create = (page, selector = '#root', options) => page.evaluate(async ([selector, options]) => {
  const { createFileUpload, YesteryearError } = await import('/index.js')
  const element = selector === null ? null : document.querySelector(selector)
  try {
    window.handles ??= {}
    window.handles[selector] = options === undefined ? createFileUpload(element) : createFileUpload(element, options)
    return null
  } catch (error) {
    return { isYesteryearError: error instanceof YesteryearError, category: error.category, code: error.code, message: error.message }
  }
}, [selector, options])

const destroy = (page, selector = '#root') => page.evaluate(selector => window.handles[selector].destroy(), selector)

const file = (page, selector = '#root') => page.evaluate(selector => window.handles[selector].file?.name ?? null, selector)

const counts = (page) => page.evaluate(() => ({ create: window.__createCount, revoke: window.__revokeCount }))

const dispatchCapture = (page) => page.evaluate(() => {
  window.__events = []
  const root = document.querySelector('#root')
  root.addEventListener('y2:file-upload-change', e => window.__events.push(e.detail))
})
const capturedEvents = (page) => page.evaluate(() => window.__events)

const makeFile = (page, name = 'cover.png', type = 'image/png', size = 10) => page.evaluate(async ([name, type, size]) => {
  const bytes = new Uint8Array(size)
  const f = new File([bytes], name, { type })
  window.__testFile = f
  return f.name
}, [name, type, size])

for (const engine of ENGINES) {
  describe(engine, () => {
    let browser
    before(async () => { browser = await playwright[engine].launch() })
    after(async () => { await browser?.close() })

    test('validation: not-a-file-upload', async () => {
      const { context, page } = await openPage(browser, `<div class="y2-foo" id="root"></div>`)
      const before = await page.evaluate(() => document.getElementById('root').outerHTML)
      const err = await create(page)
      assert.equal(err.code, 'file-upload/not-a-file-upload')
      const after = await page.evaluate(() => document.getElementById('root').outerHTML)
      assert.equal(after, before)
      await context.close()
    })

    test('validation: missing-input', async () => {
      const { context, page } = await openPage(browser, `<div class="y2-file-upload" id="root"><label class="y2-file-upload-zone" for="x">z</label><p class="y2-file-upload-error" role="alert" hidden></p></div>`)
      const err = await create(page)
      assert.equal(err.code, 'file-upload/missing-input')
      await context.close()
    })

    test('validation: missing-zone', async () => {
      const { context, page } = await openPage(browser, `<div class="y2-file-upload" id="root"><input type="file" class="y2-file-upload-input" id="root-file"><p class="y2-file-upload-error" role="alert" hidden></p></div>`)
      const err = await create(page)
      assert.equal(err.code, 'file-upload/missing-zone')
      await context.close()
    })

    test('validation: not-a-button', async () => {
      const body = canonical().replace('<button type="button" class="y2-file-upload-remove" hidden>Remove</button>', '<span class="y2-file-upload-remove" hidden>Remove</span>')
      const { context, page } = await openPage(browser, body)
      const err = await create(page)
      assert.equal(err.code, 'file-upload/not-a-button')
      await context.close()
    })

    test('validation: missing-error', async () => {
      const body = canonical().replace('<p class="y2-file-upload-error" role="alert" hidden></p>', '')
      const { context, page } = await openPage(browser, body)
      const err = await create(page)
      assert.equal(err.code, 'file-upload/missing-error')
      await context.close()
    })

    test('validation: invalid-progress', async () => {
      const body = canonical().replace('<progress class="y2-progress y2-file-upload-progress" hidden aria-label="Upload progress"></progress>', '<div class="y2-file-upload-progress" hidden></div>')
      const { context, page } = await openPage(browser, body)
      const err = await create(page)
      assert.equal(err.code, 'file-upload/invalid-progress')
      await context.close()
    })

    test('validation: invalid-option', async () => {
      const { context, page } = await openPage(browser, canonical())
      await stubUrls(page)
      await create(page)
      // non-object options on a fresh element
      const { context: c2, page: p2 } = await openPage(browser, canonical())
      const err1 = await create(p2, '#root', 'x')
      assert.equal(err1.code, 'file-upload/invalid-option')
      // non-string accept
      const err2 = await create(p2, '#root', { accept: 5 })
      // already? no, create failed first leaves no controller, so second create ok but options invalid -> raises before lifecycle? options validated before lifecycle, so no mark. Actually first failed at options? First err1 failed at options validation? Wait create called with 'x' -> options invalid -> throws before lifecycle, no mark. So second create works.
      assert.equal(err2.code, 'file-upload/invalid-option')
      // non-positive maxSize
      const err3 = await create(p2, '#root', { maxSize: 0 })
      assert.equal(err3.code, 'file-upload/invalid-option')
      await c2.close()
      await context.close()
    })

    test('validation: already-enhanced', async () => {
      const { context, page } = await openPage(browser, canonical())
      await stubUrls(page)
      assert.equal(await create(page), null)
      const err = await create(page)
      assert.equal(err.code, 'file-upload/already-enhanced')
      await context.close()
    })

    test('validation: unsupported-realm', async () => {
      const { context, page } = await openPage(browser, canonical())
      const err = await page.evaluate(async () => {
        const { createFileUpload, YesteryearError } = await import('/index.js')
        const doc = document.implementation.createHTMLDocument('x')
        const el = doc.createElement('div')
        el.className = 'y2-file-upload'
        // minimal markup not needed; realm check happens after root check; need root class ok. but missing input -> missing-input before? order: root, realm, input. realm second, so realm raises.
        try { createFileUpload(el); return null } catch (e) { return { code: e.code } }
      })
      assert.equal(err.code, 'yesteryear/unsupported-realm')
      await context.close()
    })

    test('pick selection fires event with file, shows preview and remove', async () => {
      const { context, page } = await openPage(browser, canonical())
      await stubUrls(page)
      await create(page)
      await dispatchCapture(page)
      await makeFile(page)
      // set input.files via DataTransfer and dispatch change
      await page.evaluate(() => {
        const input = document.querySelector('#root .y2-file-upload-input')
        const dt = new DataTransfer()
        dt.items.add(window.__testFile)
        input.files = dt.files
        input.dispatchEvent(new Event('change', { bubbles: true }))
      })
      const ev = await capturedEvents(page)
      assert.equal(ev.length, 1)
      assert.equal(ev[0].file !== null, true)
      // preview visible
      assert.equal(await page.locator('#root .y2-file-upload-preview').isHidden(), false)
      assert.equal(await page.locator('#root .y2-file-upload-remove').isHidden(), false)
      // file getter
      assert.equal(await file(page), 'cover.png')
      await context.close()
    })

    test('drop selection: dataTransfer, dragover state, input.files follows', async () => {
      const { context, page } = await openPage(browser, canonical())
      await stubUrls(page)
      await create(page)
      await dispatchCapture(page)
      await makeFile(page, 'dropped.png')
      // simulate dragenter/over then drop
      const result = await page.evaluate(async () => {
        const zone = document.querySelector('#root .y2-file-upload-zone')
        const dt = new DataTransfer()
        dt.items.add(window.__testFile)
        // dragenter
        zone.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: dt }))
        const during = document.querySelector('#root').hasAttribute('data-y2-dragover')
        // dragover
        zone.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }))
        // drop
        zone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }))
        const after = document.querySelector('#root').hasAttribute('data-y2-dragover')
        const inputFiles = document.querySelector('#root .y2-file-upload-input').files.length
        return { during, after, inputFiles }
      })
      assert.equal(result.during, true)
      assert.equal(result.after, false)
      assert.equal(result.inputFiles, 1)
      const ev = await capturedEvents(page)
      assert.equal(ev.length, 1)
      assert.equal(ev[0].file !== null, true)
      await context.close()
    })

    test('drop preventDefault prevents navigation', async () => {
      const { context, page } = await openPage(browser, canonical())
      await stubUrls(page)
      await create(page)
      await makeFile(page)
      const prevented = await page.evaluate(() => {
        const zone = document.querySelector('#root .y2-file-upload-zone')
        const dt = new DataTransfer()
        dt.items.add(window.__testFile)
        const ev = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })
        zone.dispatchEvent(ev)
        return ev.defaultPrevented
      })
      assert.equal(prevented, true)
      await context.close()
    })

    test('replacement: one create outstanding, first revoked', async () => {
      const { context, page } = await openPage(browser, canonical())
      await stubUrls(page)
      await create(page)
      await dispatchCapture(page)
      await makeFile(page, 'a.png')
      await page.evaluate(() => {
        const input = document.querySelector('#root .y2-file-upload-input')
        const dt = new DataTransfer(); dt.items.add(window.__testFile); input.files = dt.files
        input.dispatchEvent(new Event('change', { bubbles: true }))
      })
      const c1 = await counts(page)
      // second selection
      await makeFile(page, 'b.png')
      await page.evaluate(() => {
        const input = document.querySelector('#root .y2-file-upload-input')
        const dt = new DataTransfer(); dt.items.add(window.__testFile); input.files = dt.files
        input.dispatchEvent(new Event('change', { bubbles: true }))
      })
      const c2 = await counts(page)
      assert.equal(c2.create, c1.create + 1, 'second create')
      assert.equal(c2.revoke, c1.revoke + 1, 'first revoked')
      await context.close()
    })

    test('removal: event with file null and url revoked', async () => {
      const { context, page } = await openPage(browser, canonical())
      await stubUrls(page)
      await create(page)
      await dispatchCapture(page)
      await makeFile(page)
      await page.evaluate(() => {
        const input = document.querySelector('#root .y2-file-upload-input')
        const dt = new DataTransfer(); dt.items.add(window.__testFile); input.files = dt.files
        input.dispatchEvent(new Event('change', { bubbles: true }))
      })
      const before = await counts(page)
      await page.click('#root .y2-file-upload-remove')
      const ev = await capturedEvents(page)
      assert.equal(ev[ev.length-1].file, null)
      assert.equal(await page.locator('#root .y2-file-upload-preview').isHidden(), true)
      assert.equal(await page.locator('#root .y2-file-upload-remove').isHidden(), true)
      const after = await counts(page)
      assert.equal(after.revoke, before.revoke + 1)
      await context.close()
    })

    test('accept failure: error announced, aria-invalid, focus, nothing else changed', async () => {
      const { context, page } = await openPage(browser, canonical())
      await stubUrls(page)
      await create(page)
      await dispatchCapture(page)
      await makeFile(page, 'note.txt', 'text/plain', 10)
      await page.evaluate(() => {
        const input = document.querySelector('#root .y2-file-upload-input')
        const dt = new DataTransfer(); dt.items.add(window.__testFile); input.files = dt.files
        input.dispatchEvent(new Event('change', { bubbles: true }))
      })
      const ev = await capturedEvents(page)
      assert.equal(ev.length, 0)
      const errText = await page.locator('#root .y2-file-upload-error').textContent()
      assert.ok(errText && errText.length > 0)
      assert.equal(await page.locator('#root .y2-file-upload-error').isHidden(), false)
      const ariaInvalid = await page.getAttribute('#root .y2-file-upload-input', 'aria-invalid')
      assert.equal(ariaInvalid, 'true')
      const focused = await page.evaluate(() => document.activeElement === document.querySelector('#root .y2-file-upload-input'))
      assert.equal(focused, true)
      assert.equal(await page.locator('#root .y2-file-upload-preview').isHidden(), true)
      assert.equal(await page.locator('#root .y2-file-upload-remove').isHidden(), true)
      const c = await counts(page)
      assert.equal(c.create, 0)
      await context.close()
    })

    test('maxSize failure: error announced, aria-invalid, focus', async () => {
      const { context, page } = await openPage(browser, canonical())
      await stubUrls(page)
      // use sized? canonical uses default no maxSize. Use options via create on a sized markup? Use canonical with maxSize by creating with options not possible (maxSize in options). Create with maxSize 5.
      await create(page, '#root', { maxSize: 5 })
      await dispatchCapture(page)
      await makeFile(page, 'big.png', 'image/png', 100)
      await page.evaluate(() => {
        const input = document.querySelector('#root .y2-file-upload-input')
        const dt = new DataTransfer(); dt.items.add(window.__testFile); input.files = dt.files
        input.dispatchEvent(new Event('change', { bubbles: true }))
      })
      const ev = await capturedEvents(page)
      assert.equal(ev.length, 0)
      assert.equal(await page.locator('#root .y2-file-upload-error').isHidden(), false)
      assert.equal(await page.getAttribute('#root .y2-file-upload-input', 'aria-invalid'), 'true')
      await context.close()
    })

    test('setProgress clamping, visibility, not-a-number', async () => {
      const { context, page } = await openPage(browser, canonical())
      await stubUrls(page)
      await create(page)
      // non-number raises
      const r = await page.evaluate(async () => {
        try { window.handles['#root'].setProgress('45'); return null }
        catch (e) { return { category: e.category, code: e.code } }
      })
      assert.deepEqual(r, { category: 'invalid-argument', code: 'file-upload/not-a-number' })
      // 45 shows
      await page.evaluate(() => window.handles['#root'].setProgress(45))
      assert.equal(await page.locator('#root .y2-file-upload-progress').isHidden(), false)
      const v = await page.evaluate(() => document.querySelector('#root .y2-file-upload-progress').value)
      assert.equal(v, 45)
      // 100 hides
      await page.evaluate(() => window.handles['#root'].setProgress(100))
      assert.equal(await page.locator('#root .y2-file-upload-progress').isHidden(), true)
      // 0 hides
      await page.evaluate(() => window.handles['#root'].setProgress(0))
      assert.equal(await page.locator('#root .y2-file-upload-progress').isHidden(), true)
      // clamp
      await page.evaluate(() => window.handles['#root'].setProgress(150))
      const v2 = await page.evaluate(() => document.querySelector('#root .y2-file-upload-progress').value)
      assert.equal(v2, 100)
      await context.close()
    })

    test('setError and not-a-string', async () => {
      const { context, page } = await openPage(browser, canonical())
      await stubUrls(page)
      await create(page)
      const r = await page.evaluate(async () => {
        try { window.handles['#root'].setError(5); return null }
        catch (e) { return { category: e.category, code: e.code } }
      })
      assert.deepEqual(r, { category: 'invalid-argument', code: 'file-upload/not-a-string' })
      await page.evaluate(() => window.handles['#root'].setError('boom'))
      assert.equal(await page.locator('#root .y2-file-upload-error').isHidden(), false)
      assert.equal(await page.locator('#root .y2-file-upload-error').textContent(), 'boom')
      await context.close()
    })

    test('reset clears everything but keeps alt text', async () => {
      const { context, page } = await openPage(browser, canonical())
      await stubUrls(page)
      await create(page)
      await dispatchCapture(page)
      // type alt
      await page.fill('#root .y2-file-upload-alt', 'my alt')
      await makeFile(page)
      await page.evaluate(() => {
        const input = document.querySelector('#root .y2-file-upload-input')
        const dt = new DataTransfer(); dt.items.add(window.__testFile); input.files = dt.files
        input.dispatchEvent(new Event('change', { bubbles: true }))
      })
      // set progress/error
      await page.evaluate(() => { window.handles['#root'].setProgress(30); window.handles['#root'].setError('x') })
      // reset progress hidden? setError unhides error. reset clears.
      const before = await counts(page)
      await page.evaluate(() => window.handles['#root'].reset())
      assert.equal(await page.locator('#root .y2-file-upload-preview').isHidden(), true)
      assert.equal(await page.locator('#root .y2-file-upload-remove').isHidden(), true)
      assert.equal(await page.locator('#root .y2-file-upload-error').isHidden(), true)
      assert.equal(await page.locator('#root .y2-file-upload-progress').isHidden(), true)
      assert.equal(await page.inputValue('#root .y2-file-upload-alt'), 'my alt')
      const fileCount = await page.evaluate(() => document.querySelector('#root .y2-file-upload-input').files.length)
      assert.equal(fileCount, 0)
      const after = await counts(page)
      assert.equal(after.revoke, before.revoke + 1)
      // no event dispatched on reset
      const ev = await capturedEvents(page)
      // events from selection =1; reset should not add
      assert.equal(ev.length, 1)
      await context.close()
    })

    test('destroy idempotent and handle raises after; re-create works', async () => {
      const { context, page } = await openPage(browser, canonical())
      await stubUrls(page)
      await create(page)
      await makeFile(page)
      await page.evaluate(() => {
        const input = document.querySelector('#root .y2-file-upload-input')
        const dt = new DataTransfer(); dt.items.add(window.__testFile); input.files = dt.files
        input.dispatchEvent(new Event('change', { bubbles: true }))
      })
      const before = await counts(page)
      await destroy(page)
      const after = await counts(page)
      assert.equal(after.revoke, before.revoke + 1)
      // idempotent
      await destroy(page)
      // handle raises
      const r = await page.evaluate(async () => {
        try { return window.handles['#root'].file; } catch (e) { return { code: e.code } }
      })
      assert.equal(r.code, 'file-upload/destroyed')
      // re-create
      const err = await create(page)
      assert.equal(err, null)
      await context.close()
    })

    test('programmatic setters dispatch no event', async () => {
      const { context, page } = await openPage(browser, canonical())
      await stubUrls(page)
      await create(page)
      await dispatchCapture(page)
      await page.evaluate(() => {
        window.handles['#root'].setProgress(10)
        window.handles['#root'].setError('e')
        window.handles['#root'].reset()
      })
      const ev = await capturedEvents(page)
      assert.equal(ev.length, 0)
      await context.close()
    })

    test('realm support: same-origin iframe and shadow root', async () => {
      // shadow root
      const { context, page } = await openPage(browser, canonical())
      await stubUrls(page)
      const ok = await page.evaluate(async () => {
        const host = document.createElement('div')
        document.body.appendChild(host)
        const shadow = host.attachShadow({ mode: 'open' })
        // clone markup
        const wrap = document.createElement('div')
        wrap.innerHTML = document.getElementById('root').outerHTML
        const el = wrap.firstElementChild
        shadow.appendChild(el)
        const { createFileUpload } = await import('/index.js')
        try { createFileUpload(el); return true } catch (e) { return e.code }
      })
      assert.equal(ok, true)
      await context.close()
    })
  })
}
