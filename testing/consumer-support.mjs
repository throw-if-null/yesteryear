// The shared harness of the consumer-proof tests: the HTTP server that serves the fixture pages
// and the build output from the non-root mount /ui/, and the observations every page test makes.
// The family pages sit in their family folder and the cross-family pages in testing/data/; both
// keep the flat /ui/<page>.html URL. Run `npm run build` first.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = fileURLToPath(new URL('..', import.meta.url))
const DIST = join(ROOT, 'dist')
const DATA = join(ROOT, 'testing', 'data')
assert.ok(existsSync(join(DIST, 'index.js')), 'dist/index.js is missing: run `npm run build` first')

export const ENGINES = (process.env.UI_ENGINES ?? 'chromium').split(',').map(name => name.trim())
export const MOUNT = '/ui/'

// The family folders are served beside data/ so a family's page keeps its flat URL.
const FAMILIES = readdirSync(join(ROOT, 'src', 'components'), { withFileTypes: true })
  .filter(entry => entry.isDirectory())
  .map(entry => join(ROOT, 'src', 'components', entry.name))
  .sort()

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
}

// Serves the pages and the build output under MOUNT, and records every request's path and status.
// A path that escapes a served directory, or is outside MOUNT, gets a 404.
export function startServer() {
  const requests = []
  const server = createServer((req, res) => {
    const { pathname } = new URL(req.url, 'http://127.0.0.1')
    const record = status => requests.push({ path: pathname, status })
    const relative = pathname.startsWith(MOUNT) ? pathname.slice(MOUNT.length) : null
    const roots = [DATA, ...FAMILIES.map(family => join(family, 'test')), ...FAMILIES, DIST]
    const candidates = relative === null ? [] : roots.map(root => [join(root, relative), root])
    const file = candidates
      .map(([candidate, base]) => (resolve(candidate).startsWith(resolve(base) + sep) && existsSync(candidate) ? candidate : null))
      .find(candidate => candidate !== null)
    if (file === null || file === undefined) {
      record(404)
      res.writeHead(404)
      res.end()
      return
    }
    record(200)
    res.writeHead(200, { 'content-type': CONTENT_TYPES[extname(file)] ?? 'application/octet-stream' })
    res.end(readFileSync(file))
  })
  return new Promise(resolvePromise => {
    server.listen(0, '127.0.0.1', () => resolvePromise({
      server,
      requests,
      origin: `http://127.0.0.1:${server.address().port}`,
    }))
  })
}

export async function stopServer(harness) {
  harness.server.closeAllConnections()
  await new Promise(resolvePromise => harness.server.close(resolvePromise))
}

/** A fresh context and page, closed together by the caller through `context.close()`. */
export async function openPage(browser, options = {}) {
  const context = await browser.newContext(options)
  const page = await context.newPage()
  return { context, page }
}

// Every URL the page requested, as the browser saw it, so a request that left the server is
// visible too: the pages must work offline, with no CDN and no bundler.
export function requestedUrls(page) {
  const urls = []
  page.on('request', request => urls.push(request.url()))
  return urls
}

export const servedModules = harness => harness.requests
  .filter(request => request.status === 200 && request.path.endsWith('.js'))
  .map(request => request.path)

// The native module folder of each served JS path: the controller family, or a shared crosscut.
export const moduleFamilies = paths => [...new Set(paths.map(path => path.slice(MOUNT.length).split('/').at(-2)))]

export const SHARED_MODULES = new Set(['controller-lifecycle', 'yesteryear-error', 'positioning', 'realm', 'themes'])

export async function assertStaysClosedOrClosesNatively(page, trigger, dialog) {
  assert.equal(await page.locator(dialog).isVisible(), false, 'the dialog is open before its trigger')
  await page.click(trigger)
  // Invoker commands are progressive enhancement: where the browser supports them the dialog
  // opens without a script, and the browser's own Escape closes it. Where it does not, the
  // trigger does nothing.
  if (await page.locator(dialog).isVisible()) {
    await page.keyboard.press('Escape')
    await page.waitForSelector(dialog, { state: 'hidden' })
  }
}

export async function assertOpensAndClosesNatively(page, trigger, popup) {
  await page.click(trigger)
  assert.equal(await page.locator(popup).isVisible(), true, 'the popover did not open without a script')
  await page.keyboard.press('Escape')
  await page.waitForSelector(popup, { state: 'hidden' })
}
