import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect } from 'storybook/test'

// The computed value of `property` for `value`, such as a token, in the theme of `element`.
function resolve(element: HTMLElement, property: string, value: string): string {
  const probe = document.createElement('span')
  probe.style.setProperty(property, value)
  element.after(probe)
  const resolved = getComputedStyle(probe).getPropertyValue(property)
  probe.remove()
  return resolved
}

const meta = {
  title: 'Components/Separator',
} satisfies Meta

export default meta
type Story = StoryObj

export const Horizontal: Story = {
  render: () => `
    <div style="width: 240px">
      <p>Status</p>
      <hr class="y2-separator">
      <p>Notes</p>
    </div>`,
  play: async ({ canvas, step }) => {
    // getByRole proves the <hr> has the separator role in the accessibility tree.
    const separator = canvas.getByRole('separator')
    await step('separator-horizontal: a 1px divider-colored line with no default <hr> margin', async () => {
      const look = getComputedStyle(separator)
      await expect(look.marginTop).toBe('0px')
      await expect(look.marginBottom).toBe('0px')
      await expect(look.height).toBe('1px')
      await expect(look.borderTopWidth).toBe('0px')
      await expect(look.backgroundColor).toBe(resolve(separator, 'background-color', 'var(--y2-color-divider)'))
    })
  },
}

export const Vertical: Story = {
  render: () => `
    <div style="display: flex; gap: 12px; height: 24px">
      <span>Areas</span>
      <hr class="y2-separator" aria-orientation="vertical">
      <span>Items</span>
    </div>`,
  play: async ({ canvas, step }) => {
    // getByRole proves the <hr> has the separator role in the accessibility tree; the exposed
    // orientation is the one aria-orientation states.
    const separator = canvas.getByRole('separator')
    await step('separator-vertical: vertical orientation in the accessibility tree, 1px wide', async () => {
      await expect(separator).toHaveAttribute('aria-orientation', 'vertical')
      const look = getComputedStyle(separator)
      await expect(look.width).toBe('1px')
      await expect(look.borderLeftWidth).toBe('0px')
      await expect(look.backgroundColor).toBe(resolve(separator, 'background-color', 'var(--y2-color-divider)'))
    })
  },
}
