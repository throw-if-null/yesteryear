import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, userEvent } from 'storybook/test'

const meta = {
  title: 'Components/Label',
} satisfies Meta

export default meta
type Story = StoryObj

export const ForInput: Story = {
  render: () => `
    <div style="display: grid; gap: 8px; width: 240px">
      <label class="y2-label" for="price">Price</label>
      <input class="y2-input" id="price" type="number">
    </div>`,
  play: async ({ canvas }) => {
    // A <label for> names its control and forwards a click to it.
    const label = canvas.getByText('Price')
    const input = canvas.getByRole('spinbutton', { name: 'Price' })
    await userEvent.click(label)
    await expect(input).toHaveFocus()
  },
}
