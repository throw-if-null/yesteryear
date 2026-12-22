import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect } from 'storybook/test'

const meta = {
  title: 'Components/Text',
} satisfies Meta

export default meta
type Story = StoryObj

export const Sizes: Story = {
  render: () => `
    <div style="display: grid; gap: 8px">
      <p class="y2-text" data-y2-size="md">Medium body text</p>
      <p class="y2-text">Small body text</p>
      <p class="y2-text" data-y2-size="xs">Extra small text</p>
      <p class="y2-text" data-y2-tone="muted">Muted text for hints and empty states</p>
      <span class="y2-text" data-y2-size="xs" data-y2-tone="muted">Muted caption as a span</span>
    </div>`,
  play: async ({ canvas, step }) => {
    await step('text-element-and-margin: the muted xs span is a SPAN with zero top margin', async () => {
      const span = canvas.getByText('Muted caption as a span')
      await expect(span.tagName).toBe('SPAN')
      await expect(getComputedStyle(span).marginTop).toBe('0px')
    })
  },
}
