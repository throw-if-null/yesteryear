import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, userEvent } from 'storybook/test'

const meta = {
  title: 'Components/Input',
} satisfies Meta

export default meta
type Story = StoryObj

export const WithLabel: Story = {
  render: () => `
    <div style="display: grid; gap: 8px; width: 280px">
      <label class="y2-label" for="name">Name</label>
      <input class="y2-input" id="name" placeholder="id_name">
    </div>`,
  play: async ({ canvas }) => {
    const input = canvas.getByLabelText('Name')
    await userEvent.type(input, 'Item name')
    await expect(input).toHaveValue('Item name')
  },
}

export const Disabled: Story = {
  render: () => '<input class="y2-input" aria-label="Name" disabled value="Item name" style="width: 280px">',
  play: async ({ canvas }) => {
    const input = canvas.getByLabelText('Name')
    await expect(input).toBeDisabled()
    await expect(getComputedStyle(input).opacity).toBe('0.5')
    await expect(getComputedStyle(input).cursor).toBe('not-allowed')
    input.focus()
    await expect(input).not.toHaveFocus()
    await userEvent.tab()
    await expect(input).not.toHaveFocus()
  },
}

const searchGlyph = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2">
  <circle cx="7" cy="7" r="4.5"></circle>
  <path d="M10.5 10.5L14 14"></path>
</svg>`

export const SearchWithIcon: Story = {
  render: () => `
    <div class="y2-input-group" style="width: 280px">
      <span class="y2-input-group-icon" aria-hidden="true">${searchGlyph}</span>
      <input class="y2-input" aria-label="Search location" placeholder="Search...">
    </div>`,
  play: async ({ canvas, step }) => {
    const input = canvas.getByRole('textbox', { name: 'Search location' })
    const group = input.closest('.y2-input-group')!

    await step('group-icon-hidden: the icon is decorative and absent from the accessibility tree', async () => {
      const icon = group.querySelector('.y2-input-group-icon')!
      await expect(group.querySelector('svg')).not.toBeNull()
      await expect(icon).toHaveAttribute('aria-hidden', 'true')
      await expect(canvas.queryByRole('img')).toBeNull()
    })

    await step('group-icon-hidden: the group shows the focus ring while the input has focus', async () => {
      await expect(getComputedStyle(group).outlineStyle).toBe('none')
      input.focus()
      await expect(input).toHaveFocus()
      await expect(getComputedStyle(group).outlineStyle).toBe('solid')
      await expect(getComputedStyle(group).outlineWidth).toBe('2px')
      await userEvent.type(input, 'Item name')
      await expect(input).toHaveValue('Item name')
    })
  },
}
