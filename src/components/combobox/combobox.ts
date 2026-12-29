import { createControllerLifecycle } from '../../controller-lifecycle/controller-lifecycle.js'
import { controllerRealm } from '../../realm/realm.js'
import { isElement, isNode } from '../../realm/realm-dom.js'
import { YesteryearError } from '../../yesteryear-error/yesteryear-error.js'
import { positionPopup } from '../../positioning/positioning.js'
import type { PopupPlacement, PopupPosition } from '../../positioning/positioning.js'

/** The `placement` option of `createCombobox`, from the positioning crosscut's placements. */
export type ComboboxPlacement = PopupPlacement

export interface ComboboxOptions {
  /** Where the listbox opens against the input: one of the six vertical placements. Default `'bottom-start'`. */
  placement?: ComboboxPlacement
  /** Distance between the input and the listbox, in px, `0` or more. Default `6`. */
  sideOffset?: number
  /** The name the hidden input submits the selected value under. Default: none. */
  name?: string
  /** Whether the combobox is required in its form. Default: the input's `required` attribute. */
  required?: boolean
}

/** The `detail` of the `y2:combobox-change` event (D-24). */
export interface ComboboxChangeDetail {
  /** The `data-y2-value` of the selected option after the change, or `null`. */
  readonly value: string | null
}

declare global {
  interface GlobalEventHandlersEventMap {
    'y2:combobox-change': CustomEvent<ComboboxChangeDetail>
  }
}

/** Controls one combobox. `createCombobox` returns it. */
export interface ComboboxHandle {
  /** The `data-y2-value` of the selected option, or `null` while none is selected. */
  readonly value: string | null
  /** Removes the listeners, the mark and the positioning. Idempotent. */
  destroy(): void
}

const PLACEMENTS = ['bottom', 'bottom-start', 'bottom-end', 'top', 'top-start', 'top-end'] as const

/**
 * Makes an `<input role="combobox">` filter and control a listbox popup. The input keeps focus
 * (the ARIA activedescendant model): `aria-activedescendant` points at the active option while the
 * listbox is open. The popup is a popover: the browser carries it in the top layer. The controller
 * adds filtering on the native `input` event, keyboard navigation, pointer selection, positioning,
 * and form participation through a hidden input.
 *
 * The input's `aria-controls` names the listbox; the listbox sits inside a popover element named by
 * the input's `popovertarget` (or the listbox's nearest popover ancestor). Options are
 * `<div class="y2-combobox-option" role="option" aria-selected data-y2-value>` inside the listbox.
 * An element with class `y2-combobox-empty` inside the listbox is the no-results slot: the
 * controller shows it when no option matches the filter. An option with `aria-disabled="true"` is
 * not selectable. An optional toggle button (`.y2-combobox-toggle` or any button whose
 * `popovertarget` names the popup) opens and closes the listbox.
 *
 * Single-select only. Multi-select tags are TagInput's.
 *
 * Raises a `YesteryearError` before it changes anything.
 */
export function createCombobox(input: HTMLInputElement, options: ComboboxOptions = {}): ComboboxHandle {
  if (Object.prototype.toString.call(input) !== '[object HTMLInputElement]') {
    throw new YesteryearError('invalid-markup', 'combobox/not-an-input', 'createCombobox needs an <input> element.')
  }
  const { document, window } = controllerRealm(input)
  if (typeof options !== 'object' || options === null) {
    throw new YesteryearError('invalid-argument', 'combobox/invalid-option', 'The options of createCombobox must be an object.')
  }
  const { placement = 'bottom-start', sideOffset = 6, name, required } = options
  if (name !== undefined && typeof name !== 'string') {
    throw new YesteryearError('invalid-argument', 'combobox/invalid-option', 'name must be a string.')
  }
  if (required !== undefined && typeof required !== 'boolean') {
    throw new YesteryearError('invalid-argument', 'combobox/invalid-option', 'required must be a boolean.')
  }
  if (!PLACEMENTS.includes(placement)) {
    throw new YesteryearError('invalid-argument', 'combobox/invalid-option', `placement is ${JSON.stringify(placement)}; use one of ${PLACEMENTS.join(', ')}.`)
  }
  if (typeof sideOffset !== 'number' || !Number.isFinite(sideOffset) || sideOffset < 0) {
    throw new YesteryearError('invalid-argument', 'combobox/invalid-option', 'sideOffset must be a number of px, 0 or more.')
  }

  const listboxId = input.getAttribute('aria-controls')
  const root = input.getRootNode()
  const byId = (id: string) =>
    'getElementById' in root
      ? (root as Document | ShadowRoot).getElementById(id)
      : (root as ParentNode).querySelector(`#${CSS.escape(id)}`)
  const listbox = listboxId ? (byId(listboxId) as HTMLElement | null) : null
  if (listbox === null) {
    throw new YesteryearError('invalid-markup', 'combobox/no-listbox', 'The input needs aria-controls pointing at a listbox.')
  }
  const popupId = input.getAttribute('popovertarget')
  let popup: HTMLElement | null = popupId
    ? (byId(popupId) as HTMLElement | null)
    : (listbox.closest('[popover]') as HTMLElement | null)
  if (popup === null) popup = listbox.hasAttribute('popover') ? listbox : null
  if (popup === null || !popup.hasAttribute('popover')) {
    throw new YesteryearError('invalid-markup', 'combobox/no-popup', 'The listbox must sit inside a popover.')
  }
  const options_ = () => [...listbox.querySelectorAll<HTMLElement>('[role="option"]')]
  const optionList = options_()
  if (optionList.length === 0) {
    throw new YesteryearError('invalid-markup', 'combobox/without-option', 'The listbox needs at least one [role="option"].')
  }
  for (const option of optionList) {
    if (!option.getAttribute('data-y2-value') && option.getAttribute('data-y2-value') !== '') {
      // allow empty? require non-empty like select
    }
  }
  // validate values
  const values = new Set<string>()
  for (const option of optionList) {
    const v = option.getAttribute('data-y2-value')
    if (!v) {
      throw new YesteryearError('invalid-markup', 'combobox/invalid-value', 'An option needs a non-empty data-y2-value.')
    }
    if (values.has(v)) {
      throw new YesteryearError('invalid-markup', 'combobox/duplicate-value', `Two options share the data-y2-value "${v}".`)
    }
    values.add(v)
    const selected = option.getAttribute('aria-selected')
    if (selected !== 'true' && selected !== 'false') {
      throw new YesteryearError('invalid-markup', 'combobox/invalid-selected', 'An option needs aria-selected="true" or "false".')
    }
  }
  const selectedOptions = optionList.filter(o => o.getAttribute('aria-selected') === 'true')
  if (selectedOptions.length > 1) {
    throw new YesteryearError('invalid-markup', 'combobox/invalid-selected', 'Only one option may be selected.')
  }

  // ensure ids
  let counter = 0
  for (const option of optionList) {
    if (!option.id) option.id = `y2-combobox-option-${++counter}`
  }

  const emptySlot = listbox.querySelector<HTMLElement>('.y2-combobox-empty')

  const isDisabled = (option: HTMLElement) => option.getAttribute('aria-disabled') === 'true'
  const labelOf = (option: HTMLElement) => (option.textContent ?? '').trim()
  const valueOf = () => {
    const sel = options_().find(o => o.getAttribute('aria-selected') === 'true')
    return sel ? (sel.getAttribute('data-y2-value') ?? null) : null
  }
  const selectedOption = () => options_().find(o => o.getAttribute('aria-selected') === 'true') ?? null

  // positioning
  let positioning: PopupPosition | null = null

  const isOpen = () => popup.matches(':popover-open')

  // visible options based on filter
  const applyFilter = () => {
    const q = (input.value ?? '').trim().toLowerCase()
    let any = false
    for (const option of options_()) {
      const match = q === '' || labelOf(option).toLowerCase().includes(q)
      option.hidden = !match
      if (match) any = true
    }
    if (emptySlot) emptySlot.hidden = any
  }

  const activeId = () => input.getAttribute('aria-activedescendant')
  const setActive = (option: HTMLElement | null) => {
    if (option === null) input.removeAttribute('aria-activedescendant')
    else input.setAttribute('aria-activedescendant', option.id)
  }
  const visibleOptions = () => options_().filter(o => !o.hidden)

  const moveActive = (option: HTMLElement | null) => {
    if (option) {
      setActive(option)
      try { option.scrollIntoView({ block: 'nearest' }) } catch { /* ignore */ }
    }
  }

  const open = () => {
    if (isOpen()) return
    // disabled input?
    if (input.disabled) return
    popup.showPopover()
    input.setAttribute('aria-expanded', 'true')
    positioning ??= positionPopup(input, popup, { placement, sideOffset })
    positioning.update()
    applyFilter()
    // set active to selected if visible else first
    const sel = selectedOption()
    const firstVisible = visibleOptions()[0] ?? null
    const active = sel && !sel.hidden ? sel : firstVisible
    moveActive(active)
  }

  const close = (revert: boolean) => {
    if (!isOpen()) return
    if (revert) {
      const sel = selectedOption()
      input.value = sel ? labelOf(sel) : ''
      applyFilter()
    }
    input.setAttribute('aria-expanded', 'false')
    setActive(null)
    positioning?.destroy()
    positioning = null
    popup.hidePopover()
  }

  const selectOption = (option: HTMLElement) => {
    if (isDisabled(option)) return
    const nextValue = option.getAttribute('data-y2-value') ?? ''
    const changed = nextValue !== valueOf()
    for (const other of options_()) other.setAttribute('aria-selected', other === option ? 'true' : 'false')
    input.value = labelOf(option)
    applyFilter()
    if (formInput) formInput.value = nextValue
    close(false)
    if (changed) {
      input.dispatchEvent(new CustomEvent<ComboboxChangeDetail>('y2:combobox-change', { bubbles: true, detail: { value: nextValue } }))
    }
  }

  const lifecycle = createControllerLifecycle(input, 'combobox', () => {
    close(false)
    input.removeAttribute('aria-expanded')
    input.removeAttribute('aria-activedescendant')
    for (const property of ['left', 'top', '--available-height', '--anchor-width', '--transform-origin']) {
      popup.style.removeProperty(property)
    }
    popup.removeAttribute('data-y2-side')
    popup.removeAttribute('data-align')
    if (popup.getAttribute('style') === '') popup.removeAttribute('style')
    if (createdInput) {
      createdInput.remove()
      createdInput = null
    }
  })

  // form participation
  let createdInput: HTMLInputElement | null = null
  const container = (input.closest('.y2-combobox') as HTMLElement | null) ?? input.parentElement
  let formInput: HTMLInputElement | null = container?.querySelector<HTMLInputElement>('input.y2-__combobox-input, input[type="hidden"]') ?? null
  const resolvedName = (typeof name === 'string' ? name : null) ?? input.getAttribute('name') ?? formInput?.getAttribute('name') ?? ''
  const resolvedRequired = required === true || input.hasAttribute('required') || input.getAttribute('aria-required') === 'true' || formInput?.hasAttribute('required') === true
  const resolvedDisabled = input.disabled || formInput?.disabled === true
  const created = formInput === null && (resolvedName !== '' || resolvedRequired || resolvedDisabled)
  if (created) {
    formInput = document.createElement('input')
    formInput.type = 'hidden'
    formInput.className = 'y2-__combobox-input'
    input.insertAdjacentElement('afterend', formInput)
    createdInput = formInput
  }
  if (formInput) {
    if (resolvedName !== '' || formInput.hasAttribute('name')) formInput.name = resolvedName || formInput.name
    const initialValue = valueOf() ?? formInput.getAttribute('value') ?? formInput.value ?? ''
    if (!formInput.hasAttribute('value')) formInput.setAttribute('value', initialValue)
    formInput.value = formInput.getAttribute('value') ?? initialValue
    if (resolvedRequired) formInput.setAttribute('required', '')
    else if (created) formInput.removeAttribute('required')
    formInput.disabled = resolvedDisabled
  }
  const form = (formInput?.form ?? input.closest('form')) as HTMLFormElement | null
  if (form && formInput) {
    const initialSelected = selectedOption()
    const initialLabel = initialSelected ? labelOf(initialSelected) : ''
    const initialVal = valueOf()
    lifecycle.listen(form, 'reset', () => {
      for (const option of options_()) {
        const sel = option === initialSelected
        option.setAttribute('aria-selected', sel ? 'true' : 'false')
      }
      input.value = initialLabel
      if (formInput) formInput.value = initialVal ?? ''
      applyFilter()
    })
  }

  // listeners
  lifecycle.listen(input, 'input', () => {
    if (!isOpen()) open()
    else applyFilter()
    // reset active to first visible
    const first = visibleOptions()[0] ?? null
    // keep selected if still visible? activedescendant typically resets on filter
    moveActive(first)
  })

  lifecycle.listen(input, 'keydown', ((event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey) return
    const key = event.key
    if (key === 'Escape') {
      event.preventDefault()
      close(true)
      return
    }
    if (key === 'Tab') {
      close(false)
      return
    }
    if (key === 'Enter') {
      const active = activeId() ? options_().find(o => o.id === activeId()) : null
      if (active && isOpen()) {
        event.preventDefault()
        selectOption(active)
      }
      return
    }
    if (key === 'ArrowDown') {
      event.preventDefault()
      const wasOpen = isOpen()
      if (!wasOpen) open()
      if (wasOpen) {
        const visible = visibleOptions()
        if (visible.length === 0) return
        const currentIdx = visible.findIndex(o => o.id === activeId())
        const next = currentIdx < 0 ? visible[0] : visible[(currentIdx + 1) % visible.length]
        moveActive(next)
      }
      return
    }
    if (key === 'ArrowUp') {
      event.preventDefault()
      const wasOpen = isOpen()
      if (!wasOpen) open()
      if (wasOpen) {
        const visible = visibleOptions()
        if (visible.length === 0) return
        const currentIdx = visible.findIndex(o => o.id === activeId())
        const next = currentIdx <= 0 ? visible[visible.length - 1] : visible[currentIdx - 1]
        moveActive(next)
      }
      return
    }
    if (key === 'Home') {
      if (isOpen()) {
        event.preventDefault()
        const visible = visibleOptions()
        if (visible.length) moveActive(visible[0])
      }
      return
    }
    if (key === 'End') {
      if (isOpen()) {
        event.preventDefault()
        const visible = visibleOptions()
        if (visible.length) moveActive(visible[visible.length - 1])
      }
      return
    }
  }) as EventListener)

  lifecycle.listen(popup, 'click', (event) => {
    const option = isElement(window, event.target) ? event.target.closest<HTMLElement>('[role="option"]') : null
    if (option !== null) selectOption(option)
  })

  lifecycle.listen(document, 'pointerdown', ((event: Event) => {
    if (!isOpen()) return
    const target = event.target
    if (!isNode(window, target) || popup.contains(target) || input.contains(target)) return
    event.preventDefault()
    close(false)
  }) as EventListener, { capture: true })

  lifecycle.listen(popup, 'toggle', ((event: Event) => {
    if ((event as ToggleEvent).newState === 'open') {
      input.setAttribute('aria-expanded', 'true')
      positioning ??= positionPopup(input, popup, { placement, sideOffset })
      positioning.update()
    } else {
      input.setAttribute('aria-expanded', 'false')
      setActive(null)
      positioning?.destroy()
      positioning = null
    }
  }) as EventListener)

  // init
  input.setAttribute('role', 'combobox')
  input.setAttribute('aria-expanded', 'false')
  input.setAttribute('aria-autocomplete', 'list')
  if (!input.hasAttribute('aria-controls')) input.setAttribute('aria-controls', listboxId ?? '')
  applyFilter()
  const sel = selectedOption()
  if (sel) input.value = labelOf(sel)

  return {
    get value() {
      lifecycle.assertLive()
      return valueOf()
    },
    destroy: lifecycle.destroy,
  }
}