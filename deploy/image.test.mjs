// Feature: Storybook image. Boundary: HTTP on the container's port 80, and the stories it serves
// opened in a real browser.
//
// Environment: IMAGE_UNDER_TEST (the image to run), EXPECTED_VERSION (the hash in /version.txt),
// CONTAINER_CLI (`docker` by default, `podman` works too).
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { after, before, test } from 'node:test'
import * as playwright from 'playwright'

// The browser smoke runs where a rendering change is reviewed (the pull request's image job).
// Deploy keeps the HTTP and version checks against the pushed image and skips the duplicate
// browser pass, which the same tree already had.
const BROWSER_SMOKE = process.env.IMAGE_BROWSER_SMOKE !== '0'

const cli = process.env.CONTAINER_CLI || 'docker'
const image = process.env.IMAGE_UNDER_TEST
const expectedVersion = process.env.EXPECTED_VERSION
let container
let base

before(async () => {
  assert.ok(image, 'IMAGE_UNDER_TEST is required')
  assert.ok(expectedVersion, 'EXPECTED_VERSION is required')
  container = execFileSync(cli, ['run', '-d', '-p', '127.0.0.1::80', image], { encoding: 'utf8' }).trim()
  const hostPort = execFileSync(cli, ['port', container, '80'], { encoding: 'utf8' }).trim().split('\n')[0]
  base = `http://${hostPort}`
  const deadline = Date.now() + 10_000
  for (;;) {
    try {
      await fetch(`${base}/`)
      return
    } catch (error) {
      if (Date.now() > deadline) throw error
      await new Promise(resolve => setTimeout(resolve, 200))
    }
  }
})

after(() => {
  if (container) execFileSync(cli, ['rm', '-f', container], { stdio: 'ignore' })
})

test('image-serves-storybook', async () => {
  const res = await fetch(`${base}/`)
  assert.equal(res.status, 200)
  assert.match(await res.text(), /Storybook/)
})

test('image-serves-story-frame', async () => {
  const res = await fetch(`${base}/iframe.html?id=components-button--primary`, { redirect: 'manual' })
  assert.equal(res.status, 200)
  assert.match(res.headers.get('content-type'), /text\/html/)
})

test('image-allows-same-origin-framing', async () => {
  // Storybook renders each story in an iframe of the same origin.
  const res = await fetch(`${base}/iframe.html`)
  assert.notEqual(res.headers.get('x-frame-options')?.toUpperCase(), 'DENY')
  assert.doesNotMatch(res.headers.get('content-security-policy') ?? '', /frame-ancestors\s+'none'/)
})

test('image-serves-version', async () => {
  const res = await fetch(`${base}/version.txt`)
  assert.equal(res.status, 200)
  assert.equal((await res.text()).trim(), expectedVersion)
})

test('image-revalidates-unhashed-files', async () => {
  for (const path of ['/', '/iframe.html', '/index.json', '/version.txt']) {
    const res = await fetch(`${base}${path}`)
    assert.equal(res.headers.get('cache-control'), 'no-cache', path)
  }
})

test('image-caches-hashed-assets', async () => {
  const html = await (await fetch(`${base}/iframe.html`)).text()
  const asset = html.match(/assets\/[^"']+\.js/)[0]
  const res = await fetch(`${base}/${asset}`)
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('cache-control'), 'public, max-age=31536000, immutable')
})

test('image-returns-404-for-missing-path', async () => {
  assert.equal((await fetch(`${base}/does-not-exist`)).status, 404)
})

// The stories of the families whose play functions once imported a Vitest-only module, which the
// HTTP checks above cannot see: an iframe that fails its play function still answers 200. Each row
// is one story and the meaningful content it must render, as a predicate the page evaluates.
const SLIDER_STORIES = [
  ['components-slider--keyboard-step', () => document.querySelector('input.y2-slider')?.value === '60'],
  ['components-slider--bounds-and-step', () => document.querySelector('input.y2-slider')?.value === '35'],
  ['components-slider--disabled', () => document.querySelector('input.y2-slider')?.disabled === true],
  // The play ends by moving the value to 30, which only a completed play produces.
  ['components-slider--fill-shown', () => document.querySelector('input.y2-slider')?.value === '30'],
  ['components-slider--form-value', () => document.querySelector('form input[name="opacity"]')?.value === '60'],
]

const SHEET_STORIES = [
  ['components-sheet--open-right', () => document.querySelector('dialog.y2-sheet[open] #sheet-right-title')?.textContent === 'Settings'],
  ['components-sheet--open-left', () => document.querySelector('dialog.y2-sheet[open] #sheet-left-title')?.textContent === 'Settings'],
  ['components-sheet--named-by-label', () => document.querySelector('dialog.y2-sheet[aria-label="Filters"]') !== null],
  ['components-sheet--opens-and-closes', () => document.querySelector('button[data-y2-variant="secondary"]')?.textContent.trim() === 'Open settings'],
]

const DOCKED_STORIES = [
  ['components-dockedpanel--left', () => document.querySelectorAll('.y2-docked-panel-content p').length === 30],
  ['components-dockedpanel--right', () => document.querySelectorAll('.y2-docked-panel-content p').length === 30],
  ['components-dockedpanel--closes-with-button-and-escape', () => document.querySelector('.y2-docked-panel [aria-label="Close"]') !== null],
  ['components-dockedpanel--escape-requests-close', () => document.querySelector('.y2-docked-panel #inside')?.textContent.trim() === 'Inside'],
  ['components-dockedpanel--escape-in-popup-closes-popup-only', () => document.querySelector('[role="combobox"]')?.getAttribute('aria-label') === 'Country'],
]

// Opens every story of one family in a real browser: the story must render the content its row
// expects, and neither its loading nor its play function may raise an uncaught error or import a
// Vitest-only module, which only a rendered story reveals.
async function assertStoriesRender(family, stories) {
  const browser = await playwright.chromium.launch()
  const pageErrors = []
  const importErrors = []
  try {
    for (const [id, rendered] of stories) {
      const page = await browser.newPage()
      page.on('pageerror', error => pageErrors.push(`${id}: ${error.message}`))
      page.on('console', message => {
        if (message.type() === 'error' && message.text().includes('vitest/browser')) importErrors.push(`${id}: ${message.text()}`)
      })
      await page.goto(`${base}/iframe.html?id=${id}`, { waitUntil: 'networkidle' })
      try {
        await page.waitForFunction(rendered, null, { timeout: 10_000 })
      } catch {
        assert.equal(await page.evaluate(rendered), true, `${id} did not render its content`)
      }
      // The play function runs after the render; give it time to fail loudly.
      await page.waitForTimeout(500)
      await page.close()
    }
  } finally {
    await browser.close()
  }
  assert.deepEqual(pageErrors, [], `${family}: a story raised an uncaught error`)
  assert.deepEqual(importErrors, [], `${family}: a story imported a Vitest-only module`)
}

test('image-opens-slider-stories: every Slider story renders its content with no error', { skip: BROWSER_SMOKE ? false : 'the browser smoke runs on pull requests; deploy keeps the HTTP checks' }, async () => {
  await assertStoriesRender('Slider', SLIDER_STORIES)
})

test('image-opens-sheet-stories: every Sheet story renders its content with no error', { skip: BROWSER_SMOKE ? false : 'the browser smoke runs on pull requests; deploy keeps the HTTP checks' }, async () => {
  await assertStoriesRender('Sheet', SHEET_STORIES)
})

test('image-opens-docked-stories: every DockedPanel story renders its content with no error', { skip: BROWSER_SMOKE ? false : 'the browser smoke runs on pull requests; deploy keeps the HTTP checks' }, async () => {
  await assertStoriesRender('DockedPanel', DOCKED_STORIES)
})
