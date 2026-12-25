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
  title: 'Components/RadioGroup',
} satisfies Meta

export default meta
type Story = StoryObj

export const Default: Story = {
  render: () => `
    <form id="rg-default-form" style="display: contents">
      <fieldset class="y2-radio-group">
        <legend class="y2-radio-group-legend">Delivery format</legend>
        <label class="y2-radio">
          <input type="radio" class="y2-radio-input" name="format" value="digest">
          <span>Daily digest</span>
        </label>
        <label class="y2-radio">
          <input type="radio" class="y2-radio-input" name="format" value="instant" checked>
          <span>Everything, instantly</span>
        </label>
      </fieldset>
    </form>`,
  play: async ({ canvasElement, step }) => {
    const form = canvasElement.querySelector('#rg-default-form') as HTMLFormElement
    const fieldset = form.querySelector('.y2-radio-group') as HTMLFieldSetElement
    const legend = fieldset.querySelector('.y2-radio-group-legend') as HTMLElement
    const labels = [...fieldset.querySelectorAll('.y2-radio')] as HTMLElement[]
    const inputs = [...fieldset.querySelectorAll('.y2-radio-input')] as HTMLInputElement[]
    const unchecked = inputs[0]
    const checked = inputs[1]

    await step('fieldset reset', async () => {
      const s = getComputedStyle(fieldset)
      await expect(s.marginTop).toBe('0px')
      await expect(s.marginRight).toBe('0px')
      await expect(s.marginBottom).toBe('0px')
      await expect(s.marginLeft).toBe('0px')
      await expect(s.paddingTop).toBe('0px')
      await expect(s.borderTopWidth).toBe('0px')
      await expect(s.minInlineSize ?? s.minWidth).toBe('0px')
    })
    await step('vertical gap', async () => {
      const s = getComputedStyle(fieldset)
      await expect(s.display).toBe('grid')
      await expect(s.rowGap).toBe('8px')
    })
    await step('legend reset and style', async () => {
      const s = getComputedStyle(legend)
      await expect(s.marginBlockEnd ?? s.marginBottom).toBe('8px')
      await expect(s.fontSize).toBe('14px')
      await expect(s.fontWeight).toBe('600')
    })
    await step('label layout and gap', async () => {
      for (const label of labels) {
        const s = getComputedStyle(label)
        await expect(s.display).toBe('flex')
        await expect(s.gap).toBe('8px')
        await expect(s.alignItems).toBe('start')
      }
    })
    await step('box size', async () => {
      for (const input of inputs) {
        const s = getComputedStyle(input)
        await expect(s.width).toBe('20px')
        await expect(s.height).toBe('20px')
      }
    })
    await step('circle radius', async () => {
      const s = getComputedStyle(unchecked)
      await expect(s.borderRadius).toBe('50%')
    })
    await step('unchecked paints', async () => {
      const s = getComputedStyle(unchecked)
      await expect(s.borderColor).toBe(resolve(unchecked, 'border-color', 'var(--y2-color-border)'))
      await expect(s.backgroundColor).toBe(resolve(unchecked, 'background-color', 'var(--y2-color-surface-sunken)'))
    })
    await step('checked fill and ring', async () => {
      const s = getComputedStyle(checked)
      await expect(s.backgroundColor).toBe(resolve(checked, 'background-color', 'var(--y2-color-accent)'))
      await expect(s.boxShadow).toBe(resolve(checked, 'box-shadow', 'inset 0 0 0 0.1875rem var(--y2-color-accent-text)'))
    })
    await step('focus ring', async () => {
      unchecked.focus()
      const s = getComputedStyle(unchecked)
      await expect(s.outlineStyle).toBe('solid')
      await expect(s.outlineWidth).toBe('2px')
      await expect(s.outlineColor).toBe(resolve(unchecked, 'outline-color', 'var(--y2-color-focus)'))
    })
    await step('label click selects', async () => {
      await userEvent.click(labels[0])
      await expect(inputs[0].checked).toBe(true)
      await expect(inputs[1].checked).toBe(false)
      // restore
      inputs[1].checked = true
      inputs[0].checked = false
    })
    await step('arrow roving checks as it moves', async () => {
      inputs[1].checked = true
      inputs[0].checked = false
      inputs[0].focus()
      await expect(inputs[0]).toHaveFocus()
      await userEvent.keyboard('{ArrowDown}')
      await expect(inputs[1]).toHaveFocus()
      await expect(inputs[1].checked).toBe(true)
      await expect(inputs[0].checked).toBe(false)
    })
    await step('space checks the focused one', async () => {
      inputs[1].checked = true
      inputs[0].checked = false
      inputs[0].focus()
      await userEvent.keyboard(' ')
      await expect(inputs[0].checked).toBe(true)
    })
    await step('form submission carries checked value only', async () => {
      inputs[1].checked = true
      inputs[0].checked = false
      let submitted: FormData | null = null
      form.addEventListener('submit', (event) => {
        event.preventDefault()
        submitted = new FormData(form)
      }, { once: true })
      form.requestSubmit()
      await expect(submitted).not.toBeNull()
      const data = submitted as unknown as FormData
      await expect(data.get('format')).toBe('instant')
      await expect(data.getAll('format')).toEqual(['instant'])
    })
    await step('required blocks an untouched group', async () => {
      for (const input of inputs) input.required = true
      // reset to unchecked
      for (const input of inputs) input.checked = false
      await expect(form.checkValidity()).toBe(false)
      for (const input of inputs) input.required = false
      inputs[1].checked = true
    })
  },
}

export const Horizontal: Story = {
  render: () => `
    <fieldset class="y2-radio-group" data-y2-orientation="horizontal">
      <legend class="y2-radio-group-legend">Delivery format</legend>
      <label class="y2-radio">
        <input type="radio" class="y2-radio-input" name="format-h" value="digest">
        <span>Daily digest</span>
      </label>
      <label class="y2-radio">
        <input type="radio" class="y2-radio-input" name="format-h" value="instant" checked>
        <span>Everything, instantly</span>
      </label>
    </fieldset>`,
  play: async ({ canvasElement, step }) => {
    const fieldset = canvasElement.querySelector('.y2-radio-group') as HTMLFieldSetElement
    await step('horizontal layout', async () => {
      const s = getComputedStyle(fieldset)
      await expect(s.display).toBe('flex')
      await expect(s.flexWrap).toBe('wrap')
    })
    await step('no overflow at 320px', async () => {
      const wrapper = document.createElement('div')
      wrapper.style.width = '320px'
      wrapper.style.maxWidth = '320px'
      fieldset.parentElement?.insertBefore(wrapper, fieldset)
      wrapper.appendChild(fieldset)
      await expect(fieldset.scrollWidth).toBeLessThanOrEqual(320)
      wrapper.parentElement?.insertBefore(fieldset, wrapper)
      wrapper.remove()
    })
  },
}

export const DisabledOption: Story = {
  render: () => `
    <fieldset class="y2-radio-group">
      <legend class="y2-radio-group-legend">Delivery format</legend>
      <label class="y2-radio">
        <input type="radio" class="y2-radio-input" name="format-d" value="digest" disabled>
        <span>Daily digest</span>
      </label>
      <label class="y2-radio">
        <input type="radio" class="y2-radio-input" name="format-d" value="instant" checked>
        <span>Everything, instantly</span>
      </label>
    </fieldset>`,
  play: async ({ canvasElement, step }) => {
    const fieldset = canvasElement.querySelector('.y2-radio-group') as HTMLFieldSetElement
    const disabledInput = fieldset.querySelector('input[disabled]') as HTMLInputElement
    const disabledLabel = disabledInput.closest('.y2-radio') as HTMLElement
    await step('disabled opacity', async () => {
      await expect(getComputedStyle(disabledInput).opacity).toBe('0.5')
    })
    await step('disabled label cursor', async () => {
      await expect(getComputedStyle(disabledLabel).cursor).toBe('not-allowed')
    })
    await step('disabled blocks change', async () => {
      const before = disabledInput.checked
      await userEvent.click(disabledInput)
      await expect(disabledInput.checked).toBe(before)
    })
  },
}

export const DisabledFieldset: Story = {
  render: () => `
    <fieldset class="y2-radio-group" disabled>
      <legend class="y2-radio-group-legend">Delivery format</legend>
      <label class="y2-radio">
        <input type="radio" class="y2-radio-input" name="format-f" value="digest">
        <span>Daily digest</span>
      </label>
      <label class="y2-radio">
        <input type="radio" class="y2-radio-input" name="format-f" value="instant" checked>
        <span>Everything, instantly</span>
      </label>
    </fieldset>`,
  play: async ({ canvasElement, step }) => {
    const fieldset = canvasElement.querySelector('.y2-radio-group') as HTMLFieldSetElement
    const inputs = [...fieldset.querySelectorAll('.y2-radio-input')] as HTMLInputElement[]
    await step('fieldset disables every option', async () => {
      for (const input of inputs) {
        await expect(input.matches(':disabled')).toBe(true)
        await expect(getComputedStyle(input).opacity).toBe('0.5')
      }
    })
  },
}

export const Invalid: Story = {
  render: () => `
    <div class="y2-field" style="max-width: 320px">
      <label class="y2-label" for="rg-invalid">Delivery format</label>
      <fieldset class="y2-radio-group">
        <label class="y2-radio">
          <input class="y2-radio-input" id="rg-invalid" type="radio" name="format-i" value="digest" aria-invalid="true" aria-describedby="rg-invalid-error">
          <span>Daily digest</span>
        </label>
        <label class="y2-radio">
          <input class="y2-radio-input" type="radio" name="format-i" value="instant" aria-invalid="true" aria-describedby="rg-invalid-error">
          <span>Everything, instantly</span>
        </label>
      </fieldset>
      <p class="y2-field-error" id="rg-invalid-error">Pick a format.</p>
    </div>`,
  play: async ({ canvasElement, step }) => {
    const input = canvasElement.querySelector('.y2-radio-input') as HTMLInputElement
    await step('invalid danger border', async () => {
      const s = getComputedStyle(input)
      await expect(s.borderColor).toBe(resolve(input, 'border-color', 'var(--y2-color-danger)'))
    })
  },
}

export const LongLabels: Story = {
  render: () => `
    <div style="width: 320px; max-width: 320px">
      <fieldset class="y2-radio-group">
        <legend class="y2-radio-group-legend">Delivery format with a very long legend that wraps</legend>
        <label class="y2-radio">
          <input type="radio" class="y2-radio-input" name="format-l" value="digest">
          <span>A long label that should wrap within the available width without overflowing the container</span>
        </label>
        <label class="y2-radio">
          <input type="radio" class="y2-radio-input" name="format-l" value="instant">
          <span>SupercalifragilisticexpialidociousUnbrokenWordThatMustNotOverflow</span>
        </label>
      </fieldset>
    </div>`,
  play: async ({ canvasElement, step }) => {
    const wrapper = canvasElement.querySelector('div') as HTMLElement
    const fieldset = wrapper.querySelector('.y2-radio-group') as HTMLElement
    await step('no overflow at 320px', async () => {
      await expect(fieldset.scrollWidth).toBeLessThanOrEqual(320)
      await expect(wrapper.scrollWidth).toBeLessThanOrEqual(320)
    })
  },
}

export const EachPalette: Story = {
  render: () => `
    <fieldset class="y2-radio-group">
      <legend class="y2-radio-group-legend">Delivery format</legend>
      <label class="y2-radio">
        <input type="radio" class="y2-radio-input" name="format-p" value="digest">
        <span>Daily digest</span>
      </label>
      <label class="y2-radio">
        <input type="radio" class="y2-radio-input" name="format-p" value="instant" checked>
        <span>Everything, instantly</span>
      </label>
    </fieldset>`,
  play: async ({ canvasElement, step }) => {
    const input = canvasElement.querySelector('.y2-radio-input[checked]') as HTMLElement
    await step('accent fill in each palette', async () => {
      await inEachTheme(input, async (copy, theme) => {
        const s = getComputedStyle(copy)
        await expect(s.backgroundColor, theme).toBe(resolve(copy, 'background-color', 'var(--y2-color-accent)'))
        await expect(s.boxShadow, theme).toBe(resolve(copy, 'box-shadow', 'inset 0 0 0 0.1875rem var(--y2-color-accent-text)'))
      })
    })
  },
}