// Feature: examples/react — the React integration fixture (UI-042). Boundary: the fixture page,
// built by Vite from this folder in development mode (Strict Mode double-invokes effects only
// there) and served from a real HTTP server beside the build output in dist/, in Playwright's
// browsers. Contract: the state React renders (the classes and the remount button), the state the
// native controllers own (`aria-pressed`, the dialog's `open`), the `y2:toggle-change` events a
// document listener receives, and the page's uncaught errors. Run `npm run build` first.
//
// Criteria (docs/framework-independent-migration.md 5.4, SPA; D-03, D-08, D-24):
// - strict-mode-toggle-one-event-per-click: Given the app mounted under Strict Mode; When one
//   click; Then one `y2:toggle-change`, `aria-pressed` follows, and no error was raised.
// - strict-mode-dialog-open-and-close: Given the app mounted under Strict Mode; When the trigger
//   is clicked and the footer button clicked; Then the dialog opens as a modal and closes.
// - remount-fresh-controller-one-event: Given a pressed toggle was remounted; When the app's data
//   is re-applied and one click follows; Then the state follows the app's data and exactly one
//   event per click.
// - props-update-syncs-without-event: Given the app changes its data without a click; Then
//   `aria-pressed` follows through `setPressed` and no `y2:toggle-change` is dispatched.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join, resolve, sep } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import * as playwright from 'playwright'
import { build } from 'vite'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const HERE = fileURLToPath(new URL('.', import.meta.url))
const DIST = join(ROOT, 'dist')
assert.ok(existsSync(join(DIST, 'index.js')), 'dist/index.js is missing: run `npm run build` first')

const ENGINES = (process.env.UI_ENGINES ?? 'chromium').split(',').map(name => name.trim())

// The fixture's build output is not committed; each run builds it beside the repo and removes it.
const OUT = mkdtempSync(join(tmpdir(), 'y2-react-fixture-'))
await build({
  root: HERE,
  configFile: join(HERE, 'vite.config.ts'),
  // React's development build, in which Strict Mode invokes effects as setup, cleanup, setup.
  // `mode` alone does not choose it: a build replaces `process.env.NODE_ENV` with "production"
  // whatever the mode is.
  define: { 'process.env.NODE_ENV': JSON.stringify('development') },
  build: { outDir: OUT, emptyOutDir: true },
  logLevel: 'warn',
})

after(() => rmSync(OUT, { recursive: true, force: true }))

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
}

// Serves the fixture's build output at the root and the package's build output under /ui/, where
// the page's stylesheet lives.
function startServer() {
  const server = createServer((req, res) => {
    const { pathname } = new URL(req.url, 'http://127.0.0.1')
    let file = null
    if (pathname === '/' || pathname === '/index.html') {
      file = join(OUT, 'index.html')
    } else if (pathname.startsWith('/assets/')) {
      const candidate = join(OUT, pathname.slice(1))
      file = resolve(candidate).startsWith(resolve(OUT) + sep) && existsSync(candidate) ? candidate : null
    } else if (pathname.startsWith('/ui/')) {
      const candidate = join(DIST, pathname.slice('/ui/'.length))
      file = resolve(candidate).startsWith(resolve(DIST) + sep) && existsSync(candidate) ? candidate : null
    }
    if (file === null) {
      res.writeHead(404)
      res.end()
      return
    }
    res.writeHead(200, { 'content-type': CONTENT_TYPES[extname(file)] ?? 'application/octet-stream' })
    res.end(readFileSync(file))
  })
  return new Promise(resolvePromise => {
    server.listen(0, '127.0.0.1', () => resolvePromise({
      server,
      origin: `http://127.0.0.1:${server.address().port}`,
    }))
  })
}

async function stopServer(harness) {
  harness.server.closeAllConnections()
  await new Promise(resolvePromise => harness.server.close(resolvePromise))
}

// Opens the fixture page and records every uncaught error of the page. A second `create*` on a
// marked element raises `invalid-state` inside an effect, and Strict Mode replays setup only
// after cleanup, so an empty record is the boundary's evidence that the replay left one live
// controller instead of a rejected second one.
async function openFixture(context, harness) {
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(`${harness.origin}/`)
  await page.waitForFunction(() => document.querySelector('.y2-toggle') !== null, null, { timeout: 5000 })
  return { page, errors }
}

// The document listener survives every remount, so it counts the events of the page, not of one
// element.
function recordChanges(page) {
  return page.evaluate(() => {
    window.changes = []
    document.addEventListener('y2:toggle-change', event => window.changes.push(event.detail.pressed))
  })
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

    test('strict-mode-toggle-one-event-per-click: under Strict Mode one click is one event on one controller', async () => {
      const harness = await startServer()
      try {
        const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
        const { page, errors } = await openFixture(context, harness)
        await recordChanges(page)

        await page.click('.y2-toggle')
        assert.equal(await page.getAttribute('.y2-toggle', 'aria-pressed'), 'true')
        assert.deepEqual(await page.evaluate(() => window.changes), [true])
        assert.deepEqual(errors, [], 'the page raised an error (a second create* rejected the replay?)')
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('strict-mode-dialog-open-and-close: under Strict Mode the trigger and the form close it', async () => {
      const harness = await startServer()
      try {
        const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
        const { page, errors } = await openFixture(context, harness)

        await page.click('button[commandfor="confirm"]')
        await page.waitForFunction(() => document.querySelector('dialog.y2-dialog')?.open === true, null, { timeout: 5000 })
        assert.equal(await page.evaluate(() => document.querySelector('dialog.y2-dialog').matches(':modal')), true)
        await page.getByRole('button', { name: 'Cancel' }).click()
        await page.waitForFunction(() => document.querySelector('dialog.y2-dialog')?.open === false, null, { timeout: 5000 })
        assert.deepEqual(errors, [], 'the page raised an error (a second create* rejected the replay?)')
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('remount-fresh-controller-one-event: a remounted toggle follows the app\'s data and one click is one event', async () => {
      const harness = await startServer()
      try {
        const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
        const { page, errors } = await openFixture(context, harness)
        await recordChanges(page)

        await page.click('.y2-toggle')
        assert.deepEqual(await page.evaluate(() => window.changes), [true])

        await page.getByRole('button', { name: 'Remount' }).click()
        // The fresh element renders `aria-pressed="false"` and the app re-applies its data
        // through the fresh handle, with no event.
        await page.waitForFunction(() => document.querySelector('.y2-toggle')?.getAttribute('aria-pressed') === 'true', null, { timeout: 5000 })
        assert.deepEqual(await page.evaluate(() => window.changes), [true])

        await page.click('.y2-toggle')
        assert.equal(await page.getAttribute('.y2-toggle', 'aria-pressed'), 'false')
        assert.deepEqual(await page.evaluate(() => window.changes), [true, false])
        assert.deepEqual(errors, [])
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('otel-bridge-example: a y2: transition is a span with its attributes, and a consumer reaction nests under it', async () => {
      const harness = await startServer()
      try {
        const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
        const { page, errors } = await openFixture(context, harness)

        await page.click('button.y2-toggle:not([value])')
        await page.click('button[value="bold"]')
        const spans = await page.evaluate(() => window.y2Spans())
        const toggle = spans.find(span => span.name === 'y2.toggle.change')
        const group = spans.find(span => span.name === 'y2.toggle-group.change')
        const toast = spans.find(span => span.name === 'y2.toast.announce' && span.attributes['y2.trigger'] === 'favorites-toggle')
        assert.ok(toggle, 'no span for y2:toggle-change')
        assert.ok(group, 'no span for y2:toggle-group-change')
        assert.deepEqual(
          { component: toggle.attributes['y2.component'], transition: toggle.attributes['y2.transition'], pressed: toggle.attributes['y2.detail.pressed'] },
          { component: 'toggle', transition: 'change', pressed: true },
        )
        assert.deepEqual(
          { component: group.attributes['y2.component'], transition: group.attributes['y2.transition'], value: group.attributes['y2.detail.value'] },
          { component: 'toggle-group', transition: 'change', value: '["bold"]' },
        )
        // The toast the consumer announced from its y2:toggle-change listener is the toggle's child.
        assert.ok(toast, 'no toast span')
        assert.equal(toast.parentSpanId, toggle.spanId)
        assert.deepEqual(errors, [])
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('otel-error-observability: a caught YesteryearError records the exception and an error status with category and code', async () => {
      const harness = await startServer()
      try {
        const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
        const { page, errors } = await openFixture(context, harness)

        await page.click('#raise-error')
        const spans = await page.evaluate(() => window.y2Spans())
        const error = spans.find(span => span.name === 'y2.error')
        assert.ok(error, 'no error span')
        assert.equal(error.attributes['y2.component'], 'toggle')
        assert.equal(error.attributes['y2.category'], 'invalid-markup')
        assert.equal(error.attributes['y2.code'], 'toggle/not-a-button')
        // SpanStatusCode.ERROR is 2, and the exception is an event of the span.
        assert.equal(error.status, 2)
        assert.ok(error.events.includes('exception'), 'the error was not recorded as an exception')
        assert.deepEqual(errors, [])
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('otel-metrics-cardinality: the counters carry only closed-vocabulary attributes, with their values', async () => {
      const harness = await startServer()
      try {
        const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
        const { page, errors } = await openFixture(context, harness)

        await page.click('button.y2-toggle:not([value])')
        await page.click('button[value="bold"]')
        await page.click('#raise-error')
        const metrics = await page.evaluate(() => window.y2Metrics())

        const find = (name, attributes) => metrics.find(metric => metric.name === name &&
          Object.entries(attributes).every(([key, value]) => metric.attributes[key] === value))
        assert.equal(find('y2.events', { 'y2.component': 'toggle', 'y2.transition': 'change' })?.value, 1)
        assert.equal(find('y2.events', { 'y2.component': 'toggle-group', 'y2.transition': 'change' })?.value, 1)
        assert.equal(find('y2.errors', { 'y2.category': 'invalid-markup', 'y2.code': 'toggle/not-a-button' })?.value, 1)

        // The cardinality rule: no metric attribute is a detail value.
        const allowed = new Set(['y2.component', 'y2.transition', 'y2.category', 'y2.code'])
        for (const metric of metrics) {
          for (const key of Object.keys(metric.attributes)) assert.ok(allowed.has(key), `${metric.name} carries ${key}`)
        }
        assert.deepEqual(errors, [])
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('otel-toast-correlation: a toast announcement names its trigger', async () => {
      const harness = await startServer()
      try {
        const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
        const { page, errors } = await openFixture(context, harness)

        await page.click('#announce')
        const spans = await page.evaluate(() => window.y2Spans())
        const toast = spans.find(span => span.name === 'y2.toast.announce' && span.attributes['y2.trigger'] === 'announce')
        assert.ok(toast, 'no toast span for the announce button')
        assert.equal(toast.attributes['y2.detail.title'], 'Item saved')
        assert.deepEqual(errors, [])
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('props-update-syncs-without-event: an app data change follows through setPressed and dispatches no event', async () => {
      const harness = await startServer()
      try {
        const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
        const { page, errors } = await openFixture(context, harness)
        await recordChanges(page)

        await page.click('.y2-toggle')
        // The app changes its data; the controller follows through `setPressed`, which writes
        // `aria-pressed` and dispatches no event.
        await page.getByRole('button', { name: 'Reset' }).click()
        assert.equal(await page.getAttribute('.y2-toggle', 'aria-pressed'), 'false')
        assert.deepEqual(await page.evaluate(() => window.changes), [true])

        // The next click is still one event: the sync added no listener.
        await page.click('.y2-toggle')
        assert.equal(await page.getAttribute('.y2-toggle', 'aria-pressed'), 'true')
        assert.deepEqual(await page.evaluate(() => window.changes), [true, true])
        assert.deepEqual(errors, [])
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })
  })
}
