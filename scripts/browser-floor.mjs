// Verifies the actual Baseline browser floor (UI-077, D-02) against pinned browser builds, apart
// from the families' suites and the required gate:
//
//   npm run build
//   npm run test:floor            # every floor engine it can launch
//   npm run test:floor -- chromium
//
// The floor builds coexist with the current ones in Playwright's cache: an older Playwright
// release installs the browser of its vintage, for example
//
//   npx -y playwright@1.48.2 install chromium     # Chrome 130
//   npx -y playwright@1.49.0 install firefox webkit   # Firefox 132, WebKit 18.2
//
// This script launches them with the checkout's own Playwright and reports, per engine, the exact
// version, whether the progressive features are absent (the floor's point), and the result of the
// consumer checks. Its output is what docs/browser-floor.md records. CI's current-engine runs
// (check, test:native, the Visual comparison) are separate evidence and are never labelled floor.
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

// The driver's protocol must match the floor builds' vintage: an old Firefox speaks the Juggler
// protocol of its own Playwright release. Y2_FLOOR_DRIVER names a directory where that release's
// playwright-core is installed (npm install --prefix <dir> playwright-core@<version>); without it
// the checkout's Playwright drives what it can.
const driver = await (async () => {
  const directory = process.env.Y2_FLOOR_DRIVER
  if (!directory) return import('playwright')
  return createRequire(join(directory, 'noop.js'))('playwright-core')
})()

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const CACHE = join(homedir(), '.cache', 'ms-playwright')
const MOUNT = '/ui/'

/** The floor browser of each engine: the pinned build in the cache, and the version it stands for. */
export const FLOOR = {
  chromium: { executable: join(CACHE, 'chromium-1140', 'chrome-linux', 'chrome'), standsFor: 'Chrome/Edge 130', launcher: driver.chromium },
  firefox: { executable: join(CACHE, 'firefox-1466', 'firefox', 'firefox'), standsFor: 'Firefox 132', launcher: driver.firefox },
  webkit: { executable: join(CACHE, 'webkit_ubuntu20.04_x64_special-2092', 'pw_run.sh'), standsFor: 'Safari 18.2', launcher: driver.webkit },
}

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.woff2': 'font/woff2',
}

// Serves the consumer fixture pages under /ui/ beside the build output, as the consumer suite does.
function startServer() {
  const server = createServer((req, res) => {
    const { pathname } = new URL(req.url, 'http://127.0.0.1')
    const relative = pathname.startsWith(MOUNT) ? pathname.slice(MOUNT.length) : null
    const candidates = relative === null ? [] : [join(ROOT, 'src', 'consumer', relative), join(ROOT, 'dist', relative)]
    const file = candidates.find(candidate => existsSync(candidate) && statSync(candidate).isFile())
    if (!file) {
      res.writeHead(404)
      res.end()
      return
    }
    res.writeHead(200, { 'content-type': CONTENT_TYPES[extname(file)] ?? 'application/octet-stream' })
    res.end(readFileSync(file))
  })
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({ server, origin: `http://127.0.0.1:${server.address().port}` })))
}

/**
 * The progressive features this run records per engine. D-02's floor does not promise them: an
 * engine of the floor that supports one is recorded as supporting it, and the fallback proof is
 * the engine that does not. Chrome 130 already supports anchor positioning; Firefox 132 and
 * Safari 18.2 do not.
 */
export const PROGRESSIVE = [
  ['anchor positioning', "CSS.supports('anchor-name: --a')"],
  ['invoker commands', "'commandForElement' in HTMLButtonElement.prototype"],
]

// One engine's checks: the version, the absent above-floor features, and the consumer pages.
async function checkEngine(name, origin, floor) {
  const result = { engine: name, standsFor: floor.standsFor, version: undefined, userAgent: undefined, features: {}, pages: {}, ok: true }
  let browser = null
  try {
    browser = await floor.launcher.launch({ executablePath: floor.executable })
    result.version = browser.version()
    const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(`${origin}${MOUNT}dropdown-menu.html`)
    await page.waitForFunction(() => window.dropdownMenuReady === true)
    result.userAgent = await page.evaluate(() => navigator.userAgent)
    for (const [label, expression] of PROGRESSIVE) result.features[label] = await page.evaluate(expression)

    // The menu: opens with the controller, closes with Escape. Its popover is native markup; the
    // controller adds the keyboard and focus behavior at the floor as well.
    await page.click('#country-trigger')
    const opened = await page.locator('#country-menu').isVisible()
    await page.keyboard.press('Escape')
    await page.waitForSelector('#country-menu', { state: 'hidden' })
    result.pages['dropdown-menu: opens and Escape closes'] = opened

    // The tooltip: opens, and is placed below its trigger by the JavaScript path (anchor
    // positioning is above the floor, so this is the documented fallback).
    await page.goto(`${origin}${MOUNT}tooltip.html`)
    await page.waitForFunction(() => window.tooltipReady === true)
    await page.hover('#pin-trigger')
    await page.waitForFunction(() => document.getElementById('pin-tip').matches(':popover-open'))
    result.pages['tooltip: opens on hover'] = true
    result.pages['tooltip: placed beside its trigger'] = await page.evaluate(() => {
      const tooltip = document.getElementById('pin-tip').getBoundingClientRect()
      const trigger = document.getElementById('pin-trigger').getBoundingClientRect()
      return tooltip.top >= trigger.bottom - 1 || tooltip.bottom <= trigger.top + 1
    })

    // The dialog: the invoker relationship is above the floor, so the controller opens it.
    await page.goto(`${origin}${MOUNT}dialog.html`)
    await page.waitForFunction(() => window.dialogReady === true)
    await page.click('#open-login')
    const dialogOpened = await page.evaluate(() => document.getElementById('login').open)
    await page.keyboard.press('Escape')
    await page.waitForSelector('#login', { state: 'hidden' })
    result.pages['dialog: opens and Escape closes'] = dialogOpened

    // The native select tier, with its forms.
    await page.goto(`${origin}${MOUNT}select.html`)
    await page.selectOption('#country', 'GB')
    result.pages['select: native value follows'] = (await page.locator('#country').inputValue()) === 'GB'

    // A controller created and destroyed leaves no error behind.
    await page.goto(`${origin}${MOUNT}toast.html`)
    await page.waitForFunction(() => window.toastReady === true)
    result.pages['toast: the manager shows a toast'] = await page.locator('.y2-toast').first().isVisible()
    result.errors = errors
    result.ok = Object.values(result.pages).every(Boolean) && errors.length === 0
    await context.close()
  } catch (error) {
    result.ok = false
    result.error = error.message.split('\n')[0]
  } finally {
    await browser?.close()
  }
  return result
}

/** The report table of the results. */
export function formatReport(results) {
  const lines = [
    '| Engine | Floor build | Reported version | Progressive features | Consumer checks | Result |',
    '|---|---|---|---|---|---|',
  ]
  for (const result of results) {
    const features = Object.entries(result.features ?? {}).map(([label, supported]) => `${label}: ${supported ? 'SUPPORTED' : 'absent'}`).join('; ') || '—'
    const pages = Object.entries(result.pages ?? {}).map(([label, ok]) => `${ok ? '✓' : '✗'} ${label}`).join('<br>') || '—'
    const outcome = result.ok ? 'pass' : `**fail**${result.error ? `: ${result.error}` : ''}`
    lines.push(`| ${result.engine} | ${result.standsFor} | ${result.version ?? 'did not launch'} | ${features} | ${pages} | ${outcome} |`)
  }
  return lines.join('\n')
}

async function main() {
  if (!existsSync(join(ROOT, 'dist', 'index.js'))) throw new Error('dist/index.js is missing: run `npm run build` first')
  const requested = process.argv.slice(2).filter(argument => !argument.startsWith('-'))
  const engines = requested.length > 0 ? requested : Object.keys(FLOOR)
  const { server, origin } = await startServer()
  const results = []
  try {
    for (const engine of engines) {
      const floor = FLOOR[engine]
      if (!floor) throw new Error(`unknown engine "${engine}": use ${Object.keys(FLOOR).join(', ')}`)
      if (!existsSync(floor.executable)) {
        results.push({ engine, standsFor: floor.standsFor, ok: false, error: `not installed: ${floor.executable}` })
        continue
      }
      console.log(`checking ${engine} (${floor.standsFor})…`)
      results.push(await checkEngine(engine, origin, floor))
    }
  } finally {
    await new Promise(resolve => server.close(resolve))
  }
  console.log('')
  console.log(formatReport(results))
  console.log('')
  console.log('This is minimum-floor evidence. CI runs current engines; see docs/browser-floor.md.')
  process.exitCode = results.every(result => result.ok) ? 0 : 1
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) await main()
