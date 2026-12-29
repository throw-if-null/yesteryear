import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, userEvent, waitFor } from 'storybook/test'
import { createCombobox } from '../../../index.js'

const owned = new WeakMap<Element, { destroy(): void }[]>()
function own<T extends { destroy(): void }>(mount: Element, handle: T): T {
  owned.set(mount, [...(owned.get(mount) ?? []), handle])
  return handle
}
function destroyOwned(mount: Element): void {
  for (const handle of owned.get(mount) ?? []) handle.destroy()
  owned.delete(mount)
}

const option = (value: string, text: string, selected = false, disabled = false) =>
  `<div class="y2-combobox-option" role="option" aria-selected="${selected}" data-y2-value="${value}"${disabled ? ' aria-disabled="true"' : ''} id="opt-${value}">${text}</div>`

const markup = (selected?: string) => `
  <div class="y2-combobox" style="width: 16rem;">
    <label class="y2-label" for="cb-input">Country</label>
    <div class="y2-combobox-control">
      <input type="text" class="y2-input y2-combobox-input" id="cb-input" role="combobox" aria-expanded="false" aria-controls="cb-list" aria-autocomplete="list" />
    </div>
    <div popover class="y2-chrome y2-combobox-popup" id="cb-popup">
      <div class="y2-combobox-list" role="listbox" id="cb-list" aria-label="Country">
        ${option('SE', 'Sweden', selected === 'SE')}
        ${option('GB', 'United Kingdom', selected === 'GB')}
        ${option('FI', 'Finland', selected === 'FI', true)}
        <div class="y2-combobox-empty" role="status">No results</div>
      </div>
    </div>
  </div>`

function render(mount: Element): HTMLElement {
  const root = document.createElement('div')
  root.innerHTML = markup()
  const input = root.querySelector<HTMLInputElement>('#cb-input')!
  // wire popovertarget
  input.setAttribute('popovertarget', 'cb-popup')
  own(mount, createCombobox(input))
  return root
}

const meta = {
  title: 'Components/Combobox',
  render: (args, { canvasElement }) => {
    const el = render(canvasElement)
    canvasElement.appendChild(el)
    return canvasElement
  },
  parameters: { layout: 'centered' },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Filtering: Story = {
  play: async ({ canvasElement }) => {
    const input = canvasElement.querySelector<HTMLInputElement>('#cb-input')!
    await userEvent.type(input, 'sw')
    await waitFor(() => expect(canvasElement.querySelector('#opt-GB')?.hasAttribute('hidden')).toBe(true))
    await waitFor(() => expect(canvasElement.querySelector('#opt-SE')?.hasAttribute('hidden')).toBe(false))
    destroyOwned(canvasElement)
  },
}

export const KeyboardNavigation: Story = {
  play: async ({ canvasElement }) => {
    const input = canvasElement.querySelector<HTMLInputElement>('#cb-input')!
    input.focus()
    await userEvent.keyboard('{ArrowDown}')
    await waitFor(() => expect(input.getAttribute('aria-activedescendant')).toBe('opt-SE'))
    await userEvent.keyboard('{ArrowDown}')
    await waitFor(() => expect(input.getAttribute('aria-activedescendant')).toBe('opt-GB'))
    destroyOwned(canvasElement)
  },
}

export const Selection: Story = {
  play: async ({ canvasElement }) => {
    const input = canvasElement.querySelector<HTMLInputElement>('#cb-input')!
    input.focus()
    await userEvent.keyboard('{ArrowDown}{Enter}')
    await waitFor(() => expect(input.value).toBe('Sweden'))
    destroyOwned(canvasElement)
  },
}

export const ClearRevert: Story = {
  play: async ({ canvasElement }) => {
    const input = canvasElement.querySelector<HTMLInputElement>('#cb-input')!
    input.focus()
    await userEvent.keyboard('{ArrowDown}{Enter}')
    input.focus()
    await userEvent.type(input, 'x')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(input.value).toBe('Sweden'))
    destroyOwned(canvasElement)
  },
}

export const DisabledOption: Story = {
  play: async ({ canvasElement }) => {
    const input = canvasElement.querySelector<HTMLInputElement>('#cb-input')!
    input.focus()
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{Enter}')
    // Finland disabled: value unchanged
    await waitFor(() => expect(input.value).not.toBe('Finland'))
    destroyOwned(canvasElement)
  },
}

export const NoResults: Story = {
  play: async ({ canvasElement }) => {
    const input = canvasElement.querySelector<HTMLInputElement>('#cb-input')!
    await userEvent.type(input, 'zzz')
    await waitFor(() => expect(canvasElement.querySelector('.y2-combobox-empty')?.hasAttribute('hidden')).toBe(false))
    destroyOwned(canvasElement)
  },
}

export const LoadingState: Story = {
  render: (_args, { canvasElement }) => {
    const el = render(canvasElement)
    const container = el.querySelector('.y2-combobox') as HTMLElement
    container.setAttribute('data-loading', 'true')
    canvasElement.appendChild(el)
    return canvasElement
  },
  play: async ({ canvasElement }) => {
    destroyOwned(canvasElement)
  },
}

export const FormValidation: Story = {
  render: (args, { canvasElement }) => {
    const form = document.createElement('form')
    const el = render(canvasElement)
    form.appendChild(el)
    canvasElement.appendChild(form)
    return canvasElement
  },
  play: async ({ canvasElement }) => {
    destroyOwned(canvasElement)
  },
}

export const NoJsMarkup: Story = {
  render: (_args, { canvasElement }) => {
    const root = document.createElement('div')
    root.innerHTML = `<div class="y2-combobox"><label class="y2-label" for="x">C</label><input class="y2-input y2-combobox-input" id="x" /><select class="y2-select"><option>Sweden</option></select></div>`
    canvasElement.appendChild(root)
    return canvasElement
  },
  play: async () => {},
}