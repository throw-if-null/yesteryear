import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, fn, screen, userEvent, waitFor } from 'storybook/test'
import { createSelect } from '../../../index.js'

// The controllers a story creates, owned by the mount that created them. A Docs page mounts
// several stories at once, so the cleanup of one mount must not destroy another's: the handles
// are keyed by the mount's canvas element, and the cleanup that beforeEach returns runs on unmount.
const owned = new WeakMap<Element, { destroy(): void }[]>()

function own<T extends { destroy(): void }>(mount: Element, handle: T): T {
  owned.set(mount, [...(owned.get(mount) ?? []), handle])
  return handle
}

// Destroys every controller of one mount. beforeEach returns it as the story's cleanup, and a
// play function can run it to check what unmount does.
function destroyOwned(mount: Element): void {
  for (const handle of owned.get(mount) ?? []) handle.destroy()
  owned.delete(mount)
}

// The legacy story's select as native markup: the DOM capture in
// docs/migration/dom-baseline/components-select.html without what Base UI adds. The value span
// holds the raw value here, so that the play shows the controller writing the label.
const chevron = '<span class="y2-select-icon" aria-hidden="true"><svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6l4 4 4-4"/></svg></span>'
const indicator = '<span class="y2-select-indicator" aria-hidden="true"><svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M3.5 8.5l3 3 6-7"/></svg></span>'

const option = (value: string, text: string, selected = false) =>
  `<div class="y2-select-item" role="option" aria-selected="${selected}" data-y2-value="${value}" tabindex="-1" id="option-${value}">${indicator}<div class="y2-select-item-text">${text}</div></div>`

const countryMarkup = `
  <div class="y2-select-root">
    <label class="y2-label" id="country-label">Default country</label>
    <button type="button" class="y2-select-trigger" role="combobox" aria-haspopup="listbox" aria-controls="country-list" aria-labelledby="country-label" popovertarget="country-popup" id="country-trigger">
      <span class="y2-select-value">SE</span>
      ${chevron}
    </button>
    <div popover class="y2-chrome y2-select-popup" id="country-popup" role="presentation" tabindex="-1">
      <div class="y2-select-list" role="listbox" id="country-list" aria-labelledby="country-label">${option('last', 'Last used')}<div class="y2-select-separator" role="presentation"></div>${option('SE', 'Sweden', true)}${option('GB', 'United Kingdom')}${option('FI', 'Finland')}</div>
    </div>
  </div>`

// A trigger whose content shows the value itself, such as a color swatch, has no chevron and no
// value span; the options carry a swatch and text.
const colorOption = (value: string, text: string, color: string, selected = false) =>
  `<div class="y2-select-item" role="option" aria-selected="${selected}" data-y2-value="${value}" tabindex="-1" id="option-${value}"><span style="width: 14px; height: 14px; background: ${color}; border: 2px solid currentColor"></span><div class="y2-select-item-text">${text}</div></div>`

const colorMarkup = `
  <div class="y2-select-root">
    <button type="button" class="y2-select-trigger" role="combobox" aria-haspopup="listbox" aria-controls="color-list" aria-label="Area color" popovertarget="color-popup" id="color-trigger">
      <span id="color-swatch" style="width: 14px; height: 14px; background: #3b82f6; border: 2px solid currentColor"></span>
    </button>
    <div popover class="y2-chrome y2-select-popup" id="color-popup" role="presentation" tabindex="-1">
      <div class="y2-select-list" role="listbox" id="color-list" aria-label="Area color">${colorOption('red', 'Red', '#dc2626')}${colorOption('blue', 'Blue', '#3b82f6', true)}</div>
    </div>
  </div>`

// Renders the markup and creates the controller, as a consumer's script does.
function renderSelect(mount: Element, markup: string): HTMLElement {
  const root = document.createElement('div')
  root.innerHTML = markup
  const trigger = root.querySelector<HTMLButtonElement>('.y2-select-trigger')!
  own(mount, createSelect(trigger))
  return root
}

// The swatch trigger's content is the consumer's, as the MDX documents for a trigger without a
// value span: on every change the consumer moves the chosen option's swatch into the trigger, so
// the story works by hand and not only inside its play.
function renderColorSelect(mount: Element): HTMLElement {
  const root = renderSelect(mount, colorMarkup)
  const swatch = root.querySelector<HTMLElement>('#color-swatch')!
  root.querySelector('#color-trigger')!.addEventListener('y2:select-change', event => {
    const chosen = root.querySelector<HTMLElement>(`[data-y2-value="${(event as CustomEvent<{ value: string }>).detail.value}"]`)!
    swatch.style.background = (chosen.querySelector('span') as HTMLElement).style.background
  })
  return root
}

const meta = {
  title: 'Components/Select',
  beforeEach: ({ canvasElement }) => () => destroyOwned(canvasElement),
} satisfies Meta

export default meta
type Story = StoryObj

export const SelectsAndShowsLabel: Story = {
  render: (_args, context) => renderSelect(context.canvasElement, countryMarkup),
  play: async ({ canvas, context, step }) => {
    const trigger = canvas.getByRole('combobox', { name: 'Default country' })
    const changes = fn()
    trigger.addEventListener('y2:select-change', changes)

    await step('shows-label: the trigger shows the selected option\u2019s label, not its raw value', async () => {
      await expect(trigger).toHaveTextContent('Sweden')
    })

    await step('select-closes: choosing "United Kingdom" closes the listbox, shows its label and emits one change event', async () => {
      await userEvent.click(trigger)
      await waitFor(() => expect(screen.getByRole('listbox', { name: 'Default country' })).toBeVisible())
      await userEvent.click(screen.getByRole('option', { name: 'United Kingdom' }))
      await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument())
      await expect(trigger).toHaveTextContent('United Kingdom')
      await expect(changes).toHaveBeenCalledTimes(1)
      expect(changes.mock.calls[0][0].detail).toEqual({ value: 'GB' })
    })

    await step('unmount-destroys: the cleanup closes the open listbox and lets the trigger be enhanced again', async () => {
      await userEvent.click(trigger)
      await waitFor(() => expect(screen.getByRole('listbox', { name: 'Default country' })).toBeVisible())
      destroyOwned(context.canvasElement)
      await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument())
      // A second create on a marked trigger raises invalid-state, so this call is the proof that
      // destroy removed the mark and the listeners.
      const again = createSelect(trigger as HTMLButtonElement)
      own(context.canvasElement, again)
    })
  },
}

// Holds the listbox open for the visual and accessibility capture: the visual suite runs no play
// function, so the render opens it. The controller positions the popup and focuses the selected
// option synchronously on open, and nothing closes it before the screenshot (UI-076).
export const ListboxOpen: Story = {
  render: (_args, context) => {
    const root = renderSelect(context.canvasElement, countryMarkup)
    const trigger = root.querySelector<HTMLButtonElement>('.y2-select-trigger')!
    // One frame: the popup is connected only after the harness has added the render's element.
    requestAnimationFrame(() => trigger.click())
    return root
  },
}

// Holds the listbox open with focus inside it through a play function, so the accessibility
// check evaluates the complete trigger/listbox/option state rather than only the closed render
// (UI-078). Nothing closes it before the check.
export const ListboxOpenChecked: Story = {
  render: (_args, context) => renderSelect(context.canvasElement, countryMarkup),
  play: async ({ canvas }) => {
    const trigger = canvas.getByRole('combobox', { name: 'Default country' })
    await userEvent.click(trigger)
    await waitFor(() => expect(screen.getByRole('listbox', { name: 'Default country' })).toBeVisible())
  },
}

// A trigger whose content shows the value itself, such as a color swatch, has no chevron.
// Native tier: a plain <select class="y2-select"> needs no JavaScript and renders with the trigger
// styles. The theme toolbar switches themes; no controller is created here.
export const NativeSelect: Story = {
  render: () => `
    <select class="y2-select" aria-label="Country" style="width: 12rem">
      <option value="">Choose a country</option>
      <option value="SE" selected>Sweden</option>
      <option value="GB">United Kingdom</option>
      <option value="FI">Finland</option>
    </select>`,
  play: async ({ canvas }) => {
    const select = canvas.getByRole('combobox', { name: 'Country' }) as HTMLSelectElement
    await expect(select).toHaveValue('SE')
    // No controller: the element's value and its displayed label follow the choice natively.
    await userEvent.selectOptions(select, 'GB')
    await expect(select).toHaveValue('GB')
    await expect(select.selectedOptions[0].textContent).toBe('United Kingdom')
  },
}

const formMarkup = `
  <form id="country-form">
    <div class="y2-select-root">
      <label class="y2-label" id="country-label">Default country</label>
      <button type="button" class="y2-select-trigger" role="combobox" aria-haspopup="listbox" aria-controls="form-list" aria-labelledby="country-label" name="country" popovertarget="form-popup" id="country-trigger">
        <span class="y2-select-value">SE</span>
        ${chevron}
      </button>
      <div popover class="y2-chrome y2-select-popup" id="form-popup" role="presentation" tabindex="-1">
        <div class="y2-select-list" role="listbox" id="form-list" aria-labelledby="country-label">${option('last', 'Last used')}<div class="y2-select-separator" role="presentation"></div>${option('SE', 'Sweden', true)}<div class="y2-select-item" role="option" aria-selected="false" data-y2-value="GB" tabindex="-1">${indicator}<div class="y2-select-item-text">United Kingdom</div></div>${option('FI', 'Finland')}</div>
      </div>
    </div>
    <button type="submit" class="y2-button">Submit</button>
    <button type="reset" class="y2-button">Reset</button>
  </form>`

export const FormValue: Story = {
  render: (_args, context) => {
    const root = document.createElement('div')
    root.innerHTML = formMarkup
    own(context.canvasElement, createSelect(root.querySelector<HTMLButtonElement>('.y2-select-trigger')!))
    return root
  },
  play: async ({ canvas, step }) => {
    const trigger = canvas.getByRole('combobox', { name: 'Default country' })
    const form = trigger.closest('form')!
    await step('submit and reset compose the button look', async () => {
      const submit = canvas.getByRole('button', { name: 'Submit' })
      await expect(getComputedStyle(submit).height).toBe('32px')
    })
    let submitted: string | null = null
    form.addEventListener('submit', event => {
      event.preventDefault()
      submitted = String(new FormData(form).get('country'))
    })

    await step('custom-form-value: submitted FormData carries the selected value', async () => {
      form.requestSubmit()
      expect(submitted).toBe('SE')
    })

    await step('custom-form-value: after a selection the submitted value changes', async () => {
      await userEvent.click(trigger)
      await waitFor(() => expect(screen.getByRole('listbox', { name: 'Default country' })).toBeVisible())
      await userEvent.click(screen.getByRole('option', { name: 'United Kingdom' }))
      await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument())
      form.requestSubmit()
      expect(submitted).toBe('GB')
    })

    await step('custom-form-value: after form reset it carries the initial value and the trigger shows its label', async () => {
      form.reset()
      await waitFor(() => expect(trigger).toHaveTextContent('Sweden'))
      submitted = null
      form.requestSubmit()
      expect(submitted).toBe('SE')
    })
  },
}

export const WithoutChevron: Story = {
  render: (_args, context) => renderColorSelect(context.canvasElement),
  play: async ({ canvas, step }) => {
    const trigger = canvas.getByRole('combobox', { name: 'Area color' })

    await step('no-chevron: the trigger contains no chevron', async () => {
      await expect(trigger.querySelector('svg')).toBeNull()
    })

    await step('no-chevron: selection still works and the trigger follows it', async () => {
      await userEvent.click(trigger)
      await waitFor(() => expect(screen.getByRole('listbox', { name: 'Area color' })).toBeVisible())
      const red = screen.getByRole('option', { name: 'Red' })
      await userEvent.click(red)
      await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument())
      // The consumer's glue moved the chosen option's swatch into the trigger.
      const swatch = trigger.querySelector<HTMLElement>('#color-swatch')!
      await expect(swatch.style.background).toBe((red.querySelector('span') as HTMLElement).style.background)
    })
  },
}
