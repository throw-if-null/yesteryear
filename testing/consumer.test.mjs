// Feature: the cross-family consumer proofs. Boundary: the static HTML pages served from the
// non-root path /ui/ of a real HTTP server over the build output in dist/, in a real browser. A
// family's page and its own consumer test sit in src/components/<family>/; this file holds what
// spans families: the CSS-only page, the lifecycle stress, the nested overlays and the forced
// colors reflow. Run `npm run build` first; the browsers are Playwright's.
//
// UI_ENGINES=chromium,firefox,webkit runs the tests in each listed engine, as CI does.
import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'
import * as playwright from 'playwright'
import { installListeners } from './listeners.test-support.mjs'
import { ENGINES, MOUNT, openPage, requestedUrls, startServer, stopServer } from './consumer-support.mjs'

// The CSS-only page holds one root of every family that has no controller, so a family that
// disappears from the page fails the test.
const CSS_ONLY_ROOTS = [
  '.y2-alert',
  '.y2-article',
  '.y2-avatar',
  '.y2-badge',
  '.y2-breadcrumb',
  '.y2-button',
  '.y2-callout',
  '.y2-card',
  '.y2-checkbox',
  '.y2-cover-image',
  '.y2-empty-state',
  '.y2-field',
  '.y2-figure',
  '.y2-icon',
  '.y2-input',
  '.y2-input-group',
  '.y2-label',
  '.y2-pagination',
  '.y2-progress',
  '.y2-radio-group',
  '.y2-scroll-area',
  '.y2-skeleton',
  '.y2-separator',
  '.y2-site-footer',
  '.y2-site-header',
  '.y2-slider',
  '.y2-spinner',
  '.y2-tag-list',
  '.y2-text',
  '.y2-textarea',
  '.y2-window',
]
for (const engine of ENGINES) {
  describe(engine, () => {
    let browser
    before(async () => {
      browser = await playwright[engine].launch()
    })
    after(async () => {
      await browser?.close()
    })

    test('css-only-page: the page served from a non-root path renders every CSS-only family with fonts and requests no design-system JS', async () => {
      const harness = await startServer()
      try {
        const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
        const page = await context.newPage()
        const urls = requestedUrls(page)
        await page.goto(`${harness.origin}${MOUNT}css-only.html`)
        // A face of each family the retro theme uses is loaded, whatever weight the page renders it at.
        await page.waitForFunction(
          () => {
            const loaded = family => [...document.fonts].some(face => face.family === family && face.status === 'loaded')
            return document.fonts.status === 'loaded' && loaded('Space Mono') && loaded('IBM Plex Sans')
          },
          null,
          { timeout: 5000 },
        )
        for (const root of CSS_ONLY_ROOTS) {
          assert.equal(await page.locator(root).first().isVisible(), true, `${root} is not visible`)
        }

        for (const url of urls) assert.ok(url.startsWith(harness.origin), `${url} left the local origin`)
        const served = harness.requests.filter(request => request.status === 200)
        assert.ok(served.some(request => request.path === `${MOUNT}styles.css`), 'the stylesheet was not served')
        assert.ok(
          served.some(request => request.path.startsWith(`${MOUNT}fonts/`) && request.path.endsWith('.woff2')),
          'no font file was served',
        )
        assert.deepEqual(
          harness.requests.filter(request => request.path.endsWith('.js')),
          [],
          'the page requested design-system JS',
        )
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('css-only-page: with scripts disabled, every CSS-only family still renders from the prebuilt stylesheet', async () => {
      const harness = await startServer()
      try {
        const context = await browser.newContext({ javaScriptEnabled: false })
        const page = await context.newPage()
        await page.goto(`${harness.origin}${MOUNT}css-only.html`)
        for (const root of CSS_ONLY_ROOTS) {
          assert.equal(await page.locator(root).first().isVisible(), true, `${root} is not visible without scripts`)
        }
        assert.ok(harness.requests.some(request => request.path === `${MOUNT}styles.css`), 'the stylesheet was not served')
        assert.deepEqual(
          harness.requests.filter(request => request.path.endsWith('.js')),
          [],
          'the page requested design-system JS',
        )
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })
    test('reduced-motion: animations stop when the user asks', async () => {
      const harness = await startServer()
      try {
        const context = await browser.newContext()
        const page = await context.newPage()
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.goto(`${harness.origin}${MOUNT}css-only.html`)
        const animationName = await page.evaluate(() => {
          const bar = document.querySelector('.y2-progress:not([value])')
          return bar ? getComputedStyle(bar).animationName : null
        })
        assert.equal(animationName, 'none', 'the indeterminate progress keeps animating under reduced motion')
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })
    test('lifecycle-page: every controller survives 100 open-state cycles without leaking resources or losing behavior', async () => {
      const harness = await startServer()
      try {
        const context = await browser.newContext()
        // The listener registry, installed before any page script (UI-073's support module).
        await installListeners(context)
        const page = await context.newPage()
        await page.goto(`${harness.origin}${MOUNT}lifecycle.html`)
        // Not waitForFunction: it injects Playwright's own page listeners, which the registry
        // would count. An evaluate-based wait adds none.
        await page.evaluate(() => new Promise(resolve => {
          const check = () => (window.lifecycleReady ? resolve() : setTimeout(check, 50))
          check()
        }))
        const noLeaks = { cycles: 100, listenerLeaks: 0, nodeLeaks: 0, timerLeaks: 0, positioningLeaks: 0, firstFailure: null }
        assert.deepEqual(await page.evaluate(() => window.lifecycleReport), {
          toggle: { nodesStable: true, changes: 1, pressed: 'true' },
          toggleGroup: { nodesStable: true, changes: 1, value: ['b'] },
          dropdownMenu: { nodesStable: true, changes: 1, value: 'b', openCycles: noLeaks },
          select: { nodesStable: true, changes: 1, value: 'GB', openCycles: noLeaks },
          combobox: { nodesStable: true, openCycles: noLeaks },
          tooltip: { nodesStable: true, opened: true, openedAfterDestroy: false, openCycles: noLeaks, pendingOpened: false },
          popover: { nodesStable: true, opened: true, openCycles: noLeaks },
          toast: {
            nodesStable: true,
            viewports: 0,
            shown: 1,
            afterDestroy: 0,
            openStates: { cycles: 100, nodeLeaks: 0, regionLeaks: 0, timerLeaks: 0 },
            afterWait: 0,
          },
          toolbar: { nodesStable: true, focusEvents: 1, active: 'tool-b' },
          dockedPanel: { nodesStable: true, requests: 1 },
          dialog: { nodesStable: true, opened: true, closed: true, openCycles: noLeaks },
          alertDialog: { nodesStable: true, opened: true, closed: true, openCycles: noLeaks },
          sheet: { nodesStable: true, opened: true, closed: true, openCycles: noLeaks },
          codeBlock: { nodesStable: true, copied: 100, openCycles: noLeaks },
          passwordInput: { nodesStable: true, toggles: 100, openCycles: noLeaks },
          tagInput: { nodesStable: true, cycles: 100, openCycles: noLeaks },
          fileUpload: { nodesStable: true, selections: 100, objectUrls: { created: 100, revoked: 100 }, openCycles: noLeaks },
          markdownEditor: { nodesStable: true, commands: 100, inputEvents: 100, openCycles: noLeaks },
          tableOfContents: { nodesStable: true, updates: 100, openCycles: noLeaks },
        })
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })
    test('nested-overlays: a menu in a sheet, a select in a docked panel, a tooltip in a dialog and a dialog in a dialog close in order', async () => {
      const harness = await startServer()
      try {
        const context = await browser.newContext()
        const page = await context.newPage()
        await page.goto(`${harness.origin}${MOUNT}nested.html`)
        await page.waitForFunction(() => window.nestedReady === true, null, { timeout: 5000 })

        await page.click('#open-sheet')
        await page.click('#sheet-menu-trigger')
        await page.waitForSelector('#sheet-menu', { state: 'visible' })
        await page.keyboard.press('Escape')
        await page.waitForSelector('#sheet-menu', { state: 'hidden' })
        assert.equal(await page.locator('#sheet').isVisible(), true, 'Escape closed the sheet with the menu')
        await page.keyboard.press('Escape')
        await page.waitForSelector('#sheet', { state: 'hidden' })

        await page.click('#panel-select-trigger')
        await page.waitForSelector('#panel-select-popup', { state: 'visible' })
        await page.keyboard.press('Escape')
        await page.waitForSelector('#panel-select-popup', { state: 'hidden' })
        assert.deepEqual(await page.evaluate(() => window.panelCloseRequests ?? []), [], 'Escape in the select also requested a panel close')
        await page.keyboard.press('Escape')
        await page.waitForFunction(() => window.panelCloseRequests?.length === 1)

        await page.click('#open-tip-dialog')
        await page.hover('#dialog-tip-trigger')
        await page.waitForFunction(() => document.getElementById('dialog-tip').matches(':popover-open'))
        await page.keyboard.press('Escape')
        await page.waitForFunction(() => !document.getElementById('dialog-tip').matches(':popover-open'))
        assert.equal(await page.locator('#tip-dialog').isVisible(), true, 'Escape closed the dialog with the tooltip')
        await page.keyboard.press('Escape')
        await page.waitForSelector('#tip-dialog', { state: 'hidden' })

        await page.click('#open-outer')
        await page.click('#open-inner')
        await page.waitForSelector('#inner', { state: 'visible' })
        await page.keyboard.press('Escape')
        await page.waitForSelector('#inner', { state: 'hidden' })
        assert.equal(await page.locator('#outer').isVisible(), true, 'Escape closed both dialogs')
        await page.keyboard.press('Escape')
        await page.waitForSelector('#outer', { state: 'hidden' })
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })
    test('forced-colors-reflow: at 320x256 with forced colors, focus stays visible and no page overflows horizontally', async () => {
      const harness = await startServer()
      try {
        const context = await browser.newContext({ viewport: { width: 320, height: 256 } })
        const page = await context.newPage()
        await page.emulateMedia({ forcedColors: 'active' })
        for (const path of ['css-only.html', 'dropdown-menu.html', 'dialog.html', 'select.html']) {
          await page.goto(`${harness.origin}${MOUNT}${path}`)
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
          assert.ok(overflow <= 0, `${path} overflows horizontally by ${overflow}px at 320x256`)
        }

        // Keyboard focus keeps a visible indicator under forced colors.
        await page.goto(`${harness.origin}${MOUNT}dropdown-menu.html`)
        await page.waitForFunction(() => window.dropdownMenuReady === true)
        await page.keyboard.press('Tab')
        const focus = await page.evaluate(() => {
          const style = getComputedStyle(document.activeElement)
          return { id: document.activeElement.id, outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth }
        })
        assert.equal(focus.id, 'country-trigger')
        // The stylesheet's own ring, not the user agent's: forced colors may change its color, not
        // its style or width.
        assert.equal(focus.outlineStyle, 'solid', `${focus.id} shows no solid focus outline under forced colors`)
        assert.equal(focus.outlineWidth, '2px', `${focus.id} shows a ${focus.outlineWidth} focus outline under forced colors`)

        // The open popup under forced colors does not overflow either.
        await page.click('#country-trigger')
        await page.waitForSelector('#country-menu', { state: 'visible' })
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'the open menu overflows horizontally')

        // A checked and an unchecked checkbox stay visually distinguishable under forced colors:
        // the custom box yields, so the engine draws the checked state in system colors.
        await page.goto(`${harness.origin}${MOUNT}css-only.html`)
        const uncheckedShot = await page.locator('.y2-checkbox-input').first().screenshot()
        const checkedShot = await page.locator('.y2-checkbox-input').nth(1).screenshot()
        assert.ok(!uncheckedShot.equals(checkedShot), 'checked and unchecked checkboxes are indistinguishable under forced colors')

        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('spinner-reduced-motion: the spinner stops spinning when the user asks', async () => {
      const harness = await startServer()
      try {
        const context = await browser.newContext()
        const page = await context.newPage()
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.goto(`${harness.origin}${MOUNT}css-only.html`)
        const animationName = await page.evaluate(() => getComputedStyle(document.querySelector('.y2-spinner')).animationName)
        assert.equal(animationName, 'none', 'the spinner still spins under prefers-reduced-motion: reduce')
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('skeleton-reduced-motion: the skeleton stops animating when the user asks', async () => {
      const harness = await startServer()
      try {
        const context = await browser.newContext()
        const page = await context.newPage()
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.goto(`${harness.origin}${MOUNT}css-only.html`)
        const animationName = await page.evaluate(() => getComputedStyle(document.querySelector('.y2-skeleton')).animationName)
        assert.equal(animationName, 'none', 'the skeleton still animates under prefers-reduced-motion: reduce')
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('blog-auth-page: the sign-in recipe renders from the built package and its controllers work', async () => {
      const harness = await startServer()
      try {
        const { context, page } = await openPage(browser)
        const urls = requestedUrls(page)
        await page.goto(`${harness.origin}${MOUNT}blog-auth.html`)
        await page.waitForFunction(() => window.blogAuthReady === true, null, { timeout: 5000 })

        for (const url of urls) assert.ok(url.startsWith(harness.origin), `${url} left the local origin`)
        assert.ok(harness.requests.some(request => request.path === `${MOUNT}styles.css`), 'the stylesheet was not served')

        // controllers work: password toggle flips
        await page.click('#password-field .y2-password-input-toggle')
        assert.equal(await page.getAttribute('#password', 'type'), 'text')
        await page.click('#password-field .y2-password-input-toggle')
        assert.equal(await page.getAttribute('#password', 'type'), 'password')

        // native validation blocks an empty required field
        const valid = await page.evaluate(() => document.getElementById('signin').checkValidity())
        assert.equal(valid, false, 'empty required field passed validity')

        // error alert visible when marked
        assert.equal(await page.locator('#signin-error').isVisible(), true, 'error alert not visible')

        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('blog-auth-page: with scripts disabled, the forms remain natively usable', async () => {
      const harness = await startServer()
      try {
        const { context, page } = await openPage(browser, { javaScriptEnabled: false })
        await page.goto(`${harness.origin}${MOUNT}blog-auth.html`)
        assert.ok(harness.requests.some(request => request.path === `${MOUNT}styles.css`), 'the stylesheet was not served')
        assert.deepEqual(
          harness.requests.filter(request => request.path.endsWith('.js')),
          [],
          'the page requested design-system JS without scripts',
        )
        // native form still has required inputs and submit button
        assert.equal(await page.locator('#plain').isVisible(), true)
        assert.equal(await page.locator('#plain button[type="submit"]').isVisible(), true)
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('blog-account-page: the account recipe renders from the built package and its controllers work', async () => {
      const harness = await startServer()
      try {
        const { context, page } = await openPage(browser)
        const urls = requestedUrls(page)
        await page.goto(`${harness.origin}${MOUNT}blog-account.html`)
        await page.waitForFunction(() => window.blogAccountReady === true, null, { timeout: 5000 })

        for (const url of urls) assert.ok(url.startsWith(harness.origin), `${url} left the local origin`)
        assert.ok(harness.requests.some(request => request.path === `${MOUNT}styles.css`), 'the stylesheet was not served')

        // menu opens
        await page.click('#account-trigger')
        assert.equal(await page.locator('#account-menu').isVisible(), true, 'the account menu did not open')
        // Escape closes
        await page.keyboard.press('Escape')
        await page.waitForSelector('#account-menu', { state: 'hidden' })

        // sign-out confirmation opens
        await page.click('#signout-trigger')
        assert.equal(await page.locator('#signout-dialog').isVisible(), true, 'the sign-out dialog did not open')
        // Cancel returns focus to trigger
        await page.click('#signout-cancel')
        await page.waitForSelector('#signout-dialog', { state: 'hidden' })
        const focused = await page.evaluate(() => document.activeElement && document.activeElement.id)
        assert.equal(focused, 'signout-trigger', 'focus did not return to the sign-out trigger')

        // session states render
        assert.equal(await page.locator('#session-expired').isVisible(), true, 'session expired alert not visible')
        assert.equal(await page.locator('#session-retry').isVisible(), true, 'retry button not visible')

        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('blog-account-page: with scripts disabled, the page remains usable', async () => {
      const harness = await startServer()
      try {
        const { context, page } = await openPage(browser, { javaScriptEnabled: false })
        await page.goto(`${harness.origin}${MOUNT}blog-account.html`)
        assert.ok(harness.requests.some(request => request.path === `${MOUNT}styles.css`), 'the stylesheet was not served')
        assert.deepEqual(
          harness.requests.filter(request => request.path.endsWith('.js')),
          [],
          'the page requested design-system JS without scripts',
        )
        assert.equal(await page.locator('#account-links').isVisible(), true, 'plain account links not visible')
        assert.equal(await page.locator('#account-links a').count(), 3, 'expected three plain account links')
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('blog-account-settings-page: the account settings recipe renders from the built package and its controllers work', async () => {
      const harness = await startServer()
      try {
        const { context, page } = await openPage(browser)
        const urls = requestedUrls(page)
        await page.goto(`${harness.origin}${MOUNT}blog-account-settings.html`)
        await page.waitForFunction(() => window.blogAccountSettingsReady === true, null, { timeout: 5000 })

        for (const url of urls) assert.ok(url.startsWith(harness.origin), `${url} left the local origin`)
        assert.ok(harness.requests.some(request => request.path === `${MOUNT}styles.css`), 'the stylesheet was not served')

        // password toggle flips
        await page.click('#current-password-field .y2-password-input-toggle')
        assert.equal(await page.getAttribute('#current-password', 'type'), 'text')
        await page.click('#current-password-field .y2-password-input-toggle')
        assert.equal(await page.getAttribute('#current-password', 'type'), 'password')

        // native validation blocks an empty required field
        const valid = await page.evaluate(() => document.getElementById('password-form').checkValidity())
        assert.equal(valid, false, 'empty required field passed validity')

        // pending email alert visible
        assert.equal(await page.locator('#email-pending').isVisible(), true, 'email pending alert not visible')

        // sign-out-all confirmation opens
        await page.click('#signout-all-trigger')
        assert.equal(await page.locator('#signout-all-dialog').isVisible(), true, 'the sign-out-all dialog did not open')
        // Cancel returns focus to trigger
        await page.click('#signout-all-cancel')
        await page.waitForSelector('#signout-all-dialog', { state: 'hidden' })
        const focused = await page.evaluate(() => document.activeElement && document.activeElement.id)
        assert.equal(focused, 'signout-all-trigger', 'focus did not return to the sign-out-all trigger')

        // profile form renders
        assert.equal(await page.locator('#profile-name').isVisible(), true, 'profile name field not visible')

        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('blog-account-settings-page: with scripts disabled, the forms remain usable', async () => {
      const harness = await startServer()
      try {
        const { context, page } = await openPage(browser, { javaScriptEnabled: false })
        await page.goto(`${harness.origin}${MOUNT}blog-account-settings.html`)
        assert.ok(harness.requests.some(request => request.path === `${MOUNT}styles.css`), 'the stylesheet was not served')
        assert.deepEqual(
          harness.requests.filter(request => request.path.endsWith('.js')),
          [],
          'the page requested design-system JS without scripts',
        )
        assert.equal(await page.locator('#plain').isVisible(), true, 'plain account settings form not visible')
        assert.equal(await page.locator('#plain button[type="submit"]').isVisible(), true, 'plain submit button not visible')
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })
    test('blog-editor-page: the editor recipe renders from the built package and its controllers work', async () => {
      const harness = await startServer()
      try {
        const { context, page } = await openPage(browser)
        const urls = requestedUrls(page)
        await page.goto(`${harness.origin}${MOUNT}blog-editor.html`)
        await page.waitForFunction(() => window.blogEditorReady === true, null, { timeout: 5000 })

        for (const url of urls) assert.ok(url.startsWith(harness.origin), `${url} left the local origin`)
        assert.ok(harness.requests.some(request => request.path === `${MOUNT}styles.css`), 'the stylesheet was not served')

        // editor toolbar command works and native input event fires
        const before = await page.evaluate(() => window.editorInputFired || 0)
        await page.click('#editor [data-y2-command="bold"]')
        const after = await page.evaluate(() => window.editorInputFired || 0)
        assert.ok(after > before, 'the native input event did not fire')
        const value = await page.inputValue('#body')
        assert.ok(value.includes('**'), 'the bold command did not edit the textarea')

        // a tag adds through the tag-input
        await page.fill('#tags-entry', 'newtag')
        await page.press('#tags-entry', 'Enter')
        const tagCount = await page.locator('#tags .y2-tag-input-tag').count()
        assert.ok(tagCount > 2, 'the tag did not add')

        // publish confirmation opens and closes
        await page.click('#unpublish-trigger')
        assert.equal(await page.locator('#publish-confirm').isVisible(), true, 'the publish confirmation did not open')
        await page.click('#publish-confirm button[value="cancel"]')
        await page.waitForSelector('#publish-confirm', { state: 'hidden' })
        const active = await page.evaluate(() => document.activeElement && document.activeElement.id)
        assert.equal(active, 'unpublish-trigger', 'focus did not return to the trigger')

        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('blog-editor-page: with scripts disabled, the form fields stay usable', async () => {
      const harness = await startServer()
      try {
        const { context, page } = await openPage(browser, { javaScriptEnabled: false })
        await page.goto(`${harness.origin}${MOUNT}blog-editor.html`)
        assert.ok(harness.requests.some(request => request.path === `${MOUNT}styles.css`), 'the stylesheet was not served')
        assert.deepEqual(
          harness.requests.filter(request => request.path.endsWith('.js')),
          [],
          'the page requested design-system JS without scripts',
        )
        // native form fields and submit button remain usable
        assert.equal(await page.locator('#plain').isVisible(), true)
        assert.equal(await page.locator('#plain button[type="submit"]').isVisible(), true)
        assert.equal(await page.locator('#title').isVisible(), true)
        assert.equal(await page.locator('#body').isVisible(), true)
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('blog-reading-page: the reading recipe renders from the built package and its controllers work', async () => {
      const harness = await startServer()
      try {
        const { context, page } = await openPage(browser)
        const urls = requestedUrls(page)
        await page.goto(`${harness.origin}${MOUNT}blog-reading.html`)
        await page.waitForFunction(() => window.blogReadingReady === true, null, { timeout: 5000 })

        for (const url of urls) assert.ok(url.startsWith(harness.origin), `${url} left the local origin`)
        assert.ok(harness.requests.some(request => request.path === `${MOUNT}styles.css`), 'the stylesheet was not served')

        await page.evaluate(() => { window.__copied = null })
        await page.click('#code .y2-code-block-copy')
        assert.equal(await page.textContent('#code .y2-code-block-status'), 'Copied')
        const copied = await page.evaluate(() => window.__copied)
        assert.equal(copied, 'const x = 1\nconst y = 2', 'the copied text did not match the code block')

        assert.equal(await page.getAttribute('#code .y2-code-block-wrap', 'aria-pressed'), 'false')
        await page.click('#code .y2-code-block-wrap')
        assert.equal(await page.getAttribute('#code .y2-code-block-wrap', 'aria-pressed'), 'true')
        assert.equal(await page.getAttribute('#code', 'data-y2-wrap'), '')

        const coverRatio = await page.evaluate(() => getComputedStyle(document.querySelector('.y2-cover-image')).aspectRatio)
        assert.equal(coverRatio, '21 / 9', `cover aspect ratio is ${coverRatio}`)

        const figureRatio = await page.evaluate(() => getComputedStyle(document.getElementById('figure')).aspectRatio)
        assert.equal(figureRatio, '4 / 3', `figure aspect ratio is ${figureRatio}`)
        const focal = await page.evaluate(() => getComputedStyle(document.querySelector('#figure img')).objectPosition)
        assert.equal(focal, '25% 75%', `figure focal point is ${focal}`)

        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('blog-reading-page: with scripts disabled, the article and code remain readable', async () => {
      const harness = await startServer()
      try {
        const { context, page } = await openPage(browser, { javaScriptEnabled: false })
        await page.goto(`${harness.origin}${MOUNT}blog-reading.html`)
        assert.ok(harness.requests.some(request => request.path === `${MOUNT}styles.css`), 'the stylesheet was not served')
        assert.deepEqual(
          harness.requests.filter(request => request.path.endsWith('.js')),
          [],
          'the page requested design-system JS without scripts',
        )
        assert.equal(await page.locator('#article').isVisible(), true, 'the article is not visible without scripts')
        assert.equal(await page.locator('#code .y2-code-block-pre').isVisible(), true, 'the code block is not readable without scripts')
        assert.equal(await page.locator('#plain').isVisible(), true, 'the plain article is not visible without scripts')
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('blog-list-page: the post list recipe renders from the built package', async () => {
      const harness = await startServer()
      try {
        const { context, page } = await openPage(browser)
        const urls = requestedUrls(page)
        await page.goto(`${harness.origin}${MOUNT}blog-list.html`)

        for (const url of urls) assert.ok(url.startsWith(harness.origin), `${url} left the local origin`)
        assert.ok(harness.requests.some(request => request.path === `${MOUNT}styles.css`), 'the stylesheet was not served')

        const cardCount = await page.locator('#post-list .y2-card').count()
        assert.ok(cardCount >= 3, `expected at least 3 post cards, got ${cardCount}`)

        const tagCount = await page.locator('#post-list .y2-tag').count()
        assert.ok(tagCount >= 4, `expected at least 4 tags, got ${tagCount}`)

        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        assert.ok(overflow <= 0, `the post list overflows horizontally by ${overflow}px`)

        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('blog-list-page: with scripts disabled, the cards remain visible', async () => {
      const harness = await startServer()
      try {
        const { context, page } = await openPage(browser, { javaScriptEnabled: false })
        await page.goto(`${harness.origin}${MOUNT}blog-list.html`)
        assert.ok(harness.requests.some(request => request.path === `${MOUNT}styles.css`), 'the stylesheet was not served')
        assert.deepEqual(
          harness.requests.filter(request => request.path.endsWith('.js')),
          [],
          'the page requested design-system JS without scripts',
        )
        const cardCount = await page.locator('#post-list .y2-card').count()
        assert.ok(cardCount >= 3, `expected at least 3 post cards without scripts, got ${cardCount}`)
        assert.equal(await page.locator('#plain').isVisible(), true, 'the plain card is not visible without scripts')
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        assert.ok(overflow <= 0, `the post list overflows horizontally by ${overflow}px without scripts`)
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('blog-author-page: the author profile recipe renders from the built package', async () => {
      const harness = await startServer()
      try {
        const { context, page } = await openPage(browser)
        const urls = requestedUrls(page)
        await page.goto(`${harness.origin}${MOUNT}blog-author.html`)

        for (const url of urls) assert.ok(url.startsWith(harness.origin), `${url} left the local origin`)
        assert.ok(harness.requests.some(request => request.path === `${MOUNT}styles.css`), 'the stylesheet was not served')

        const heading = page.locator('#author-name')
        assert.equal(await heading.isVisible(), true, 'the author name heading is not visible')

        const cardCount = await page.locator('#author-posts .y2-card').count()
        assert.ok(cardCount >= 3, `expected at least 3 post cards, got ${cardCount}`)

        const tagCount = await page.locator('#author-posts .y2-tag').count()
        assert.ok(tagCount >= 4, `expected at least 4 tags, got ${tagCount}`)

        const socialCount = await page.locator('nav[aria-label="Social links"] a').count()
        assert.ok(socialCount >= 2, `expected at least 2 social links, got ${socialCount}`)

        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        assert.ok(overflow <= 0, `the author page overflows horizontally by ${overflow}px`)

        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('blog-author-page: with scripts disabled, the profile and cards remain visible', async () => {
      const harness = await startServer()
      try {
        const { context, page } = await openPage(browser, { javaScriptEnabled: false })
        await page.goto(`${harness.origin}${MOUNT}blog-author.html`)
        assert.ok(harness.requests.some(request => request.path === `${MOUNT}styles.css`), 'the stylesheet was not served')
        assert.deepEqual(
          harness.requests.filter(request => request.path.endsWith('.js')),
          [],
          'the page requested design-system JS without scripts',
        )
        assert.equal(await page.locator('#author-name').isVisible(), true, 'the author name is not visible without scripts')
        const cardCount = await page.locator('#author-posts .y2-card').count()
        assert.ok(cardCount >= 3, `expected at least 3 post cards without scripts, got ${cardCount}`)
        assert.equal(await page.locator('#plain').isVisible(), true, 'the plain card is not visible without scripts')
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        assert.ok(overflow <= 0, `the author page overflows horizontally by ${overflow}px without scripts`)
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('blog-newsletter-page: the newsletter recipe renders from the built package', async () => {
      const harness = await startServer()
      try {
        const { context, page } = await openPage(browser)
        const urls = requestedUrls(page)
        await page.goto(`${harness.origin}${MOUNT}blog-newsletter.html`)

        for (const url of urls) assert.ok(url.startsWith(harness.origin), `${url} left the local origin`)
        assert.ok(harness.requests.some(request => request.path === `${MOUNT}styles.css`), 'the stylesheet was not served')

        // native validation blocks an empty required field
        const valid = await page.evaluate(() => document.getElementById('newsletter').checkValidity())
        assert.equal(valid, false, 'empty required field passed validity')

        // each state renders
        assert.equal(await page.locator('#success-alert').isVisible(), true, 'success alert not visible')
        assert.equal(await page.locator('#error-alert').isVisible(), true, 'error alert not visible')
        assert.equal(await page.locator('#retry').isVisible(), true, 'retry button not visible')
        const submittingDisabled = await page.getAttribute('#submitting-button', 'disabled')
        assert.equal(submittingDisabled, '', 'submitting button is not disabled')
        assert.equal(await page.getAttribute('#invalid-email', 'aria-invalid'), 'true', 'invalid email is not marked invalid')

        // consent checkbox required
        const consentCheckboxRequired = await page.getAttribute('#consent-checkbox', 'required')
        assert.equal(consentCheckboxRequired, '', 'consent checkbox is not required')
        const consentValid = await page.evaluate(() => document.getElementById('consent-form').checkValidity())
        assert.equal(consentValid, false, 'consent form passed validity without input')

        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('blog-newsletter-page: with scripts disabled, the form remains usable', async () => {
      const harness = await startServer()
      try {
        const { context, page } = await openPage(browser, { javaScriptEnabled: false })
        await page.goto(`${harness.origin}${MOUNT}blog-newsletter.html`)
        assert.ok(harness.requests.some(request => request.path === `${MOUNT}styles.css`), 'the stylesheet was not served')
        assert.deepEqual(
          harness.requests.filter(request => request.path.endsWith('.js')),
          [],
          'the page requested design-system JS without scripts',
        )
        assert.equal(await page.locator('#plain').isVisible(), true, 'the plain form is not visible without scripts')
        assert.equal(await page.locator('#plain button[type="submit"]').isVisible(), true, 'the plain submit button is not visible without scripts')
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('blog-search-page: the search recipe renders from the built package', async () => {
      const harness = await startServer()
      try {
        const { context, page } = await openPage(browser)
        const urls = requestedUrls(page)
        await page.goto(`${harness.origin}${MOUNT}blog-search.html`)
        await page.waitForFunction(() => window.blogSearchReady === true, null, { timeout: 5000 })

        for (const url of urls) assert.ok(url.startsWith(harness.origin), `${url} left the local origin`)
        assert.ok(harness.requests.some(request => request.path === `${MOUNT}styles.css`), 'the stylesheet was not served')

        // keyboard search field is usable
        const searchInput = page.locator('#search-input')
        assert.equal(await searchInput.isVisible(), true, 'the search input is not visible')
        await searchInput.fill('design')
        assert.equal(await searchInput.inputValue(), 'design', 'the search input did not accept text')

        // suggestions appear while typing in the combobox variant
        const suggestInput = page.locator('#suggest-input')
        await suggestInput.click()
        await suggestInput.type('des')
        await page.waitForFunction(() => {
          const popup = document.getElementById('suggest-popup')
          return !!popup && popup.matches(':popover-open')
        }, null, { timeout: 5000 })
        const visibleSuggestions = await page.locator('#suggest-list .y2-combobox-option:not([hidden])').count()
        assert.ok(visibleSuggestions >= 1, `expected at least 1 suggestion, got ${visibleSuggestions}`)

        // results render
        const cardCount = await page.locator('#results .y2-card').count()
        assert.ok(cardCount >= 3, `expected at least 3 result cards, got ${cardCount}`)
        const tagCount = await page.locator('#results .y2-tag').count()
        assert.ok(tagCount >= 4, `expected at least 4 tags, got ${tagCount}`)
        assert.equal(await page.locator('#results-count').isVisible(), true, 'the results count is not visible')

        // empty state names the query
        const emptyTitle = await page.textContent('#empty .y2-empty-state-title')
        assert.ok(emptyTitle && emptyTitle.includes('zzzz'), `empty title does not name the query: ${emptyTitle}`)

        // error state with retry
        assert.equal(await page.locator('#error-alert').isVisible(), true, 'the error alert is not visible')
        assert.equal(await page.locator('#retry').isVisible(), true, 'the retry button is not visible')

        // loading state
        assert.equal(await page.locator('#loading .y2-spinner').isVisible(), true, 'the loading spinner is not visible')
        const skeletonCount = await page.locator('#loading .y2-skeleton').count()
        assert.ok(skeletonCount >= 3, `expected at least 3 skeletons, got ${skeletonCount}`)

        await context.close()
      } finally {
        await stopServer(harness)
      }
    })

    test('blog-search-page: with scripts disabled, the form remains usable', async () => {
      const harness = await startServer()
      try {
        const { context, page } = await openPage(browser, { javaScriptEnabled: false })
        await page.goto(`${harness.origin}${MOUNT}blog-search.html`)
        assert.ok(harness.requests.some(request => request.path === `${MOUNT}styles.css`), 'the stylesheet was not served')
        assert.deepEqual(
          harness.requests.filter(request => request.path.endsWith('.js')),
          [],
          'the page requested design-system JS without scripts',
        )
        assert.equal(await page.locator('#plain').isVisible(), true, 'the plain search form is not visible without scripts')
        assert.equal(await page.locator('#plain button[type="submit"]').isVisible(), true, 'the plain submit button is not visible without scripts')
        assert.equal(await page.locator('#search-input').isVisible(), true, 'the search input is not visible without scripts')
        await context.close()
      } finally {
        await stopServer(harness)
      }
    })
  })
}
