import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, userEvent } from 'storybook/test'

// Mirrors the helper in FormField.stories.ts (a local copy: never import sibling
// family TS — agent-guidelines §7). Resolves a CSS value that is authored as a
// var() (or another token reference) to its computed value, for comparison.
function resolve(element: HTMLElement, property: string, value: string): string {
  const probe = document.createElement('span')
  probe.style.setProperty(property, value)
  element.after(probe)
  const resolved = getComputedStyle(probe).getPropertyValue(property)
  probe.remove()
  return resolved
}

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

export const DateOnly: Story = {
  render: () => `
    <div style="display: grid; gap: 8px; width: 280px">
      <label class="y2-label" for="publish-date">Publish date</label>
      <input class="y2-input" id="publish-date" name="publishDate" type="date">
    </div>`,
  play: async ({ canvas, step }) => {
    const input = canvas.getByLabelText('Publish date') as HTMLInputElement

    await step('date-value-typed: the input is keyboard-focusable and reports an entered date as ISO', async () => {
      input.focus()
      await expect(input).toHaveFocus()
      input.value = '2026-12-30'
      await expect(input.value).toBe('2026-12-30')
      // valueAsDate is a native property of date inputs only: a plain text input
      // returns null, so this is the killable difference the type-drop mutation
      // exercises. Synthesized keystrokes do not commit to Chromium date-input
      // segments in this harness, so focusability plus the native value contract
      // is the asserted keyboard-accessible behavior.
      await expect(input.valueAsDate).not.toBeNull()
    })

    // The indicator's cursor is set in input.css but is not assertable via
    // getComputedStyle on the pseudo-element in this harness (engine pseudo-element),
    // so it is shipped as a style and checked by hand in Storybook rather than
    // gated by a mutation. See agent-guidelines §3.
  },
}

export const DateDisabled: Story = {
  render: () => '<input class="y2-input" type="date" value="2026-12-30" aria-label="Publish date" disabled style="width: 280px">',
  play: async ({ canvas, step }) => {
    const input = canvas.getByLabelText('Publish date') as HTMLInputElement

    await step('date-disabled-match: a disabled date input matches the disabled text input', async () => {
      await expect(input).toBeDisabled()
      await expect(getComputedStyle(input).opacity).toBe('0.5')
      await expect(getComputedStyle(input).cursor).toBe('not-allowed')
      input.focus()
      await expect(input).not.toHaveFocus()
      await userEvent.tab()
      await expect(input).not.toHaveFocus()
    })
  },
}

export const DateInvalid: Story = {
  render: () => `
    <div class="y2-field" style="width: 280px">
      <label class="y2-label" for="publish-date">Publish date</label>
      <p class="y2-field-hint" id="publish-date-hint">Schedule when the post goes live.</p>
      <input class="y2-input" id="publish-date" type="date" name="publishDate"
             aria-describedby="publish-date-hint publish-date-error" aria-invalid="true" required>
      <p class="y2-field-error" id="publish-date-error">Choose a date.</p>
    </div>`,
  play: async ({ canvasElement, step }) => {
    const field = canvasElement.querySelector('.y2-field') as HTMLElement
    const input = field.querySelector('.y2-input') as HTMLElement

    await step('date-invalid-accent: an invalid date field takes the same danger border as a text input', async () => {
      const s = getComputedStyle(input)
      await expect(s.borderColor).toBe(resolve(input, 'border-color', 'var(--y2-color-danger)'))
    })
  },
}
