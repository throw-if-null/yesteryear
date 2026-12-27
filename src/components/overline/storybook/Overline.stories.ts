import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect } from 'storybook/test'

const meta = {
  title: 'Components/Overline',
} satisfies Meta

export default meta
type Story = StoryObj

export const AboveAValue: Story = {
  render: () => `
    <div style="display: grid; gap: 4px">
      <p class="y2-overline">Price</p>
      <p class="y2-text">2 500 000 kr</p>
    </div>`,
}

export const AsSectionHeading: Story = {
  render: () => `
    <section aria-labelledby="display-heading">
      <h3 class="y2-overline" id="display-heading">Display</h3>
      <p class="y2-text">The visual properties of the item: density, contrast and rhythm.</p>
    </section>`,
  play: async ({ canvas, step }) => {
    await step('overline-heading: the h3 is a level-3 heading, uppercase, and names its section', async () => {
      const heading = canvas.getByRole('heading', { level: 3, name: 'Display' })
      await expect(getComputedStyle(heading).textTransform).toBe('uppercase')
      await expect(canvas.getByRole('region', { name: 'Display' })).toBeTruthy()
    })
  },
}
