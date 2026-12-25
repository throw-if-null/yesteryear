import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, userEvent } from 'storybook/test'
import { createPasswordInput } from '../../../index.js'

const owned = new WeakMap<Element, { destroy(): void }[]>()
function own<T extends { destroy(): void }>(mount: Element, handle: T): T {
  owned.set(mount, [...(owned.get(mount) ?? []), handle])
  return handle
}
function destroyOwned(mount: Element): void {
  for (const handle of owned.get(mount) ?? []) handle.destroy()
  owned.delete(mount)
}
function enhance(mount: Element, root: HTMLElement): ReturnType<typeof createPasswordInput> {
  return own(mount, createPasswordInput(root))
}

const eye = `<svg class="y2-icon" data-y2-icon="show" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3.5 12C3.5 12 7 6.5 12 6.5C17 6.5 20.5 12 20.5 12C20.5 12 17 17.5 12 17.5C7 17.5 3.5 12 3.5 12ZM14.5 12A2.5 2.5 0 1 1 9.5 12A2.5 2.5 0 1 1 14.5 12"></path></svg>`
const eyeOff = `<svg class="y2-icon" data-y2-icon="hide" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 4L20 20M9.3 5.6C10.1 5.5 11 5.5 12 5.5C17 5.5 20.5 12 20.5 12C20.5 12 19 14.4 16.6 16.2M7.2 7.3C4.9 9 3.5 12 3.5 12C3.5 12 7 18.5 12 18.5C13.9 18.5 15.6 17.7 17 16.6M10.2 10.2A2.5 2.5 0 0 0 13.8 13.8"></path></svg>`

function field(extraInput = '', pressed = 'false') {
  const inputType = pressed === 'true' ? 'text' : 'password'
  const lbl = pressed === 'true' ? 'Hide password' : 'Show password'
  return `<div class="y2-input-group y2-password-input">
  <input type="${inputType}" class="y2-input" id="password" value="secret" aria-label="Password" ${extraInput}>
  <button type="button" class="y2-password-input-toggle" aria-pressed="${pressed}" aria-label="${lbl}">
    ${eye}
    ${eyeOff}
  </button>
</div>`
}

const meta = {
  title: 'Components/PasswordInput',
  beforeEach: ({ canvasElement }) => () => destroyOwned(canvasElement),
} satisfies Meta

export default meta
type Story = StoryObj

export const Hidden: Story = {
  render: () => field(),
  play: async ({ canvasElement, step }) => {
    const root = canvasElement.querySelector('.y2-password-input') as HTMLElement
    const input = root.querySelector('input') as HTMLInputElement
    enhance(canvasElement, root)
    await step('masked by default', async () => {
      await expect(input.type).toBe('password')
      const toggle = root.querySelector('.y2-password-input-toggle') as HTMLElement
      await expect(toggle.getAttribute('aria-pressed')).toBe('false')
      await expect(toggle.getAttribute('aria-label')).toBe('Show password')
    })
  },
}

export const Visible: Story = {
  render: () => field('', 'true'),
  play: async ({ canvasElement }) => {
    const root = canvasElement.querySelector('.y2-password-input') as HTMLElement
    const input = root.querySelector('input') as HTMLInputElement
    enhance(canvasElement, root)
    await expect(input.type).toBe('text')
    const toggle = root.querySelector('.y2-password-input-toggle') as HTMLElement
    await expect(toggle.getAttribute('aria-pressed')).toBe('true')
    await expect(toggle.getAttribute('aria-label')).toBe('Hide password')
  },
}

export const ToggleInteraction: Story = {
  render: () => field(),
  play: async ({ canvasElement, step }) => {
    const root = canvasElement.querySelector('.y2-password-input') as HTMLElement
    const input = root.querySelector('input') as HTMLInputElement
    enhance(canvasElement, root)
    const toggle = root.querySelector('.y2-password-input-toggle') as HTMLElement
    // type a value
    input.value = 'abcde'
    input.focus()
    input.setSelectionRange(1, 4)
    const beforeStart = input.selectionStart
    const beforeEnd = input.selectionEnd
    await step('toggle reveals', async () => {
      await userEvent.click(toggle)
      await expect(input.type).toBe('text')
      await expect(toggle.getAttribute('aria-pressed')).toBe('true')
      await expect(toggle.getAttribute('aria-label')).toBe('Hide password')
      await expect(input.value).toBe('abcde')
      await expect(input.selectionStart).toBe(beforeStart)
      await expect(input.selectionEnd).toBe(beforeEnd)
      await expect(document.activeElement).toBe(input)
    })
    await step('toggle masks again', async () => {
      input.setSelectionRange(2, 3)
      const s = input.selectionStart
      const e = input.selectionEnd
      await userEvent.click(toggle)
      await expect(input.type).toBe('password')
      await expect(toggle.getAttribute('aria-pressed')).toBe('false')
      await expect(toggle.getAttribute('aria-label')).toBe('Show password')
      await expect(input.value).toBe('abcde')
      await expect(input.selectionStart).toBe(s)
      await expect(input.selectionEnd).toBe(e)
      await expect(document.activeElement).toBe(input)
    })
  },
}

export const Keyboard: Story = {
  render: () => field(),
  play: async ({ canvasElement, step }) => {
    const root = canvasElement.querySelector('.y2-password-input') as HTMLElement
    const input = root.querySelector('input') as HTMLInputElement
    enhance(canvasElement, root)
    const toggle = root.querySelector('.y2-password-input-toggle') as HTMLElement
    input.value = 'keep'
    await step('Tab reaches the toggle', async () => {
      input.focus()
      await userEvent.tab()
      await expect(document.activeElement).toBe(toggle)
    })
    await step('Enter activates', async () => {
      await userEvent.keyboard('{Enter}')
      await expect(input.type).toBe('text')
      await expect(input.value).toBe('keep')
    })
    await step('Space activates', async () => {
      await userEvent.keyboard(' ')
      await expect(input.type).toBe('password')
      await expect(input.value).toBe('keep')
    })
  },
}

export const DisabledInput: Story = {
  render: () => `<div class="y2-input-group y2-password-input">
  <input type="password" class="y2-input" id="password" value="secret" disabled aria-label="Password">
  <button type="button" class="y2-password-input-toggle" aria-pressed="false" aria-label="Show password">
    ${eye}
    ${eyeOff}
  </button>
</div>`,
  play: async ({ canvasElement }) => {
    const root = canvasElement.querySelector('.y2-password-input') as HTMLElement
    const input = root.querySelector('input') as HTMLInputElement
    enhance(canvasElement, root)
    const toggle = root.querySelector('.y2-password-input-toggle') as HTMLElement
    await userEvent.click(toggle)
    await expect(input.type).toBe('text')
    await expect(input.disabled).toBe(true)
    await expect(toggle.getAttribute('aria-pressed')).toBe('true')
  },
}

export const InField: Story = {
  render: () => `<div class="y2-field">
  <label class="y2-label" for="password">Password</label>
  <p class="y2-field-hint" id="password-hint">At least 8 characters.</p>
  <div class="y2-input-group y2-password-input">
    <input type="password" class="y2-input" id="password" aria-describedby="password-hint">
    <button type="button" class="y2-password-input-toggle" aria-pressed="false" aria-label="Show password">
      ${eye}
      ${eyeOff}
    </button>
  </div>
</div>`,
  play: async ({ canvasElement }) => {
    const root = canvasElement.querySelector('.y2-password-input') as HTMLElement
    const input = root.querySelector('input') as HTMLInputElement
    enhance(canvasElement, root)
    await expect(input.getAttribute('aria-describedby')).toBe('password-hint')
    const toggle = root.querySelector('.y2-password-input-toggle') as HTMLElement
    await expect(toggle).not.toBeNull()
  },
}

export const IconSwap: Story = {
  render: () => field(),
  play: async ({ canvasElement, step }) => {
    const root = canvasElement.querySelector('.y2-password-input') as HTMLElement
    enhance(canvasElement, root)
    const toggle = root.querySelector('.y2-password-input-toggle') as HTMLElement
    const showIcon = toggle.querySelector('[data-y2-icon="show"]') as HTMLElement
    const hideIcon = toggle.querySelector('[data-y2-icon="hide"]') as HTMLElement
    await step('masked: show visible, hide hidden', async () => {
      await expect(getComputedStyle(showIcon).display).not.toBe('none')
      await expect(getComputedStyle(hideIcon).display).toBe('none')
    })
    await step('revealed: show hidden, hide visible', async () => {
      await userEvent.click(toggle)
      await expect(getComputedStyle(showIcon).display).toBe('none')
      await expect(getComputedStyle(hideIcon).display).not.toBe('none')
    })
  },
}