import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect } from 'storybook/test'
import { retroPalettes } from '../../../index.js'

// The attributes of the three retro palettes.
const themes = retroPalettes.map(palette => ({ theme: 'retro', palette }))

// Runs `check` on a copy of `element` in each theme, inside a scope with the theme's attributes. In
// one palette, two tokens can have the same value, such as --y2-color-text and
// --y2-color-accent-text. A new copy has no transition running.
async function inEachTheme(element: HTMLElement, check: (copy: HTMLElement, theme: string) => Promise<void>) {
  for (const attributes of themes) {
    const scope = document.createElement('div')
    Object.assign(scope.dataset, attributes)
    scope.innerHTML = element.outerHTML
    element.after(scope)
    try {
      await check(scope.firstElementChild as HTMLElement, Object.values(attributes).join(' '))
    } finally {
      scope.remove()
    }
  }
}

// The icon family is CSS-only: one class on the <svg>, and the path data is copied from the Icon
// page. The builder below wraps a line path in the canonical decorative call (D-51).
const line = (d: string) => `<svg class="y2-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
  <path d="${d}"></path>
</svg>`

const github = `<svg class="y2-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
  <path fill-rule="evenodd" d="M12 6L7 3.5L5.8 8.8C5 14 8 18 12 18C16 18 19 14 18.2 8.8L17 3.5ZM9.2 11.5A1.2 1.2 0 1 0 11.6 11.5A1.2 1.2 0 1 0 9.2 11.5M12.4 11.5A1.2 1.2 0 1 0 14.8 11.5A1.2 1.2 0 1 0 12.4 11.5"></path>
</svg>`

const google = `<svg class="y2-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
  <path d="M20.97 12.78A9 9 0 1 1 18.36 5.64L15.18 8.82A4.5 4.5 0 1 0 16.48 12.39Z"></path>
  <path d="M11.5 10.5H20V14.5H11.5Z"></path>
</svg>`

type IconEntry = { name: string; svg: string }

const ICONS: IconEntry[] = [
  { name: 'check', svg: line('M5 12.5L9.5 17 19 7.5') },
  { name: 'close', svg: line('M6 6L18 18M18 6L6 18') },
  { name: 'copy', svg: line('M11 9H17A2 2 0 0 1 19 11V17A2 2 0 0 1 17 19H11A2 2 0 0 1 9 17V11A2 2 0 0 1 11 9ZM5 15V7A2 2 0 0 1 7 5H15') },
  { name: 'link', svg: line('M7 8.5H11A3.5 3.5 0 0 1 14.5 12A3.5 3.5 0 0 1 11 15.5H7A3.5 3.5 0 0 1 3.5 12A3.5 3.5 0 0 1 7 8.5ZM13.5 8.5H17.5A3.5 3.5 0 0 1 21 12A3.5 3.5 0 0 1 17.5 15.5H13.5A3.5 3.5 0 0 1 10 12A3.5 3.5 0 0 1 13.5 8.5Z') },
  { name: 'image', svg: line('M6 5H18A2 2 0 0 1 20 7V17A2 2 0 0 1 18 19H6A2 2 0 0 1 4 17V7A2 2 0 0 1 6 5ZM10.6 9.6A1.6 1.6 0 1 1 7.4 9.6A1.6 1.6 0 1 1 10.6 9.6M5 17.5L9.5 12.5 13 16 15.5 13.5 19 17.5') },
  { name: 'bold', svg: line('M7.5 5H13A3.5 3.5 0 0 1 13 12H7.5ZM7.5 12H14A3.5 3.5 0 0 1 14 19H7.5Z') },
  { name: 'italic', svg: line('M10 5H16M8 19H14M14.5 5L9.5 19') },
  { name: 'heading', svg: line('M6 5V19M18 5V19M6 12H18') },
  { name: 'quote', svg: line('M5 11A4 4 0 0 1 9 7H10.5V11.5A4.5 4.5 0 0 0 6 16M13.5 11A4 4 0 0 1 17.5 7H19V11.5A4.5 4.5 0 0 0 14.5 16') },
  { name: 'code', svg: line('M8.5 8L4.5 12 8.5 16M15.5 8L19.5 12 15.5 16M13.5 6L10.5 18') },
  { name: 'list', svg: line('M9 7H20M9 12H20M9 17H20M4.5 7H4.51M4.5 12H4.51M4.5 17H4.51') },
  { name: 'list-ordered', svg: line('M9.5 7H20M9.5 12H20M9.5 17H20M4.5 5.2L6 4.4V9.6M4 10.4H7L4 13.8H7M4 15.2H6.6M4 18.8H6.6M6.6 15.2A1.9 1.9 0 0 1 6.6 18.8') },
  { name: 'eye', svg: line('M3.5 12C3.5 12 7 6.5 12 6.5C17 6.5 20.5 12 20.5 12C20.5 12 17 17.5 12 17.5C7 17.5 3.5 12 3.5 12ZM14.5 12A2.5 2.5 0 1 1 9.5 12A2.5 2.5 0 1 1 14.5 12') },
  { name: 'eye-off', svg: line('M4 4L20 20M9.3 5.6C10.1 5.5 11 5.5 12 5.5C17 5.5 20.5 12 20.5 12C20.5 12 19 14.4 16.6 16.2M7.2 7.3C4.9 9 3.5 12 3.5 12C3.5 12 7 18.5 12 18.5C13.9 18.5 15.6 17.7 17 16.6M10.2 10.2A2.5 2.5 0 0 0 13.8 13.8') },
  { name: 'upload', svg: line('M12 15.5V5M8 8.5L12 4.5 16 8.5M4.5 16V18.5A1.5 1.5 0 0 0 6 20H18A1.5 1.5 0 0 0 19.5 18.5V16') },
  { name: 'menu', svg: line('M4 7H20M4 12H20M4 17H20') },
  { name: 'search', svg: line('M16.8 10.6A6.3 6.3 0 1 1 4.2 10.6A6.3 6.3 0 1 1 16.8 10.6M15.4 15.4L20 20') },
  { name: 'chevron-up', svg: line('M5.5 14.5L12 8 18.5 14.5') },
  { name: 'chevron-down', svg: line('M5.5 9.5L12 16 18.5 9.5') },
  { name: 'chevron-left', svg: line('M14.5 5.5L8 12 14.5 18.5') },
  { name: 'chevron-right', svg: line('M9.5 5.5L16 12 9.5 18.5') },
  { name: 'calendar', svg: line('M6.5 6.5H17.5A1.5 1.5 0 0 1 19 8V17.5A1.5 1.5 0 0 1 17.5 19H6.5A1.5 1.5 0 0 1 5 17.5V8A1.5 1.5 0 0 1 6.5 6.5ZM5 10.5H19M8.5 4.5V6.5M15.5 4.5V6.5M8.5 14H10M14 14H15.5') },
  { name: 'tag', svg: line('M4 12V5A1 1 0 0 1 5 4H12L20 12 12 20 4 12ZM9 8A1 1 0 1 1 7 8A1 1 0 1 1 9 8') },
  { name: 'user', svg: line('M15.5 8A3.5 3.5 0 1 1 8.5 8A3.5 3.5 0 1 1 15.5 8M5 20A7.2 7.2 0 0 1 19 20') },
  { name: 'log-out', svg: line('M10 5H6A2 2 0 0 0 4 7V17A2 2 0 0 0 6 19H10M14.5 8.5L18 12 14.5 15.5M9.5 12H18') },
  { name: 'mail', svg: line('M5 6H19A2 2 0 0 1 21 8V16A2 2 0 0 1 19 18H5A2 2 0 0 1 3 16V8A2 2 0 0 1 5 6ZM3.5 8.5L12 13.5 20.5 8.5') },
  { name: 'key', svg: line('M11.5 14A3.5 3.5 0 1 1 4.5 14A3.5 3.5 0 1 1 11.5 14M10.6 11.4L19.5 4.5M15.5 8.5L17.5 10.5M13.5 10.5L15.5 12.5') },
  { name: 'github', svg: github },
  { name: 'google', svg: google },
]

const meta = {
  title: 'Components/Icon',
} satisfies Meta

export default meta
type Story = StoryObj

export const EveryIcon: Story = {
  render: () => `
    <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 12px">
      ${ICONS.map(({ name, svg }) => `<span style="display: block; text-align: center">
        ${svg}
        <span class="y2-text" data-y2-size="xs" style="display: block">${name}</span>
      </span>`).join('')}
    </div>`,
  play: async ({ canvasElement }) => {
    const icons = Array.from(canvasElement.querySelectorAll('.y2-icon')) as HTMLElement[]
    await expect(icons.length).toBe(29)
    for (const icon of icons) {
      await expect(icon).toHaveAttribute('aria-hidden', 'true')
      await expect(icon).toHaveAttribute('focusable', 'false')
      const style = getComputedStyle(icon)
      await expect(style.display).toBe('inline-block')
      await expect(style.flexShrink).toBe('0')
      await expect(style.verticalAlign).toBe('middle')
      await expect(style.width).toBe('16px')
      await expect(style.height).toBe('16px')
    }
  },
}

export const Sizes: Story = {
  render: () => `
    <div style="display: flex; gap: 16px; align-items: center">
      <span>${line('M5 12.5L9.5 17 19 7.5')}</span>
      <span style="--y2-icon-size: 2rem">${line('M5 12.5L9.5 17 19 7.5')}</span>
      <span style="--y2-icon-size: 1.5rem">${line('M5 12.5L9.5 17 19 7.5')}</span>
    </div>`,
  play: async ({ canvasElement }) => {
    const icons = Array.from(canvasElement.querySelectorAll('.y2-icon')) as HTMLElement[]
    await expect(getComputedStyle(icons[0]).width).toBe('16px')
    await expect(getComputedStyle(icons[0]).height).toBe('16px')
    await expect(getComputedStyle(icons[1]).width).toBe('32px')
    await expect(getComputedStyle(icons[1]).height).toBe('32px')
    await expect(getComputedStyle(icons[2]).width).toBe('24px')
    await expect(getComputedStyle(icons[2]).height).toBe('24px')
    const big = icons[1]
    await inEachTheme(big.parentElement!, async (copy, theme) => {
      const svg = copy.querySelector('.y2-icon') as HTMLElement
      await expect(getComputedStyle(svg).width, theme).toBe('32px')
    })
  },
}

export const InheritedColor: Story = {
  render: () => `
    <div style="display: grid; gap: 8px">
      <p class="y2-text">${line('M5 12.5L9.5 17 19 7.5')}</p>
      <p class="y2-text" data-y2-tone="muted">${line('M5 12.5L9.5 17 19 7.5')}</p>
      <p class="y2-text">${github}</p>
      <p class="y2-text">${google}</p>
    </div>`,
  play: async ({ canvasElement }) => {
    const svgs = Array.from(canvasElement.querySelectorAll('.y2-icon')) as HTMLElement[]
    const wrappers = svgs.map(svg => svg.parentElement as HTMLElement)
    for (let i = 0; i < svgs.length; i += 1) {
      await expect(getComputedStyle(svgs[i]).color).toBe(getComputedStyle(wrappers[i]).color)
    }
    for (let i = 0; i < 2; i += 1) {
      await expect(getComputedStyle(svgs[i]).stroke).toBe(getComputedStyle(svgs[i]).color)
      await expect(getComputedStyle(svgs[i]).fill).toBe('none')
    }
    for (let i = 2; i < svgs.length; i += 1) {
      await expect(getComputedStyle(svgs[i]).fill).toBe(getComputedStyle(svgs[i]).color)
    }
    const first = svgs[0]
    await inEachTheme(first.parentElement!, async (copy, theme) => {
      const svg = copy.querySelector('.y2-icon') as HTMLElement
      await expect(getComputedStyle(svg).color, theme).toBe(getComputedStyle(copy).color)
    })
  },
}

export const InButton: Story = {
  render: () => `
    <div style="display: flex; gap: 8px; align-items: center">
      <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="icon" aria-label="Close">${line('M6 6L18 18M18 6L6 18')}</button>
      <button type="button" class="y2-button" data-y2-variant="primary">
        ${line('M12 15.5V5M8 8.5L12 4.5 16 8.5M4.5 16V18.5A1.5 1.5 0 0 0 6 20H18A1.5 1.5 0 0 0 19.5 18.5V16')}
        Upload
      </button>
    </div>`,
  play: async ({ canvas }) => {
    const button = canvas.getByRole('button', { name: 'Close' })
    await expect(button).not.toBeNull()
    const svg = button.querySelector('.y2-icon') as HTMLElement
    await expect(svg).toHaveAttribute('aria-hidden', 'true')
    await expect(canvas.queryByRole('img')).toBeNull()
    await expect(getComputedStyle(svg).width).toBe('16px')
  },
}

export const InInputGroup: Story = {
  render: () => `
    <div class="y2-input-group" style="width: 280px">
      <span class="y2-input-group-icon" aria-hidden="true">${line('M16.8 10.6A6.3 6.3 0 1 1 4.2 10.6A6.3 6.3 0 1 1 16.8 10.6M15.4 15.4L20 20')}</span>
      <input class="y2-input" aria-label="Search location" placeholder="Search...">
    </div>`,
  play: async ({ canvas }) => {
    const input = canvas.getByLabelText('Search location')
    await expect(input).not.toBeNull()
    const group = input.closest('.y2-input-group') as HTMLElement
    const wrapper = group.querySelector('.y2-input-group-icon') as HTMLElement
    const svg = wrapper.querySelector('.y2-icon') as HTMLElement
    await expect(wrapper).toHaveAttribute('aria-hidden', 'true')
    await expect(getComputedStyle(svg).color).toBe(getComputedStyle(wrapper).color)
  },
}

export const InToolbar: Story = {
  render: () => `
    <div role="toolbar" class="y2-chrome y2-toolbar" aria-label="Formatting" aria-orientation="horizontal">
      <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="icon" aria-label="Bold">${line('M7.5 5H13A3.5 3.5 0 0 1 13 12H7.5ZM7.5 12H14A3.5 3.5 0 0 1 14 19H7.5Z')}</button>
      <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="icon" aria-label="Italic">${line('M10 5H16M8 19H14M14.5 5L9.5 19')}</button>
      <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="icon" aria-label="Quote">${line('M5 11A4 4 0 0 1 9 7H10.5V11.5A4.5 4.5 0 0 0 6 16M13.5 11A4 4 0 0 1 17.5 7H19V11.5A4.5 4.5 0 0 0 14.5 16')}</button>
    </div>`,
  play: async ({ canvas }) => {
    for (const name of ['Bold', 'Italic', 'Quote']) {
      const button = canvas.getByRole('button', { name })
      const svg = button.querySelector('.y2-icon') as HTMLElement
      await expect(svg).toHaveAttribute('aria-hidden', 'true')
    }
  },
}

export const StandaloneNamed: Story = {
  render: () => `
    <div style="display: flex; gap: 16px; align-items: center">
      <svg class="y2-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" role="img" aria-labelledby="calendar-title">
        <title id="calendar-title">Calendar</title>
        <path d="M6.5 6.5H17.5A1.5 1.5 0 0 1 19 8V17.5A1.5 1.5 0 0 1 17.5 19H6.5A1.5 1.5 0 0 1 5 17.5V8A1.5 1.5 0 0 1 6.5 6.5ZM5 10.5H19M8.5 4.5V6.5M15.5 4.5V6.5M8.5 14H10M14 14H15.5"></path>
      </svg>
      <svg class="y2-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Search">
        <path d="M16.8 10.6A6.3 6.3 0 1 1 4.2 10.6A6.3 6.3 0 1 1 16.8 10.6M15.4 15.4L20 20"></path>
      </svg>
    </div>`,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('img', { name: 'Calendar' })).not.toBeNull()
    await expect(canvas.getByRole('img', { name: 'Search' })).not.toBeNull()
  },
}
