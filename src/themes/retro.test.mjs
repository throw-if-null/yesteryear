// Feature: the retro theme's palette data. Boundary: the entry in dist/, imported as a consumer
// imports it, and the stylesheet's color axes loaded into a page of a real browser. Run
// `npm run build` first.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import * as playwright from 'playwright'
import ts from 'typescript'

const DIST = fileURLToPath(new URL('../../dist/', import.meta.url))

assert.ok(existsSync(join(DIST, 'index.js')), 'dist/index.js is missing: run `npm run build` first')

const native = await import(new URL('../../dist/index.js', import.meta.url).href)

const ROLES = ['bg', 'surface', 'border', 'muted', 'text', 'primary', 'accent', 'danger']

const PALETTE_ROLES = {
  pastel: {
    bg: 'oklch(0.973528 0.026053 90.0953)',
    surface: 'oklch(1.000000 0.000000 89.8756)',
    border: 'oklch(0.630415 0.101306 183.0314)',
    muted: 'oklch(0.602553 0.023449 71.9743)',
    text: 'oklch(0.256656 0.022256 63.5675)',
    primary: 'oklch(0.625314 0.213852 1.0163)',
    accent: 'oklch(0.779558 0.131888 60.5797)',
    danger: 'oklch(0.557781 0.164437 32.2757)',
  },
  zine: {
    bg: 'oklch(0.973077 0.004119 91.4462)',
    surface: 'oklch(1.000000 0.000000 89.8756)',
    border: 'oklch(0.613298 0.059456 203.0070)',
    muted: 'oklch(0.500910 0.027252 69.2179)',
    text: 'oklch(0.236897 0.018412 47.9240)',
    primary: 'oklch(0.410622 0.135197 16.3204)',
    accent: 'oklch(0.478068 0.089115 89.3843)',
    danger: 'oklch(0.445858 0.125227 33.2637)',
  },
  vaporwave: {
    bg: 'oklch(0.173880 0.024895 279.8033)',
    surface: 'oklch(0.236290 0.033039 275.8945)',
    border: 'oklch(0.680802 0.087041 187.5779)',
    muted: 'oklch(0.727458 0.047607 292.1206)',
    text: 'oklch(0.956050 0.012357 317.7420)',
    primary: 'oklch(0.747523 0.145373 341.2222)',
    accent: 'oklch(0.908353 0.087273 188.5678)',
    danger: 'oklch(0.680447 0.150931 11.6712)',
  },
}

// The exact recipe of D-46 and the UI-096 issue, written as CSS for the browser to resolve on the
// same scope as the token it describes.
const DERIVED_RECIPES = {
  'neutral-0': 'var(--y2-palette-bg)',
  'neutral-50': 'color-mix(in oklab, var(--y2-palette-bg), var(--y2-palette-surface))',
  'neutral-100': 'var(--y2-palette-surface)',
  'neutral-200': 'color-mix(in oklab, var(--y2-palette-surface), var(--y2-palette-border))',
  'neutral-300': 'var(--y2-palette-border)',
  'neutral-400': 'color-mix(in oklab, var(--y2-palette-border), var(--y2-palette-muted))',
  'neutral-600': 'var(--y2-palette-muted)',
  'neutral-700': 'color-mix(in oklab, var(--y2-palette-muted), var(--y2-palette-text))',
  'neutral-800': 'var(--y2-palette-text)',
  'primary-light': 'color-mix(in oklab, var(--y2-palette-primary) 20%, var(--y2-palette-bg))',
  'accent-hover': 'color-mix(in oklab, var(--y2-palette-accent) 85%, var(--y2-palette-text))',
  'red-200': 'color-mix(in oklab, var(--y2-palette-danger) 60%, var(--y2-palette-bg))',
  'red-300': 'var(--y2-palette-danger)',
  paper: 'var(--y2-palette-bg)',
  'purple-600': 'color-mix(in oklab, var(--y2-palette-primary), var(--y2-palette-accent))',
}

// The exact highlight-token recipes of D-49 as refined by D-53, written as CSS for the browser to
// resolve on the same scope as the token it describes.
const HIGHLIGHT_RECIPES = {
  keyword: 'color-mix(in oklab, var(--y2-palette-primary) 70%, var(--y2-palette-text))',
  string: 'color-mix(in oklab, var(--y2-palette-accent) 55%, var(--y2-palette-text))',
  number: 'color-mix(in oklab, var(--y2-palette-danger) 85%, var(--y2-palette-text))',
  comment: 'var(--y2-color-text-muted)',
  function: 'color-mix(in oklab, color-mix(in oklab, var(--y2-palette-primary), var(--y2-palette-accent)) 65%, var(--y2-palette-text))',
  type: 'color-mix(in oklab, var(--y2-palette-border) 60%, var(--y2-palette-text))',
  punctuation: 'var(--y2-color-text)',
}

// The type errors TypeScript reports in `source`, compiled as a consumer's module beside the native
// entry. Errors inside the packages' declaration files are left out: an import that does not resolve
// gives `any`, which the type checks in `source` reject.
function typeErrors(source, moduleOptions) {
  const file = join(DIST, 'consumer.ts')
  const options = {
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    target: ts.ScriptTarget.ES2023,
    lib: ['lib.es2023.d.ts', 'lib.dom.d.ts'],
    types: [],
    ...moduleOptions,
  }
  const host = ts.createCompilerHost(options)
  const { getSourceFile, fileExists, readFile } = host
  host.getSourceFile = (name, languageVersion, ...rest) =>
    name === file ? ts.createSourceFile(name, source, languageVersion) : getSourceFile.call(host, name, languageVersion, ...rest)
  host.fileExists = name => name === file || fileExists.call(host, name)
  host.readFile = name => (name === file ? source : readFile.call(host, name))
  return ts
    .getPreEmitDiagnostics(ts.createProgram([file], options, host))
    .filter(diagnostic => diagnostic.file?.fileName === file)
    .map(diagnostic => ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'))
}

test('palette-data: the entry exports the three retro palettes', () => {
  assert.deepEqual(native.retroPalettes, ['pastel', 'zine', 'vaporwave'])
})

test('palette-data-equal: the native declarations export RetroPalette', () => {
  const errors = typeErrors(`
    import { retroPalettes, type RetroPalette } from './index.js'

    const palettes: readonly RetroPalette[] = retroPalettes
    void palettes

    // @ts-expect-error Not a palette.
    const palette: RetroPalette = 'red'
    void palette

    // @ts-expect-error A 2.x palette, removed by D-46.
    const old: RetroPalette = 'teal'
    void old
  `, { module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext })
  assert.deepEqual(errors, [])
})

test('palette-blocks: every built-in block sets its eight roles and on-primary', () => {
  const css = readFileSync(new URL('./retro.css', import.meta.url), 'utf8')
  const blocks = [...css.matchAll(/\[data-palette="([^"]+)"\]\s*\{([^}]*)\}/g)]
  assert.deepEqual(blocks.map(([, name]) => name), ['pastel', 'zine', 'vaporwave'])
  for (const [, name, body] of blocks) {
    const declarations = [...body.matchAll(/--y2-palette-([a-z0-9-]+)\s*:/g)].map(([, token]) => token)
    assert.deepEqual(declarations, [...ROLES, 'on-primary'], `${name} declarations`)
    for (const line of body.split('\n').map(text => text.trim()).filter(Boolean)) {
      assert.match(line, /^--y2-palette-[a-z0-9-]+: .+;$/, `${name} declares something other than a palette token: ${line}`)
    }
  }
})

const ORIGIN = 'http://ui.test'
const ENGINES = (process.env.UI_ENGINES ?? 'chromium').split(',').map(name => name.trim())

// Serves `attributes` on <html> and the build output beside it.
async function openPage(browser, attributes) {
  const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
  await context.route(`${ORIGIN}/**`, route => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/') {
      return route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><html lang="en"${attributes}><head><link rel="stylesheet" href="/styles.css"></head><body style="margin: 0"></body></html>`,
      })
    }
    const file = join(DIST, pathname)
    return existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 })
  })
  const page = await context.newPage()
  await page.goto(`${ORIGIN}/`)
  await page.evaluate(() => document.fonts.ready)
  return page
}

// The tokens of `selector`'s scope, read through a probe element so that a token that chains a
// palette value resolves to a concrete color.
const tokensOf = (page, selector = 'html') => page.evaluate(selector => {
  const scope = document.querySelector(selector)
  const probe = document.createElement('span')
  scope.append(probe)
  const style = getComputedStyle(probe)
  const read = token => {
    probe.style.color = `var(${token})`
    return style.color
  }
  const tokens = {
    titlebar: read('--y2-color-titlebar'),
    bg: read('--y2-color-bg'),
    surface: read('--y2-color-surface'),
    border: getComputedStyle(scope).getPropertyValue('--y2-border-width').trim(),
    heading: getComputedStyle(scope).getPropertyValue('--y2-font-heading').trim(),
  }
  probe.remove()
  return tokens
}, selector)

const rolesOf = (page, selector = 'html') => page.evaluate(([selector, roles]) => {
  const scope = document.querySelector(selector)
  const probe = document.createElement('span')
  scope.append(probe)
  const read = token => {
    probe.style.color = `var(--y2-palette-${token})`
    return getComputedStyle(probe).color
  }
  const result = Object.fromEntries(roles.map(token => [token, read(token)]))
  probe.remove()
  return result
}, [selector, ROLES])

const derivedOf = (page, selector = 'html') => page.evaluate(([selector, recipes]) => {
  const scope = document.querySelector(selector)
  const measure = value => {
    const probe = document.createElement('span')
    scope.append(probe)
    probe.style.color = value
    const resolved = getComputedStyle(probe).color
    probe.remove()
    return resolved
  }
  return Object.fromEntries(Object.entries(recipes).map(([token, recipe]) => [
    token,
    { actual: measure(`var(--y2-palette-${token})`), expected: measure(recipe) },
  ]))
}, [selector, DERIVED_RECIPES])

const highlightOf = (page, selector = 'html') => page.evaluate(([selector, recipes]) => {
  const scope = document.querySelector(selector)
  const measure = value => {
    const probe = document.createElement('span')
    scope.append(probe)
    probe.style.color = value
    const resolved = getComputedStyle(probe).color
    probe.remove()
    return resolved
  }
  return Object.fromEntries(Object.entries(recipes).map(([token, recipe]) => [
    token,
    { actual: measure(`var(--y2-color-code-${token})`), expected: measure(recipe) },
  ]))
}, [selector, HIGHLIGHT_RECIPES])

const onPrimaryOf = (page, selector = 'html') => page.evaluate(selector => {
  const scope = document.querySelector(selector)
  const probe = document.createElement('span')
  scope.append(probe)
  const read = token => {
    probe.style.color = `var(--y2-palette-${token})`
    return getComputedStyle(probe).color
  }
  const result = { onPrimary: read('on-primary'), primary: read('primary'), bg: read('bg'), text: read('text') }
  probe.remove()
  return result
}, selector)

// Probe-normalize an authored color spelling to the browser's computed serialization, so oklch-authored
// roles can be compared computed-against-computed without trailing-zero normalization mismatches.
const probeColor = (page, value) => page.evaluate(value => {
  const probe = document.createElement('span')
  document.body.append(probe)
  probe.style.color = value
  const resolved = getComputedStyle(probe).color
  probe.remove()
  return resolved
}, value)

const expectedRolesOf = (page, authored) => page.evaluate(authored => {
  const probe = document.createElement('span')
  document.body.append(probe)
  const read = value => {
    probe.style.color = value
    return getComputedStyle(probe).color
  }
  const out = Object.fromEntries(Object.entries(authored).map(([key, value]) => [key, read(value)]))
  probe.remove()
  return out
}, authored)

for (const engine of ENGINES) {
  describe(engine, () => {
    let browser
    before(async () => {
      browser = await playwright[engine].launch()
    })
    after(async () => {
      await browser?.close()
    })

    test('theme-axis-removed: a data-theme attribute has no effect on the root or a subtree', async () => {
      const plain = await openPage(browser, '')
      const folded = await tokensOf(plain)
      await plain.context().close()

      // A leftover 1.x attribute, of either theme name, changes nothing (D-39).
      for (const attributes of [' data-theme="retro"', ' data-theme="default"']) {
        const themed = await openPage(browser, attributes)
        assert.deepEqual(await tokensOf(themed), folded, `${attributes} changed the root tokens`)
        // No restore inside a subtree either: the attribute does nothing there.
        await themed.evaluate(() => {
          const scope = document.createElement('div')
          scope.dataset.theme = 'default'
          document.body.append(scope)
        })
        assert.deepEqual(await tokensOf(themed, 'div[data-theme="default"]'), folded, 'a data-theme="default" subtree restored another theme')
        await themed.context().close()
      }
    })

    test('palettes-remain: each data-palette value applies exactly as the retro theme documents', async () => {
      const titlebars = {
        pastel: 'oklch(0.625314 0.213852 1.0163)',
        zine: 'oklch(0.410622 0.135197 16.3204)',
        vaporwave: 'oklch(0.747523 0.145373 341.2222)',
      }
      for (const [palette, titlebar] of Object.entries(titlebars)) {
        const page = await openPage(browser, ` data-palette="${palette}"`)
        assert.equal((await tokensOf(page)).titlebar, await probeColor(page, titlebar), `${palette} titlebar`)
        assert.deepEqual(await rolesOf(page), await expectedRolesOf(page, PALETTE_ROLES[palette]), `${palette} roles`)
        await page.context().close()
      }
    })

    test('palette-default: the root roles are the 80s pastel palette', async () => {
      const page = await openPage(browser, '')
      assert.deepEqual(await rolesOf(page), await expectedRolesOf(page, PALETTE_ROLES.pastel))
      await page.context().close()
    })

    test('palette-derived: every derived token resolves by its color-mix recipe on the root and a subtree', async () => {
      const root = await openPage(browser, '')
      for (const [token, { actual, expected }] of Object.entries(await derivedOf(root))) {
        assert.equal(actual, expected, `${token} differs from its recipe on the root`)
      }
      const rootOnPrimary = await onPrimaryOf(root)
      assert.equal(rootOnPrimary.onPrimary, await probeColor(root, 'oklch(0.000000 0.000000 0.0000)'), 'the default pastel root on-primary is black')
      await root.context().close()

      for (const palette of native.retroPalettes) {
        const page = await openPage(browser, ` data-palette="${palette}"`)
        for (const [token, { actual, expected }] of Object.entries(await derivedOf(page))) {
          assert.equal(actual, expected, `${token} differs from its recipe in ${palette}`)
        }
        const onPrimary = await onPrimaryOf(page)
        const expected = palette === 'pastel' ? await probeColor(page, 'oklch(0.000000 0.000000 0.0000)') : onPrimary.bg
        assert.equal(onPrimary.onPrimary, expected, `${palette} on-primary`)
        await page.context().close()
      }

      // A subtree palette re-resolves the derived tokens inside a differently painted root.
      const nested = await openPage(browser, ' data-palette="zine"')
      await nested.evaluate(() => {
        const scope = document.createElement('div')
        scope.id = 'nested'
        scope.dataset.palette = 'vaporwave'
        document.body.append(scope)
      })
      assert.deepEqual(await rolesOf(nested, '#nested'), await expectedRolesOf(nested, PALETTE_ROLES.vaporwave))
      for (const [token, { actual, expected }] of Object.entries(await derivedOf(nested, '#nested'))) {
        assert.equal(actual, expected, `${token} differs from its recipe in a nested vaporwave scope`)
      }
      await nested.context().close()
    })

    test('highlight-tokens: every syntax token resolves by its recipe on the root, built-ins and a custom palette', async () => {
      const root = await openPage(browser, '')
      for (const [token, { actual, expected }] of Object.entries(await highlightOf(root))) {
        assert.equal(actual, expected, `${token} differs from its recipe on the root`)
      }
      await root.context().close()

      for (const palette of native.retroPalettes) {
        const page = await openPage(browser, ` data-palette="${palette}"`)
        for (const [token, { actual, expected }] of Object.entries(await highlightOf(page))) {
          assert.equal(actual, expected, `${token} differs from its recipe in ${palette}`)
        }
        await page.context().close()
      }

      // A custom palette on a data-palette scope re-resolves every syntax token from its eight roles.
      const custom = await openPage(browser, ' data-palette="pastel"')
      await custom.evaluate(palette => {
        const scope = document.createElement('div')
        scope.id = 'custom'
        scope.dataset.palette = 'custom'
        for (const [role, color] of Object.entries(palette)) scope.style.setProperty(`--y2-palette-${role}`, color)
        document.body.append(scope)
      }, {
        bg: '#101820',
        surface: '#18242c',
        border: '#4e9a8f',
        muted: '#8a9aa3',
        text: '#f0f4f1',
        primary: '#d94f8c',
        accent: '#e6b15a',
        danger: '#d05a45',
      })
      for (const [token, { actual, expected }] of Object.entries(await highlightOf(custom, '#custom'))) {
        assert.equal(actual, expected, `${token} differs from its recipe in a custom palette`)
      }
      await custom.context().close()
    })

    test('mode-axis-removed: a data-mode attribute has no effect on the root (D-45)', async () => {
      const plain = await openPage(browser, '')
      const folded = await tokensOf(plain)
      await plain.context().close()

      // A leftover 2.x axis, of either value, changes nothing.
      for (const attributes of [' data-mode="dark"', ' data-mode="light"']) {
        const themed = await openPage(browser, attributes)
        assert.deepEqual(await tokensOf(themed), folded, `${attributes} changed the root tokens`)
        await themed.context().close()
      }
    })
  })
}
