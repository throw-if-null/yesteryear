import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, userEvent } from 'storybook/test'

const meta = {
  title: 'Components/Textarea',
} satisfies Meta

export default meta
type Story = StoryObj

export const WithLabel: Story = {
  render: () => `
    <div style="display: grid; gap: 8px; width: 320px">
      <label class="y2-label" for="notes">Notes</label>
      <textarea class="y2-textarea" id="notes" placeholder="First impressions, questions..."></textarea>
    </div>`,
  play: async ({ canvas, step }) => {
    const textarea = canvas.getByLabelText('Notes')

    await step('textarea-labelled: the label names it, and it holds the text as the user types', async () => {
      await userEvent.type(textarea, 'Item name by the lake')
      await expect(textarea).toHaveValue('Item name by the lake')
    })

    await step('textarea-labelled: it resizes vertically only', async () => {
      await expect(getComputedStyle(textarea).resize).toBe('vertical')
    })

    // field-sizing: content is progressive enhancement (D-02). Chromium supports it, so the play
    // function can only assert the fallback that keeps the textarea tall where it is unsupported:
    // the fixed min-height.
    await step('textarea-labelled: it keeps its minimum height without field-sizing support', async () => {
      await expect(getComputedStyle(textarea).minHeight).toBe('64px')
    })
  },
}
