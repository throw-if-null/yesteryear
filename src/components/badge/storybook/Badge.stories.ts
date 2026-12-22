import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect } from 'storybook/test'
import { retroPalettes } from '../../../index.js'

// The theme attributes of the default theme and of the ten retro combinations.
const themes = [
  { theme: 'default' },
  ...retroPalettes.flatMap(palette => ['light', 'dark'].map(mode => ({ theme: 'retro', palette, mode }))),
]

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
// one theme, two tokens can have the same value, such as --y2-color-text and
// --y2-color-accent-text in retro light. A new copy has no transition running.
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

const meta = {
  title: 'Components/Badge',
} satisfies Meta

export default meta
type Story = StoryObj

export const Neutral: Story = {
  render: () => '<span class="y2-badge">3</span>',
}

export const Accent: Story = {
  render: () => '<span class="y2-badge" data-y2-variant="accent">New</span>',
}

export const Variants: Story = {
  render: () => `
    <div style="display: flex; gap: 8px">
      <span class="y2-badge">Status</span>
      <span class="y2-badge" data-y2-variant="accent">New</span>
    </div>`,
  play: async ({ canvas, step }) => {
    const neutral = canvas.getByText('Status')
    const accent = canvas.getByText('New')
    await step('badge-variants: each renders in every theme with no role added', async () => {
      await expect(neutral).not.toHaveAttribute('role')
      await expect(accent).not.toHaveAttribute('role')
      await inEachTheme(neutral, async (copy, theme) => {
        const look = getComputedStyle(copy)
        await expect(look.backgroundColor, theme).toBe(resolve(copy, 'background-color', 'var(--y2-color-surface-raised)'))
        await expect(look.color, theme).toBe(resolve(copy, 'color', 'var(--y2-color-text)'))
      })
      await inEachTheme(accent, async (copy, theme) => {
        const look = getComputedStyle(copy)
        await expect(look.backgroundColor, theme).toBe(resolve(copy, 'background-color', 'var(--y2-color-accent)'))
        await expect(look.color, theme).toBe(resolve(copy, 'color', 'var(--y2-color-accent-text)'))
      })
    })
  },
}
