import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect } from 'storybook/test'
import { retroPalettes, type RetroPalette } from '../index.js'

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

// Resolves a color token to rgb through a probe element and a canvas pixel, so any CSS color
// syntax works: color-mix(in oklab, ...) computes to oklab() in Chromium and Firefox.
function resolve(scope: HTMLElement, token: string): number[] {
  const probe = document.createElement('span')
  probe.style.color = `var(${token})`
  scope.append(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()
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
  ['titlebar-text', 'titlebar', 4.5],
  ['tooltip-text', 'tooltip', 4.5],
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
      // The title bar carries the primary role and its text is the readable of black and white on
      // it, which is the semantic on-primary color for a light or dark primary.
      const onPrimary = contrast(resolve(scope, '--y2-color-titlebar-text'), resolve(scope, '--y2-color-titlebar'))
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
