import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect } from 'storybook/test'
import { retroPalettes } from '../../../index.js'

// The attributes of the three retro palettes.
const themes = retroPalettes.map(palette => ({ theme: 'retro', palette }))

// The computed value of `property` for `value`, such as a token, in the theme of `element`.
function resolve(element: HTMLElement, property: string, value: string): string {
  const probe = document.createElement('span')
  probe.style.setProperty(property, value)
  element.after(probe)
  const resolved = getComputedStyle(probe).getPropertyValue(property)
  probe.remove()
  return resolved
}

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

// Inline SVG data URI for an avatar image (no network). An SVG image is a document of its own and
// reads no font of the page: without the heading family and weight on its text, the initials render
// in the browser's default serif, not as the fallback stories render them.
const imageSrc = "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2264%22%20height%3D%2264%22%3E%3Crect%20width%3D%2264%22%20height%3D%2264%22%20fill%3D%22%23e63980%22%2F%3E%3Ctext%20x%3D%2232%22%20y%3D%2242%22%20font-size%3D%2228%22%20text-anchor%3D%22middle%22%20fill%3D%22%23fff%22%20font-family%3D%22Space%20Mono%2C%20monospace%22%20font-weight%3D%22bold%22%3EZA%3C%2Ftext%3E%3C%2Fsvg%3E"

const meta = {
  title: 'Components/Avatar',
} satisfies Meta

export default meta
type Story = StoryObj

export const Image: Story = {
  render: () => `
    <span class="y2-avatar" data-y2-size="md">
      <img class="y2-avatar-image" src="${imageSrc}" alt="Zorica Alisic">
    </span>`,
  play: async ({ canvasElement }) => {
    const avatar = canvasElement.querySelector('.y2-avatar') as HTMLElement
    const img = avatar.querySelector('.y2-avatar-image') as HTMLElement
    await expect(getComputedStyle(img).objectFit).toBe('cover')
    await expect(getComputedStyle(img).width).toBe('32px')
    await expect(getComputedStyle(img).height).toBe('32px')
    await expect(getComputedStyle(avatar).overflow).toBe('hidden')
    await expect(getComputedStyle(avatar).borderTopWidth).toBe('2px')
    await expect(getComputedStyle(avatar).borderTopLeftRadius).toBe('4px')
  },
}

export const ImageDecorative: Story = {
  render: () => `
    <p class="y2-text" style="display: inline-flex; align-items: center; gap: 8px">
      <span class="y2-avatar" data-y2-size="sm">
        <img class="y2-avatar-image" src="${imageSrc}" alt="">
      </span>
      <span>Zorica Alisic, Designer</span>
    </p>`,
  play: async ({ canvasElement }) => {
    const img = canvasElement.querySelector('.y2-avatar-image') as HTMLImageElement
    await expect(img.alt).toBe('')
    const avatar = canvasElement.querySelector('.y2-avatar') as HTMLElement
    await expect(getComputedStyle(avatar).verticalAlign).toBe('middle')
  },
}

export const Initials: Story = {
  render: () => `
    <p class="y2-text" style="display: inline-flex; align-items: center; gap: 8px">
      <span class="y2-avatar" data-y2-size="md">
        <span class="y2-avatar-fallback" aria-hidden="true">ZA</span>
      </span>
      <span>Zorica Alisic</span>
    </p>`,
  play: async ({ canvasElement }) => {
    const fb = canvasElement.querySelector('.y2-avatar-fallback') as HTMLElement
    await expect(fb).toHaveAttribute('aria-hidden', 'true')
    const fbStyle = getComputedStyle(fb)
    await expect(fbStyle.fontWeight).toBe('700')
  },
}

export const InitialsOnly: Story = {
  render: () => `
    <span class="y2-avatar" data-y2-size="md" role="img" aria-label="Zorica Alisic">
      <span class="y2-avatar-fallback">ZA</span>
    </span>`,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('img', { name: 'Zorica Alisic' })).not.toBeNull()
  },
}

export const Sizes: Story = {
  render: () => `
    <div style="display: flex; gap: 16px; align-items: center">
      <span class="y2-avatar" data-y2-size="sm"><span class="y2-avatar-fallback" aria-hidden="true">ZA</span></span>
      <span class="y2-avatar" data-y2-size="md"><span class="y2-avatar-fallback" aria-hidden="true">ZA</span></span>
      <span class="y2-avatar" data-y2-size="lg"><span class="y2-avatar-fallback" aria-hidden="true">ZA</span></span>
    </div>`,
  play: async ({ canvasElement }) => {
    const avatars = Array.from(canvasElement.querySelectorAll('.y2-avatar')) as HTMLElement[]
    const sizes = ['24px', '32px', '48px']
    const fonts = ['12px', '14px', '16px']
    for (let i = 0; i < avatars.length; i++) {
      const style = getComputedStyle(avatars[i])
      await expect(style.width, `size ${i}`).toBe(sizes[i])
      await expect(style.height, `size ${i}`).toBe(sizes[i])
      const fb = avatars[i].querySelector('.y2-avatar-fallback') as HTMLElement
      await expect(getComputedStyle(fb).fontSize, `font ${i}`).toBe(fonts[i])
      await expect(getComputedStyle(fb).fontWeight, `weight ${i}`).toBe('700')
    }
  },
}

export const LongInitials: Story = {
  render: () => `
    <div style="width: 320px">
      <span class="y2-avatar" data-y2-size="md">
        <span class="y2-avatar-fallback" aria-hidden="true">ZAZA</span>
      </span>
    </div>`,
  play: async ({ canvasElement }) => {
    const avatar = canvasElement.querySelector('.y2-avatar') as HTMLElement
    await expect(getComputedStyle(avatar).overflow).toBe('hidden')
    const container = canvasElement.firstElementChild as HTMLElement
    await expect(container.scrollWidth).toBeLessThanOrEqual(container.clientWidth)
  },
}

export const Byline: Story = {
  render: () => `
    <div style="width: 320px">
      <span class="y2-avatar" data-y2-size="md">
        <span class="y2-avatar-fallback" aria-hidden="true">ZA</span>
      </span>
      <span style="font-weight: 700">Zorica Alisic</span>
      <span class="y2-text" data-y2-tone="muted" data-y2-size="sm">Designer</span>
    </div>`,
  play: async ({ canvasElement }) => {
    const avatar = canvasElement.querySelector('.y2-avatar') as HTMLElement
    await expect(getComputedStyle(avatar).display).toBe('inline-flex')
    await expect(getComputedStyle(avatar).verticalAlign).toBe('middle')
  },
}

export const EachPalette: Story = {
  render: () => `
    <span class="y2-avatar" data-y2-size="md">
      <span class="y2-avatar-fallback" aria-hidden="true">ZA</span>
    </span>`,
  play: async ({ canvasElement }) => {
    const avatar = canvasElement.querySelector('.y2-avatar') as HTMLElement
    await inEachTheme(avatar, async (copy, theme) => {
      const fb = copy.querySelector('.y2-avatar-fallback') as HTMLElement
      const look = getComputedStyle(fb)
      await expect(look.backgroundColor, theme).toBe(resolve(fb, 'background-color', 'var(--y2-color-accent)'))
      await expect(look.color, theme).toBe(resolve(fb, 'color', 'var(--y2-color-accent-text)'))
    })
  },
}