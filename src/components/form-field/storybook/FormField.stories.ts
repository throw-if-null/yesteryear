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
  title: 'Components/FormField',
} satisfies Meta

export default meta
type Story = StoryObj

export const Basic: Story = {
  render: () => `
    <div style="width: 240px" id="wrap">
      <div class="y2-field">
        <label class="y2-label" for="email">Email</label>
        <input class="y2-input" id="email" type="email">
      </div>
    </div>`,
  play: async ({ canvasElement, step }) => {
    const wrap = canvasElement.querySelector('#wrap') as HTMLElement
    const field = wrap.querySelector('.y2-field') as HTMLElement
    const label = field.querySelector('.y2-label') as HTMLElement
    await step('grid layout and gap', async () => {
      const s = getComputedStyle(field)
      await expect(s.display).toBe('grid')
      await expect(s.gap).toBe('8px')
    })
    await step('fills its container', async () => {
      await expect(field.getBoundingClientRect().width).toBeCloseTo(wrap.getBoundingClientRect().width, 0)
    })
    await step('label click focuses input', async () => {
      const control = canvasElement.querySelector('#email') as HTMLElement
      await userEvent.click(label)
      await expect(control).toHaveFocus()
    })
  },
}

export const Hint: Story = {
  render: () => `
    <div class="y2-field">
      <label class="y2-label" for="email">Email</label>
      <p class="y2-field-hint" id="email-hint">We only use this to reply to you.</p>
      <input class="y2-input" id="email" type="email" aria-describedby="email-hint">
    </div>`,
  play: async ({ canvasElement, step }) => {
    const field = canvasElement.querySelector('.y2-field') as HTMLElement
    const hint = field.querySelector('.y2-field-hint') as HTMLElement
    const input = field.querySelector('.y2-input') as HTMLElement
    await step('hint styles', async () => {
      const s = getComputedStyle(hint)
      await expect(s.marginTop).toBe('0px')
      await expect(s.color).toBe(resolve(hint, 'color', 'var(--y2-color-text-muted)'))
      await expect(s.fontSize).toBe('14px')
    })
    await step('accessible description contains hint', async () => {
      await expect(input.getAttribute('aria-describedby')).toBe('email-hint')
      const desc = canvasElement.querySelector('#email-hint') as HTMLElement
      await expect(desc.textContent).toContain('We only use this to reply to you.')
    })
  },
}

export const Error: Story = {
  render: () => `
    <div class="y2-field">
      <label class="y2-label" for="email">Email</label>
      <p class="y2-field-hint" id="email-hint">We only use this to reply to you.</p>
      <input class="y2-input" id="email" type="email" aria-describedby="email-hint email-error" aria-invalid="true" required>
      <p class="y2-field-error" id="email-error">Enter an email address, like name@example.com.</p>
    </div>`,
  play: async ({ canvasElement, step }) => {
    const field = canvasElement.querySelector('.y2-field') as HTMLElement
    const error = field.querySelector('.y2-field-error') as HTMLElement
    const input = field.querySelector('.y2-input') as HTMLElement
    await step('error color and weight', async () => {
      const s = getComputedStyle(error)
      await expect(s.color).toBe(resolve(error, 'color', 'var(--y2-color-danger)'))
      await expect(s.fontWeight).toBe('600')
    })
    await step('invalid accent beats input border', async () => {
      const s = getComputedStyle(input)
      await expect(s.borderColor).toBe(resolve(input, 'border-color', 'var(--y2-color-danger)'))
    })
    await step('description carries both texts', async () => {
      await expect(input.getAttribute('aria-describedby')).toBe('email-hint email-error')
      await expect(canvasElement.querySelector('#email-hint')?.textContent).toContain('We only use this to reply to you.')
      await expect(canvasElement.querySelector('#email-error')?.textContent).toContain('Enter an email address')
    })
    await step('error not color-only', async () => {
      const s = getComputedStyle(error)
      await expect(s.fontWeight).toBe('600')
    })
  },
}

export const Required: Story = {
  render: () => `
    <div class="y2-field">
      <label class="y2-label" for="email">Email</label>
      <input class="y2-input" id="email" type="email" required>
    </div>
    <div class="y2-field">
      <label class="y2-label" for="email2">Email2</label>
      <input class="y2-input" id="email2" type="email" aria-required="true">
    </div>`,
  play: async ({ canvas, canvasElement, step }) => {
    const fields = Array.from(canvasElement.querySelectorAll('.y2-field')) as HTMLElement[]
    for (const field of fields) {
      const label = field.querySelector('.y2-label') as HTMLElement
      await step('generated marker', async () => {
        const after = getComputedStyle(label, '::after')
        await expect(after.content).toContain('*')
        // the label's 8px gap plus -4px = the 4px net
        await expect(after.marginInlineStart).toBe('-4px')
      })
    }
    await step('generated marker uses alt form', async () => {
      const label = canvasElement.querySelector('label[for="email"]') as HTMLElement
      const after = getComputedStyle(label, '::after')
      await expect(after.content).toBe('"*" / ""')
    })
    await step('accessible name excludes star', async () => {
      const input = canvas.getByRole('textbox', { name: /^Email$/ })
      await expect(input).toBeTruthy()
    })
  },
}

export const Disabled: Story = {
  render: () => `
    <div class="y2-field">
      <label class="y2-label" for="email">Email</label>
      <p class="y2-field-hint" id="email-hint">We only use this to reply to you.</p>
      <input class="y2-input" id="email" type="email" disabled aria-describedby="email-hint">
    </div>`,
  play: async ({ canvasElement, step }) => {
    const field = canvasElement.querySelector('.y2-field') as HTMLElement
    const label = field.querySelector('.y2-label') as HTMLElement
    const hint = field.querySelector('.y2-field-hint') as HTMLElement
    const input = field.querySelector('.y2-input') as HTMLElement
    await step('label and hint muted', async () => {
      const muted = resolve(label, 'color', 'var(--y2-color-text-muted)')
      await expect(getComputedStyle(label).color).toBe(muted)
      await expect(getComputedStyle(hint).color).toBe(muted)
    })
    await step('control keeps disabled opacity', async () => {
      await expect(getComputedStyle(input).opacity).toBe('0.5')
    })
  },
}

export const Textarea: Story = {
  render: () => `
    <div class="y2-field">
      <label class="y2-label" for="notes">Notes</label>
      <textarea class="y2-textarea" id="notes" aria-invalid="true"></textarea>
      <p class="y2-field-error" id="notes-error">Required.</p>
    </div>`,
  play: async ({ canvasElement, step }) => {
    const field = canvasElement.querySelector('.y2-field') as HTMLElement
    const textarea = field.querySelector('.y2-textarea') as HTMLElement
    await step('invalid accent on textarea', async () => {
      await expect(getComputedStyle(textarea).borderColor).toBe(resolve(textarea, 'border-color', 'var(--y2-color-danger)'))
    })
  },
}

export const NativeSelect: Story = {
  render: () => `
    <div class="y2-field">
      <label class="y2-label" for="country">Country</label>
      <select class="y2-select" id="country">
        <option>US</option>
        <option>GB</option>
      </select>
    </div>
    <div class="y2-field">
      <label class="y2-label" for="country2">Country2</label>
      <select class="y2-select" id="country2" aria-invalid="true">
        <option>US</option>
        <option>GB</option>
      </select>
      <p class="y2-field-error" id="country2-error">Pick a country.</p>
    </div>`,
  play: async ({ canvasElement, step }) => {
    const fields = Array.from(canvasElement.querySelectorAll('.y2-field')) as HTMLElement[]
    const validSelect = fields[0].querySelector('select') as HTMLElement
    const invalidSelect = fields[1].querySelector('select') as HTMLElement
    await step('renders', async () => {
      await expect(getComputedStyle(fields[0]).display).toBe('grid')
      await expect(validSelect).toBeTruthy()
    })
    await step('valid keeps border color', async () => {
      await expect(getComputedStyle(validSelect).borderColor).toBe(resolve(validSelect, 'border-color', 'var(--y2-color-border)'))
    })
    await step('invalid accent on native select', async () => {
      await expect(getComputedStyle(invalidSelect).borderColor).toBe(resolve(invalidSelect, 'border-color', 'var(--y2-color-danger)'))
    })
  },
}

export const CheckboxField: Story = {
  render: () => `
    <div class="y2-field">
      <label class="y2-label"><input type="checkbox"> Subscribe to updates</label>
    </div>`,
  play: async ({ canvasElement, step }) => {
    const field = canvasElement.querySelector('.y2-field') as HTMLElement
    const label = field.querySelector('.y2-label') as HTMLElement
    await step('one row', async () => {
      const s = getComputedStyle(label)
      await expect(['flex', 'inline-flex']).toContain(s.display)
      await expect(s.alignItems).toBe('center')
    })
  },
}

export const Fieldset: Story = {
  render: () => `
    <fieldset class="y2-field">
      <legend class="y2-label">Notifications</legend>
      <p class="y2-field-hint" id="notif-hint">Choose at least one.</p>
      <label class="y2-label"><input type="checkbox" name="notif" value="email" required> Email</label>
      <label class="y2-label"><input type="checkbox" name="notif" value="sms"> SMS</label>
    </fieldset>`,
  play: async ({ canvas, canvasElement, step }) => {
    const fieldset = canvasElement.querySelector('fieldset') as HTMLElement
    const legend = fieldset.querySelector('legend') as HTMLElement
    await step('legend no UA padding', async () => {
      const s = getComputedStyle(legend)
      await expect(s.paddingTop).toBe('0px')
      await expect(s.paddingLeft).toBe('0px')
      await expect(s.marginTop).toBe('0px')
    })
    await step('group named by legend', async () => {
      const group = canvas.getByRole('group', { name: 'Notifications' })
      await expect(group).toBeTruthy()
    })
    await step('required marker on legend', async () => {
      const after = getComputedStyle(legend, '::after')
      await expect(after.content).toContain('*')
    })
  },
}

export const LongMessages: Story = {
  render: () => `
    <div style="width: 320px" id="wrap">
      <div class="y2-field">
        <label class="y2-label" for="x">Field</label>
        <p class="y2-field-hint" id="x-hint">AverylongunbrokenstringwithoutspacesAverylongunbrokenstringwithoutspacesAverylongunbrokenstringwithoutspaces</p>
        <input class="y2-input" id="x" aria-describedby="x-hint x-error" aria-invalid="true">
        <p class="y2-field-error" id="x-error">AnotherverylongunbrokenstringwithoutspacesAnotherverylongunbrokenstringwithoutspacesAnotherverylongunbrokenstringwithoutspaces</p>
      </div>
    </div>`,
  play: async ({ canvasElement, step }) => {
    const wrap = canvasElement.querySelector('#wrap') as HTMLElement
    await step('no horizontal overflow', async () => {
      await expect(wrap.scrollWidth).toBeLessThanOrEqual(wrap.clientWidth)
    })
    const hint = wrap.querySelector('.y2-field-hint') as HTMLElement
    const error = wrap.querySelector('.y2-field-error') as HTMLElement
    await step('both wrap', async () => {
      const hs = getComputedStyle(hint)
      const es = getComputedStyle(error)
      await expect(hs.overflowWrap).toBe('break-word')
      await expect(es.overflowWrap).toBe('break-word')
    })
  },
}

export const EachPalette: Story = {
  render: () => `
    <div class="y2-field">
      <label class="y2-label" for="email">Email</label>
      <input class="y2-input" id="email" aria-invalid="true">
      <p class="y2-field-error" id="email-error">Error text</p>
    </div>`,
  play: async ({ canvasElement, step }) => {
    const field = canvasElement.querySelector('.y2-field') as HTMLElement
    const error = field.querySelector('.y2-field-error') as HTMLElement
    await step('error color in each theme', async () => {
      await inEachTheme(error, async (copy, theme) => {
        const s = getComputedStyle(copy)
        await expect(s.color, theme).toBe(resolve(copy, 'color', 'var(--y2-color-danger)'))
      })
    })
  },
}