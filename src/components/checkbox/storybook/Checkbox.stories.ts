import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, userEvent } from 'storybook/test'
import { retroPalettes } from '../../../index.js'

const themes = retroPalettes.map(palette => ({ theme: 'retro', palette }))

function resolve(element: HTMLElement, property: string, value: string): string {
  const probe = document.createElement('span')
  probe.style.setProperty(property, value)
  element.after(probe)
  const resolved = getComputedStyle(probe).getPropertyValue(property)
  probe.remove()
  return resolved
}

async function inEachTheme(element: HTMLElement, check: (copy: HTMLElement, theme: string) => Promise<void>) {
  for (const attributes of themes) {
    const scope = document.createElement('div')
    Object.assign(scope.dataset, attributes)
    scope.innerHTML = element.outerHTML
    element.after(scope)
    try {
      await check(scope.firstElementChild as HTMLElement, Object.values(attributes).join(' '))
    } finally {
      scope.remove()
    }
  }
}

const meta = {
  title: 'Components/Checkbox',
} satisfies Meta

export default meta
type Story = StoryObj

export const Unchecked: Story = {
  render: () => `
    <label class="y2-checkbox">
      <input type="checkbox" class="y2-checkbox-input">
      <span>Remember me</span>
    </label>`,
  play: async ({ canvasElement, step }) => {
    const root = canvasElement.querySelector('.y2-checkbox') as HTMLElement
    const input = root.querySelector('.y2-checkbox-input') as HTMLInputElement
    await step('label layout', async () => {
      const s = getComputedStyle(root)
      await expect(s.display).toBe('inline-flex')
      await expect(s.gap).toBe('8px')
    })
    await step('box size', async () => {
      const s = getComputedStyle(input)
      await expect(s.width).toBe('20px')
      await expect(s.height).toBe('20px')
    })
    await step('unchecked paints', async () => {
      const s = getComputedStyle(input)
      await expect(s.borderColor).toBe(resolve(input, 'border-color', 'var(--y2-color-border)'))
      await expect(s.backgroundColor).toBe(resolve(input, 'background-color', 'var(--y2-color-surface-sunken)'))
    })
    await step('label click toggles', async () => {
      await userEvent.click(root)
      await expect(input.checked).toBe(true)
    })
    await step('keyboard toggles', async () => {
      input.checked = false
      input.focus()
      await expect(input).toHaveFocus()
      await userEvent.keyboard(' ')
      await expect(input.checked).toBe(true)
    })
    await step('focus ring', async () => {
      input.focus()
      const s = getComputedStyle(input)
      await expect(s.outlineStyle).toBe('solid')
      await expect(s.outlineWidth).toBe('2px')
      await expect(s.outlineColor).toBe(resolve(input, 'outline-color', 'var(--y2-color-focus)'))
    })
    // The toggles above leave the box checked; the browsed story shows the state its name says.
    input.checked = false
  },
}

export const Checked: Story = {
  render: () => `
    <label class="y2-checkbox">
      <input type="checkbox" class="y2-checkbox-input" checked>
      <span>Remember me</span>
    </label>`,
  play: async ({ canvasElement, step }) => {
    const input = canvasElement.querySelector('.y2-checkbox-input') as HTMLInputElement
    await step('checked fill and rim', async () => {
      const s = getComputedStyle(input)
      await expect(s.backgroundColor).toBe(resolve(input, 'background-color', 'var(--y2-color-accent)'))
      await expect(s.boxShadow).toBe(resolve(input, 'box-shadow', 'inset 0 0 0 0.1875rem var(--y2-color-accent-text)'))
    })
  },
}

export const Indeterminate: Story = {
  render: () => `
    <label class="y2-checkbox">
      <input type="checkbox" class="y2-checkbox-input">
      <span>Select all</span>
    </label>`,
  play: async ({ canvasElement, step }) => {
    const input = canvasElement.querySelector('.y2-checkbox-input') as HTMLInputElement
    await step('app-set indeterminate draws dash', async () => {
      input.indeterminate = true
      const s = getComputedStyle(input)
      await expect(s.backgroundImage).not.toBe('none')
      await expect(s.boxShadow).toBe('none')
      await expect(s.backgroundSize).toBe('calc(100% - 8px) 2px')
    })
  },
}

export const Disabled: Story = {
  render: () => `
    <label class="y2-checkbox">
      <input type="checkbox" class="y2-checkbox-input" disabled>
      <span>Remember me</span>
    </label>`,
  play: async ({ canvasElement, step }) => {
    const root = canvasElement.querySelector('.y2-checkbox') as HTMLElement
    const input = root.querySelector('.y2-checkbox-input') as HTMLInputElement
    await step('disabled cursor on label', async () => {
      await expect(getComputedStyle(root).cursor).toBe('not-allowed')
    })
    await step('disabled opacity', async () => {
      await expect(getComputedStyle(input).opacity).toBe('0.5')
    })
    await step('disabled blocks toggle', async () => {
      await userEvent.click(input)
      await expect(input.checked).toBe(false)
    })
  },
}

export const Invalid: Story = {
  render: () => `
    <div class="y2-field" style="max-width: 320px">
      <label class="y2-label" for="terms">Terms</label>
      <label class="y2-checkbox">
        <input class="y2-checkbox-input" id="terms" type="checkbox" aria-invalid="true">
        <span>I accept the terms</span>
      </label>
      <p class="y2-field-error" id="terms-error">You must accept the terms.</p>
    </div>`,
  play: async ({ canvasElement, step }) => {
    const input = canvasElement.querySelector('.y2-checkbox-input') as HTMLInputElement
    await step('invalid danger border', async () => {
      const s = getComputedStyle(input)
      await expect(s.borderColor).toBe(resolve(input, 'border-color', 'var(--y2-color-danger)'))
    })
  },
}

export const InField: Story = {
  render: () => `
    <div class="y2-field" style="max-width: 320px">
      <label class="y2-checkbox">
        <input class="y2-checkbox-input" id="subscribe" type="checkbox">
        <span>Subscribe to updates</span>
      </label>
      <p class="y2-field-hint" id="subscribe-hint">We send one email a week.</p>
    </div>`,
  play: async ({ canvasElement, step }) => {
    const hint = canvasElement.querySelector('.y2-field-hint') as HTMLElement
    await step('hint renders', async () => {
      const s = getComputedStyle(hint)
      await expect(s.color).toBe(resolve(hint, 'color', 'var(--y2-color-text-muted)'))
    })
  },
}

export const Group: Story = {
  render: () => `
    <fieldset class="y2-field">
      <legend class="y2-label">Notifications</legend>
      <p class="y2-field-hint" id="notif-hint">Choose at least one.</p>
      <label class="y2-checkbox"><input class="y2-checkbox-input" type="checkbox" name="notif" value="email"> Email</label>
      <label class="y2-checkbox"><input class="y2-checkbox-input" type="checkbox" name="notif" value="sms"> SMS</label>
      <label class="y2-checkbox"><input class="y2-checkbox-input" type="checkbox" name="notif" value="push"> Push</label>
    </fieldset>`,
  play: async ({ canvas, step }) => {
    await step('group named by legend', async () => {
      const group = canvas.getByRole('group', { name: 'Notifications' })
      await expect(group).toBeTruthy()
    })
  },
}

export const EachPalette: Story = {
  render: () => `
    <label class="y2-checkbox">
      <input type="checkbox" class="y2-checkbox-input" checked>
      <span>Remember me</span>
    </label>`,
  play: async ({ canvasElement, step }) => {
    const input = canvasElement.querySelector('.y2-checkbox-input') as HTMLElement
    await step('accent fill in each palette', async () => {
      await inEachTheme(input, async (copy, theme) => {
        const s = getComputedStyle(copy)
        await expect(s.backgroundColor, theme).toBe(resolve(copy, 'background-color', 'var(--y2-color-accent)'))
      })
    })
  },
}