import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, fn, userEvent } from 'storybook/test'

const closeGlyph = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
  <path d="M4 4l8 8M12 4l-8 8"></path>
</svg>`

const meta = {
  title: 'Components/Button',
} satisfies Meta

export default meta
type Story = StoryObj

export const Secondary: Story = {
  render: () => '<button type="button" class="y2-button">Enter</button>',
  play: async ({ canvas }) => {
    const button = canvas.getByRole('button', { name: 'Enter' })
    const onClick = fn()
    button.addEventListener('click', onClick)
    await userEvent.click(button)
    await expect(onClick).toHaveBeenCalledOnce()
  },
}

export const Primary: Story = {
  render: () => '<button type="button" class="y2-button" data-y2-variant="primary">Enter</button>',
}

export const Ghost: Story = {
  render: () => '<button type="button" class="y2-button" data-y2-variant="ghost">Enter</button>',
}

export const Danger: Story = {
  render: () => '<button type="button" class="y2-button" data-y2-variant="danger">Delete</button>',
}

export const Small: Story = {
  render: () => '<button type="button" class="y2-button" data-y2-size="sm">Enter</button>',
}

export const IconOnly: Story = {
  render: () => `<button type="button" class="y2-button" data-y2-size="icon" aria-label="Close">${closeGlyph}</button>`,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button')).toHaveAccessibleName('Close')
  },
}

export const Disabled: Story = {
  render: () => '<button type="button" class="y2-button" disabled>Enter</button>',
  play: async ({ canvas }) => {
    const button = canvas.getByRole('button', { name: 'Enter' })
    const onClick = fn()
    button.addEventListener('click', onClick)
    await userEvent.click(button, { pointerEventsCheck: 0 })
    await expect(onClick).not.toHaveBeenCalled()
    await expect(getComputedStyle(button).opacity).toBe('0.5')
    await expect(getComputedStyle(button).cursor).toBe('not-allowed')
  },
}

// A button without data-y2-variant and data-y2-size beside one with the default values written out.
export const Defaults: Story = {
  render: () => `
    <div style="display: flex; gap: 8px">
      <button type="button" class="y2-button">Enter</button>
      <button type="button" class="y2-button" data-y2-variant="secondary" data-y2-size="md">Enter</button>
    </div>`,
  play: async ({ canvas }) => {
    // The properties that define the default variant, not every enumerable one: a font or an
    // engine-specific property would make the comparison brittle without saying anything about
    // the defaults.
    const defined = [
      'height', 'padding-top', 'padding-left', 'background-color', 'color',
      'border-top-width', 'border-top-style', 'border-radius', 'box-shadow',
      'font-family', 'font-size', 'font-weight', 'cursor',
    ]
    const [bare, explicit] = canvas.getAllByRole('button', { name: 'Enter' }).map(button => getComputedStyle(button))
    const differences = defined.filter(property => bare.getPropertyValue(property) !== explicit.getPropertyValue(property))
    await expect(differences).toEqual([])
  },
}

export const IconOnlySmall: Story = {
  render: () => `<button type="button" class="y2-button" data-y2-size="icon-sm" aria-label="Close">${closeGlyph}</button>`,
}

export const Link: Story = {
  render: () => '<a class="y2-button" href="#map">Open map</a>',
  play: async ({ canvas }) => {
    const link = canvas.getByRole('link', { name: 'Open map' })
    await expect(getComputedStyle(link).textDecorationLine).toBe('none')
  },
}

// roach's file picker: a label styled as a button around a file input, which is visually hidden and
// takes the focus. A test cannot see the browser's file chooser, so the play functions count the
// click events that reach the input: in a browser, the default action of that click opens it.
export const LabelAsButton: Story = {
  render: () => `
    <label class="y2-button">
      Import
      <input type="file">
    </label>`,
  play: async ({ canvas, step }) => {
    const label = canvas.getByText('Import')
    const input = canvas.getByLabelText('Import')
    const activations = fn()
    input.addEventListener('click', activations)

    await step('label-as-button-keyboard: Tab reaches it, Enter and Space activate it', async () => {
      await expect(getComputedStyle(label).outlineStyle).toBe('none')
      await userEvent.tab()
      await expect(input).toHaveFocus()
      await expect(getComputedStyle(label).outlineStyle).toBe('solid')
      await userEvent.keyboard('{Enter}')
      await expect(activations).toHaveBeenCalledTimes(1)
      await userEvent.keyboard(' ')
      await expect(activations).toHaveBeenCalledTimes(2)
      await userEvent.tab()
      await expect(input).not.toHaveFocus()
      await expect(getComputedStyle(label).outlineStyle).toBe('none')
    })

    await step('label-as-button: a click on the label activates the file input', async () => {
      activations.mockClear()
      await userEvent.click(label)
      await expect(activations).toHaveBeenCalledOnce()
    })
  },
}

export const LabelAsButtonDisabled: Story = {
  render: () => `
    <label class="y2-button" aria-disabled="true">
      Import
      <input type="file" disabled>
    </label>
    <button type="button" class="y2-button">After</button>`,
  play: async ({ canvas, step }) => {
    const label = canvas.getByText('Import')
    const input = canvas.getByLabelText('Import')
    const activations = fn()
    input.addEventListener('click', activations)

    await step('label-as-button: it renders disabled, and a click opens nothing', async () => {
      await expect(getComputedStyle(label).opacity).toBe('0.5')
      await expect(getComputedStyle(label).cursor).toBe('not-allowed')
      await userEvent.click(label)
      await expect(activations).not.toHaveBeenCalled()
    })

    await step('label-as-button-keyboard: Tab starts before it and lands on the next control', async () => {
      // The starting focus, then the exact destination: the disabled input was skipped, not
      // merely "something else" focused.
      await expect(document.body).toHaveFocus()
      await userEvent.tab()
      await expect(canvas.getByRole('button', { name: 'After' })).toHaveFocus()
      await expect(input).not.toHaveFocus()
    })
  },
}
