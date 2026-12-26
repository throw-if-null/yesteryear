import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect } from 'storybook/test'
import { DERIVED_TOKENS, PALETTE_TOKENS, retroPalettes, type RetroPalette } from '../index.js'

const searchGlyph = `<svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2">
  <circle cx="7" cy="7" r="4.5"></circle>
  <path d="M10.5 10.5L14 14"></path>
</svg>`

// The markup that the legacy story renders (docs/migration/dom-baseline/foundations-palettes.html),
// without what Base UI adds: no tabindex or generated id, and aria-pressed instead of data-pressed.
// The buttons and the toggle have their native markup, which leaves out default values.
function scope(palette: RetroPalette): string {
  const titleId = `palettes-${palette}-title`
  return `
    <div data-palette="${palette}" data-testid="${palette}" style="padding: 12px; background: var(--y2-color-bg)">
      <section class="y2-chrome y2-window" aria-labelledby="${titleId}">
        <div class="y2-chrome-titlebar">
          <span class="y2-chrome-title" id="${titleId}">${palette}</span>
        </div>
        <div class="y2-window-body">
          <div style="display: grid; gap: 8px">
            <p class="y2-text" data-y2-size="sm" data-y2-tone="default">Body text</p>
            <p class="y2-text" data-y2-size="sm" data-y2-tone="muted">Muted text</p>
            <div style="padding: 4px; background: var(--y2-color-highlight); color: var(--y2-color-highlight-text)">
              <span class="y2-text" data-y2-size="sm" data-y2-tone="default">Selected row</span> <span class="y2-text" data-y2-size="sm" data-y2-tone="muted">muted</span>
            </div>
            <div class="y2-input-group">
              <span class="y2-input-group-icon" aria-hidden="true">${searchGlyph}</span>
              <input class="y2-input" aria-label="Search ${palette}" placeholder="Search location...">
            </div>
            <div style="display: flex; flex-wrap: wrap; gap: 6px">
              <button type="button" class="y2-button" data-y2-variant="primary" data-y2-size="sm">Save</button>
              <button type="button" class="y2-button" data-y2-size="sm">Cancel</button>
              <button type="button" class="y2-button" data-y2-variant="danger" data-y2-size="sm">Delete</button>
              <button type="button" class="y2-button y2-toggle" data-y2-size="sm" aria-pressed="true">Pressed</button>
              <span class="y2-badge" data-y2-variant="accent">3</span>
            </div>
          </div>
        </div>
      </section>
    </div>`
}

// Every retro palette, each in its own scope. The a11y check covers the rendered text; the play
// function also checks token pairs that need a hover or focus state to render.
const allPalettes = () => `
  <div style="display: grid; grid-template-columns: repeat(2, 300px); gap: 16px">
    ${retroPalettes.map(palette => scope(palette)).join('')}
  </div>`

const meta = {
  title: 'Foundations/Palettes',
  render: allPalettes,
  parameters: { layout: 'padded' },
} satisfies Meta

export default meta
type Story = StoryObj

// Inverse of the sRGB -> OKLab -> OKLCH conversion used to author the palette roles (D-55):
// OKLCH -> OKLab -> linear sRGB -> sRGB, so an oklch(...) computed value resolves to RGB bytes
// without relying on canvas color parsing.
function oklchToSrgb(L: number, C: number, H: number): number[] {
  const hr = (H * Math.PI) / 180
  const a = C * Math.cos(hr)
  const b = C * Math.sin(hr)
  const lp = L + 0.3963377774 * a + 0.2158037573 * b
  const mp = L - 0.1055613458 * a - 0.0638541728 * b
  const sp = L - 0.0894841775 * a - 1.291485548 * b
  const l = lp ** 3
  const m = mp ** 3
  const s = sp ** 3
  const lr = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
  const mg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
  const bl = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
  const toSrgb = (x: number) => {
    const v = x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055
    return Math.round(Math.min(1, Math.max(0, v)) * 255)
  }
  return [toSrgb(lr), toSrgb(mg), toSrgb(bl)]
}

function parseColorToRgb(value: string): number[] | null {
  const v = value.trim()
  const oklch = v.match(/^oklch\(\s*([^\s)]+)\s+([^\s)]+)\s+([^\s)]+)(?:\s*\/\s*[^)]+)?\s*\)$/i)
  if (oklch) {
    const L = oklch[1].endsWith('%') ? parseFloat(oklch[1]) / 100 : parseFloat(oklch[1])
    const C = oklch[2].endsWith('%') ? parseFloat(oklch[2]) / 100 : parseFloat(oklch[2])
    const H = parseFloat(oklch[3])
    return oklchToSrgb(L, C, H)
  }
  const rgb = v.match(/^rgba?\(\s*(\d+)\s*,?\s*(\d+)\s*,?\s*(\d+)/i)
  if (rgb) return [parseInt(rgb[1], 10), parseInt(rgb[2], 10), parseInt(rgb[3], 10)]
  return null
}

// Resolves a color token to rgb through a probe element and a canvas pixel, so any CSS color
// syntax works: color-mix(in oklab, ...) computes to oklab() in Chromium and Firefox.
function resolve(scope: HTMLElement, token: string): number[] {
  const probe = document.createElement('span')
  probe.style.color = `var(${token})`
  scope.append(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()
  const parsed = parseColorToRgb(computed)
  if (parsed) return parsed
  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = 1
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.fillStyle = computed
  context.fillRect(0, 0, 1, 1)
  return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3)
}

function luminance([r, g, b]: number[]) {
  const [R, G, B] = [r, g, b].map(c => c / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * R + 0.7152 * G + 0.0722 * B
}

function contrast(a: number[], b: number[]) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const surfaces = ['bg', 'surface', 'surface-raised', 'surface-sunken', 'surface-hover']
const pairs: Array<[string, string, number]> = [
  ...surfaces.flatMap(s => [['text', s, 4.5], ['text-muted', s, 4.5]] as Array<[string, string, number]>),
  ['highlight-text', 'highlight', 4.5],
  ['text-muted', 'highlight', 4.5],
  ['accent-text', 'accent', 4.5],
  ['accent-text', 'accent-hover', 4.5],
  ['danger-text', 'danger', 4.5],
  ['danger-text', 'danger-hover', 4.5],
  ['danger', 'bg', 4.5],
  ['danger', 'surface', 4.5],
  ['danger', 'surface-raised', 4.5],
  ['danger', 'surface-sunken', 3],
  ['titlebar-text', 'titlebar', 4.5],
  ['tooltip-text', 'tooltip', 4.5],
  ...['keyword', 'string', 'number', 'comment', 'function', 'type', 'punctuation'].map(
    token => [`code-${token}`, 'surface-raised', 4.5] as [string, string, number],
  ),
  ...['bg', 'surface', 'surface-sunken'].flatMap(s => [['border', s, 3], ['focus', s, 3]] as Array<[string, string, number]>),
]

export const AllPalettes: Story = {
  play: async ({ canvas }) => {
    const failures: string[] = []
    for (const palette of retroPalettes) {
      const scope = canvas.getByTestId(palette)
      for (const [fg, bg, min] of pairs) {
        const ratio = contrast(resolve(scope, `--y2-color-${fg}`), resolve(scope, `--y2-color-${bg}`))
        if (ratio < min) failures.push(`${palette}: ${fg} on ${bg} is ${ratio.toFixed(2)}, needs ${min}`)
      }
      // The palette's on-primary on primary: pastel's black on pink, zine's cream and
      // vaporwave's background on their title bars.
      const onPrimary = contrast(resolve(scope, '--y2-palette-on-primary'), resolve(scope, '--y2-palette-primary'))
      if (onPrimary < 4.5) failures.push(`${palette}: on-primary on primary is ${onPrimary.toFixed(2)}, needs 4.5`)
    }
    await expect(failures).toEqual([])
  },
}

export const PalettesDiffer: Story = {
  play: async ({ canvas }) => {
    const titlebars = retroPalettes.map(p => resolve(canvas.getByTestId(p), '--y2-color-titlebar').join())
    await expect(new Set(titlebars).size).toBe(retroPalettes.length)
  },
}

// One chip per palette token, per palette: the eight roles, on-primary and every derived token,
// so every token is visible even where no component reaches it, and the token name is text
// beside the chip, so the page is readable without color.
const SWATCH_TOKENS = [...PALETTE_TOKENS, 'on-primary', ...DERIVED_TOKENS] as const

function swatches(palette: RetroPalette): string {
  const chip = (token: string) => `
      <span style="display: inline-flex; align-items: center; gap: 6px; font-family: var(--y2-font-heading); font-size: var(--y2-font-size-xs)">
        <span data-token="${token}" aria-hidden="true" style="width: 16px; height: 16px; border: var(--y2-border-width) solid var(--y2-color-border); background: var(--y2-palette-${token})"></span>
        ${token}
      </span>`
  return `
    <div data-palette="${palette}" data-testid="swatches-${palette}" style="padding: 12px; background: var(--y2-color-bg); color: var(--y2-color-text); display: grid; gap: 8px">
      <p class="y2-overline" style="margin: 0">${palette}</p>
      <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px 12px">
        ${SWATCH_TOKENS.map(chip).join('')}
      </div>
    </div>`
}

export const Swatches: Story = {
  render: () => `<div style="display: grid; grid-template-columns: repeat(2, 320px); gap: 16px">${retroPalettes.map(swatches).join('')}</div>`,
  play: async ({ canvas }) => {
    const failures: string[] = []
    for (const palette of retroPalettes) {
      const scope = canvas.getByTestId(`swatches-${palette}`)
      for (const token of [...PALETTE_TOKENS, 'on-primary', ...DERIVED_TOKENS]) {
        const property = `--y2-palette-${token}`
        const declared = getComputedStyle(scope).getPropertyValue(property).trim()
        if (declared === '') {
          failures.push(`${palette}: ${token} resolves empty`)
          continue
        }
        // The probe read, compared with the declared value resolved the same way.
        const probed = resolve(scope, property)
        const expected = probeValue(scope, declared)
        if (probed.join() !== expected.join()) failures.push(`${palette}: ${token} probes ${probed.join()} but is ${declared}`)
        // The chip itself carries the same token.
        const chip = scope.querySelector<HTMLElement>(`[data-token="${token}"]`)
        if (!chip || !chip.getAttribute('style')?.includes(`var(${property})`)) failures.push(`${palette}: ${token} has no chip`)
      }
    }
    await expect(failures).toEqual([])
  },
}

// A literal color value resolved to rgb through a canvas pixel, as resolve() does for a token, so
// a color-mix() value that computes to oklab() compares equal.
function probeValue(scope: HTMLElement, value: string): number[] {
  const probe = document.createElement('span')
  probe.style.color = value
  scope.append(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()
  const parsed = parseColorToRgb(computed)
  if (parsed) return parsed
  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = 1
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.fillStyle = computed
  context.fillRect(0, 0, 1, 1)
  return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3)
}
