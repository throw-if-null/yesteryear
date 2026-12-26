import { createControllerLifecycle } from '../../controller-lifecycle/controller-lifecycle.js'
import { controllerRealm } from '../../realm/realm.js'
import { activeElementOf, isElement, isNode } from '../../realm/realm-dom.js'
import { YesteryearError } from '../../yesteryear-error/yesteryear-error.js'
import { positionPopup } from '../../positioning/positioning.js'
import type { PopupPlacement, PopupPosition } from '../../positioning/positioning.js'

/** The `placement` option of `createSelect`, from the positioning crosscut's placements. */
export type SelectPlacement = PopupPlacement

export interface SelectOptions {
  /**
   * Where the listbox opens against the trigger: one of the six vertical placements of the
   * positioning crosscut ([DECISIONS.md](../../docs/decisions/D-28-popup-positioning-local-module.md)
   * D-28). Default `'bottom-start'`, which is the legacy `side="bottom"` `align="start"`.
   */
  placement?: SelectPlacement
  /** Distance between the trigger and the listbox, in px, `0` or more. Default `6`. */
  sideOffset?: number
  /** The name the custom select submits its value under. Default: the trigger's `name` attribute. */
  name?: string
  /** Whether the select is required in its form. Default: the trigger's `required` attribute. */
  required?: boolean
}

/** The `detail` of the `y2:select-change` event (D-24). */
export interface SelectChangeDetail {
  /** The `data-y2-value` of the selected option after the change. */
  readonly value: string
}

declare global {
  interface GlobalEventHandlersEventMap {
    'y2:select-change': CustomEvent<SelectChangeDetail>
  }
}

/** Controls one select. `createSelect` returns it. */
export interface SelectHandle {
  /**
   * The `data-y2-value` of the selected option, or `null` while no option is selected (the
   * placeholder state).
   */
  readonly value: string | null
  /**
   * Removes the listeners, the mark, the `aria-expanded` the controller added, the roving
   * `tabindex` it wrote on the options, and the positioning's listeners and writes on the popup.
   * `aria-selected` and the value span's label keep their values. A second call does nothing.
   */
  destroy(): void
}

const PLACEMENTS = ['bottom', 'bottom-start', 'bottom-end', 'top', 'top-start', 'top-end'] as const

/**
 * Makes a `<button role="combobox" aria-haspopup="listbox">` whose `popovertarget` names a
 * `<div popover class="y2-select-popup">` open and control that select's listbox. The popup is a
 * popover: the browser carries it in the top layer and dismisses it on an outside press and on a
 * close request. The controller adds what the browsers do not: the trigger's `aria-expanded`, the
 * roving `tabindex` of the options (D-13), positioning while the listbox is open, the APG
 * select-only keyboard behavior, the label of the selected option in the trigger's
 * `.y2-select-value`, and the selection itself.
 *
 * The trigger's `aria-haspopup="listbox"`, the popup's `popovertarget` link, and every part inside
 * the popup are consumer markup: the popup is a `<div popover class="y2-chrome y2-select-popup"
 * tabindex="-1">` holding a `<div class="y2-select-list" role="listbox">` whose options are
 * `<div class="y2-select-item" role="option" aria-selected data-y2-value>`. An option's value is its
 * non-empty `data-y2-value`; its label is its text, which is also its accessible name. An optional
 * `<span class="y2-select-indicator">` inside an option shows only while the option is selected.
 * An option that must not be chosen carries `aria-disabled="true"`. The trigger may hold a
 * `<span class="y2-select-value">`: the controller keeps its text at the selected option's label,
 * which is how the trigger shows the label and not the raw value; a trigger whose content shows
 * the value itself, such as a color swatch, carries no value span and no chevron.
 *
 * The controller owns the trigger's `aria-expanded`, the options' roving `tabindex` — the selected
 * option is the one tab stop — and, through the positioning crosscut, `left`, `top`,
 * `--available-height`, `--anchor-width`, `--transform-origin`, `data-y2-side` and `data-align` on
 * the popup. The initial value comes from the markup: the option whose `aria-selected="true"` is
 * selected, and the trigger shows its label. The placeholder state is the absence of a selected
 * option, which the stylesheet matches with `:has()` over `aria-selected` (D-13); opening then
 * puts the focus on the popup, as the legacy markup does, and `value` is `null`.
 *
 * Each selection that changes the value writes `aria-selected`, moves the tab stop, writes the
 * label into the value span, closes the listbox and dispatches
 * `y2:select-change` on the trigger — the component root — with the value in `detail`, after the
 * state is applied (D-24). The event bubbles, is not cancelable and is not composed. Selecting the
 * selected option applies no new state and dispatches nothing. The controller dispatches no
 * further `y2:` event: the platform has an event for every other transition (`click` on the
 * trigger and on an option, `toggle` on the popup).
 *
 * Keys on the trigger: Enter, Space and a click open through the button's native activation, with
 * focus on the selected option or on the popup; the controller handles ArrowDown and ArrowUp, with
 * or without Alt, which open the same way. Keys in the popup: ArrowDown and ArrowUp wrap, Home and
 * End jump, a typed letter moves to the next option whose text starts with it, hovering an option
 * focuses it, Enter and Space select the focused option, Escape closes the listbox without
 * changing the value and cancels the `keydown`, and Tab closes the listbox and lets focus move on.
 * When a popup closes while the focus is inside it, the browser returns the focus to the trigger;
 * the controller adds no focus return. `aria-disabled="true"` options take the highlight like the
 * others, as the legacy markup does, but Enter, Space and a click select nothing on them.
 *
 * The trigger may be in any same-origin document or shadow root: the controller listens on that
 * document and reads its active element, and the listbox is positioned in that window. Another
 * realm raises `invalid-markup` `yesteryear/unsupported-realm` (D-42). The options are read once:
 * after creation, change them, their labels, their selected values or their disabled state by
 * `destroy()` and a new `createSelect` call.
 *
 * Raises a `YesteryearError` before it changes anything:
 *
 * - `invalid-markup` `select/not-a-button`: `trigger` is not a `<button>`.
 * - `invalid-argument` `select/invalid-option`: `options` is not an object, `placement` is not one
 *   of the six placements, or `sideOffset` is not a number of px `0` or more.
 * - `invalid-state` `select/already-enhanced`: the trigger already has a select controller.
 * - `invalid-markup` `select/not-a-trigger`: `aria-haspopup` is missing or is not `listbox`.
 * - `invalid-markup` `select/no-listbox`: the trigger has no `popovertarget`, its target is
 *   missing, or the target has no `popover` attribute or holds no `role="listbox"`.
 * - `invalid-markup` `select/without-option`: the listbox holds no `role="option"`.
 * - `invalid-markup` `select/invalid-value`: an option has no non-empty `data-y2-value`.
 * - `invalid-markup` `select/duplicate-value`: two options share a `data-y2-value`.
 * - `invalid-markup` `select/invalid-selected`: an option's `aria-selected` is missing or is
 *   neither `true` nor `false`, or more than one option has `aria-selected="true"`.
 *
 * After `destroy()`, `value` raises `invalid-state` `select/destroyed`.
 */
export function createSelect(trigger: HTMLButtonElement, options: SelectOptions = {}): SelectHandle {
  // The type tag rather than instanceof, so that a trigger from another window passes too.
  if (Object.prototype.toString.call(trigger) !== '[object HTMLButtonElement]') {
    throw new YesteryearError('invalid-markup', 'select/not-a-button', 'createSelect needs a <button> element as the trigger.')
  }
  const { document, window } = controllerRealm(trigger)
  if (typeof options !== 'object' || options === null) {
    throw new YesteryearError('invalid-argument', 'select/invalid-option', 'The options of createSelect must be an object.')
  }
  const { placement = 'bottom-start', sideOffset = 6, name, required } = options
  if (name !== undefined && typeof name !== 'string') {
    throw new YesteryearError('invalid-argument', 'select/invalid-option', 'name must be a string.')
  }
  if (required !== undefined && typeof required !== 'boolean') {
    throw new YesteryearError('invalid-argument', 'select/invalid-option', 'required must be a boolean.')
  }
  if (!PLACEMENTS.includes(placement)) {
    throw new YesteryearError('invalid-argument', 'select/invalid-option', `placement is ${JSON.stringify(placement)}; use one of ${PLACEMENTS.join(', ')}.`)
  }
  if (typeof sideOffset !== 'number' || !Number.isFinite(sideOffset) || sideOffset < 0) {
    throw new YesteryearError('invalid-argument', 'select/invalid-option', 'sideOffset must be a number of px, 0 or more.')
  }
  if (trigger.getAttribute('aria-haspopup') !== 'listbox') {
    throw new YesteryearError('invalid-markup', 'select/not-a-trigger', 'A select trigger needs aria-haspopup="listbox".')
  }
  const popupId = trigger.getAttribute('popovertarget')
  const rootNode = trigger.getRootNode()
  // A document and a shadow root have getElementById; a detached tree the consumer fills before
  // inserting has only querySelector.
  const popup: HTMLElement | null = popupId
    ? ('getElementById' in rootNode
        ? (rootNode as Document | ShadowRoot).getElementById(popupId)
        : (rootNode as ParentNode).querySelector(`#${CSS.escape(popupId)}`)) as HTMLElement | null
    : null
  if (popup === null || !popup.hasAttribute('popover')) {
    throw new YesteryearError('invalid-markup', 'select/no-listbox', `No <div popover> with id "${popupId ?? ''}" sits where the trigger's popovertarget points.`)
  }
  const list = popup.querySelector('[role="listbox"]')
  if (list === null) {
    throw new YesteryearError('invalid-markup', 'select/no-listbox', `The popup "${popupId}" holds no role="listbox".`)
  }
  const options_ = [...list.querySelectorAll<HTMLElement>('[role="option"]')]
  if (options_.length === 0) {
    throw new YesteryearError('invalid-markup', 'select/without-option', 'The listbox of a select needs at least one [role="option"].')
  }
  const values = new Set<string>()
  for (const option of options_) {
    if (!option.getAttribute('data-y2-value')) {
      throw new YesteryearError('invalid-markup', 'select/invalid-value', 'An option of a select needs a non-empty data-y2-value attribute.')
    }
    if (values.has(option.getAttribute('data-y2-value') ?? '')) {
      throw new YesteryearError('invalid-markup', 'select/duplicate-value', `Two options share the data-y2-value "${option.getAttribute('data-y2-value')}".`)
    }
    values.add(option.getAttribute('data-y2-value') ?? '')
    const selected = option.getAttribute('aria-selected')
    if (selected !== 'true' && selected !== 'false') {
      throw new YesteryearError('invalid-markup', 'select/invalid-selected', 'An option of a select needs aria-selected="true" or aria-selected="false".')
    }
  }
  const selectedOptions = options_.filter(option => option.getAttribute('aria-selected') === 'true')
  if (selectedOptions.length > 1) {
    throw new YesteryearError('invalid-markup', 'select/invalid-selected', 'Only one option of a select may have aria-selected="true".')
  }

  // The listeners a controller holds only while its listbox is open (D-08).
  let positioning: PopupPosition | null = null
  // A hidden input the controller creates for form participation, if it created one.
  let createdInput: HTMLInputElement | null = null
  // A press on the trigger closes an open listbox, and the click that follows the press must not
  // reopen it.
  const addedExpanded = !trigger.hasAttribute('aria-expanded')

  const isOpen = () => popup.matches(':popover-open')
  const isDisabled = (option: HTMLElement) => option.getAttribute('aria-disabled') === 'true'
  const isTriggerDisabled = () => trigger.disabled || trigger.getAttribute('aria-disabled') === 'true'
  const selectedOption = () => options_.find(option => option.getAttribute('aria-selected') === 'true') ?? null
  // An option's label is its text, which is also its accessible name.
  const labelOf = (option: HTMLElement) => (option.textContent ?? '').trim()

  const onPointerDown = (event: Event) => {
    if (!isOpen()) return
    const target = event.target
    if (!isNode(window, target) || popup.contains(target) || trigger.contains(target)) return
    event.preventDefault()
    close()
  }
  const onMouseOver = (event: Event) => {
    const option = isElement(window, event.target) ? event.target.closest<HTMLElement>('[role="option"]') : null
    if (option !== null) option.focus()
  }
  let openListenersActive = false
  const listenWhileOpen = () => {
    if (openListenersActive) return
    // An outside press closes the listbox through this listener rather than the browser's light
    // dismissal alone: the controller closes first, and cancelling the press keeps its focus and
    // selection from moving off the trigger, which the legacy select returns to. The press's click
    // still reaches the element outside. A press on the trigger is left to the native popover
    // relationship, which toggles the listbox on the click.
    lifecycle.listen(document, 'pointerdown', onPointerDown as EventListener, { capture: true })
    // Hovering an option focuses it, so that the highlight the CSS styles with `:focus` follows
    // the pointer as it does in the legacy select.
    lifecycle.listen(popup, 'mouseover', onMouseOver as EventListener)
    openListenersActive = true
  }
  const unlistenWhileOpen = () => {
    if (!openListenersActive) return
    document.removeEventListener('pointerdown', onPointerDown as EventListener, { capture: true })
    popup.removeEventListener('mouseover', onMouseOver as EventListener)
    openListenersActive = false
  }

  const open = () => {
    if (isOpen()) return
    if (isTriggerDisabled()) return
    // The native algorithm: the toggle listener below applies the state, positioning and
    // listeners, and the focus lands with the open state in this same task.
    popup.showPopover()
    trigger.setAttribute('aria-expanded', 'true')
    positioning ??= positionPopup(trigger, popup, { placement, sideOffset })
    listenWhileOpen()
    const option = selectedOption()
    if (option) option.focus()
    else popup.focus()
  }

  // The close writes the trigger state and stops the open-popup listeners. It returns no focus:
  // the browser's hide-popover algorithm returns the focus to the element that had it before the
  // popup opened, which is the trigger, in every browser at the support floor (D-08: the native
  // mechanism comes first).
  const close = () => {
    if (!isOpen()) return
    trigger.setAttribute('aria-expanded', 'false')
    unlistenWhileOpen()
    positioning?.destroy()
    positioning = null
    popup.hidePopover()
  }

  const lifecycle = createControllerLifecycle(trigger, 'select', () => {
    close()
    if (addedExpanded) trigger.removeAttribute('aria-expanded')
    for (const option of options_) option.removeAttribute('tabindex')
    // The positioning writes stay while the listbox is open or leaving; destroy() is the last
    // moment they may go.
    for (const property of ['left', 'top', '--available-height', '--anchor-width', '--transform-origin']) {
      popup.style.removeProperty(property)
    }
    popup.removeAttribute('data-y2-side')
    popup.removeAttribute('data-align')
    // removeProperty leaves an empty style attribute, which the browser serializes as style="".
    if (popup.getAttribute('style') === '') popup.removeAttribute('style')
    if (createdInput) {
      createdInput.remove()
      createdInput = null
    }
  })

  const valueOf = () => selectedOption()?.getAttribute('data-y2-value') ?? null

  // Form participation: a hidden native input carries the selected value under `name`, so that
  // the custom select submits like a form control. The controller creates it when a name (or
  // required/disabled) is given and none is present; a consumer-supplied one is reused.
  const initialSelectedOption = selectedOptions[0] ?? null
  const initialLabel = initialSelectedOption ? labelOf(initialSelectedOption) : (trigger.querySelector<HTMLElement>('.y2-select-value')?.textContent?.trim() ?? '')
  const root = (trigger.closest('.y2-select-root') as HTMLElement | null) ?? trigger.parentElement
  let formInput: HTMLInputElement | null = root?.querySelector<HTMLInputElement>('input.y2-__select-input, input[aria-hidden="true"]') ?? null
  const resolvedName = (typeof name === 'string' ? name : null) ?? trigger.getAttribute('name') ?? formInput?.getAttribute('name') ?? ''
  const resolvedRequired = required === true
    || trigger.hasAttribute('required')
    || trigger.getAttribute('aria-required') === 'true'
    || formInput?.hasAttribute('required') === true
  const resolvedDisabled = isTriggerDisabled() || formInput?.disabled === true
  const created = formInput === null && (resolvedName !== '' || resolvedRequired || resolvedDisabled)
  if (created) {
    formInput = document.createElement('input')
    formInput.type = 'text'
    formInput.className = 'y2-__select-input'
    trigger.insertAdjacentElement('afterend', formInput)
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
    formInput.setAttribute('aria-hidden', 'true')
    formInput.setAttribute('tabindex', '-1')
    if (!formInput.classList.contains('y2-__select-input')) formInput.classList.add('y2-__select-input')

    const form = formInput.form ?? trigger.closest('form')
    if (form) {
      lifecycle.listen(form, 'reset', () => {
        for (const option of options_) {
          option.setAttribute('aria-selected', option === initialSelectedOption ? 'true' : 'false')
          option.setAttribute('tabindex', option === initialSelectedOption ? '0' : '-1')
        }
        const valueSpan = trigger.querySelector<HTMLElement>('.y2-select-value')
        if (valueSpan && initialSelectedOption) valueSpan.textContent = initialLabel
        formInput!.value = initialValue
      })
    }
  }

  // Selecting an option applies the value: the markup state first, then the trigger's label, then
  // the close, then the event on the component root (D-01, D-24). A disabled option receives no
  // selection.
  const choose = (option: HTMLElement) => {
    if (isDisabled(option)) return
    const nextValue = option.getAttribute('data-y2-value') ?? ''
    const changed = nextValue !== valueOf()
    for (const other of options_) other.setAttribute('aria-selected', other === option ? 'true' : 'false')
    for (const other of options_) other.setAttribute('tabindex', other === option ? '0' : '-1')
    const valueSpan = trigger.querySelector<HTMLElement>('.y2-select-value')
    if (valueSpan) valueSpan.textContent = labelOf(option)
    if (formInput) formInput.value = nextValue
    close()
    if (changed) {
      trigger.dispatchEvent(new CustomEvent<SelectChangeDetail>('y2:select-change', { bubbles: true, detail: { value: nextValue } }))
    }
  }

  // The click toggles the listbox synchronously: the invoker relationship's own activation is a
  // later task, and the first-frame placement and the open focus must land with the open state
  // (UI-062 evaluated it; the acceptance tests observe it). The relationship stays for the no-JS
  // path; the controller no longer needs a press-swallowing workaround, because a trigger press
  // is no longer closed by the outside-press listener. An aria-disabled trigger must not toggle.
  lifecycle.listen(trigger, 'click', event => {
    event.preventDefault()
    if (isTriggerDisabled()) return
    if (isOpen()) close()
    else open()
  })

  // The trigger's arrow keys are script-handled, so that they work the same for trusted and emulated
  // input. Enter and Space need no handler: the button's native activation fires its click, which
  // opens the listbox, in every browser at the support floor.
  lifecycle.listen(trigger, 'keydown', ((event: KeyboardEvent) => {
    if (isTriggerDisabled()) return
    if (isOpen() || event.ctrlKey || event.metaKey) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      open()
    }
  }) as EventListener)

  lifecycle.listen(popup, 'click', event => {
    const option = isElement(window, event.target) ? event.target.closest<HTMLElement>('[role="option"]') : null
    if (option !== null) choose(option)
  })

  lifecycle.listen(popup, 'keydown', ((event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey) return
    const key = event.key
    if (key === 'Escape') {
      // The Escape close is the browser's close request; cancelling the keydown keeps the rest of
      // the page from reacting to it, and the value stays as it was.
      event.preventDefault()
      close()
      return
    }
    if (key === 'Tab') {
      close()
      return
    }
    if (key === 'Enter' || key === ' ') {
      const option = activeElementOf(document)?.closest<HTMLElement>('[role="option"]') ?? null
      if (option !== null) {
        event.preventDefault()
        choose(option)
      }
      return
    }
    if (event.altKey) return
    if (options_.length === 0) return
    const active = activeElementOf(document)
    const current = active !== null ? options_.indexOf(active as HTMLElement) : -1
    let next: HTMLElement | null = null
    if (key === 'ArrowDown') {
      next = options_[(current + 1) % options_.length]
    } else if (key === 'ArrowUp') {
      next = options_[current <= 0 ? options_.length - 1 : current - 1]
    } else if (key === 'Home') {
      next = options_[0]
    } else if (key === 'End') {
      next = options_[options_.length - 1]
    } else if (key.length === 1 && key !== ' ') {
      const letter = key.toLowerCase()
      for (let step = 1; step <= options_.length; step += 1) {
        const candidate = options_[(current + step) % options_.length]
        if (labelOf(candidate).toLowerCase().startsWith(letter)) {
          next = candidate
          break
        }
      }
    }
    if (next !== null) {
      event.preventDefault()
      next.focus()
    }
  }) as EventListener)

  // Everything runs through this listener, whoever opens or closes the listbox: the controller's
  // own paths close synchronously before it, and it repeats their work idempotently. It is the
  // only path of a close the controller does not initiate, such as a consumer's hidePopover.
  lifecycle.listen(popup, 'toggle', ((event: Event) => {
    if ((event as ToggleEvent).newState === 'open') {
      trigger.setAttribute('aria-expanded', 'true')
      positioning ??= positionPopup(trigger, popup, { placement, sideOffset })
      // The popup's min-width reads --anchor-width, which the positioning writes last, so its
      // first write measures the popup before the min-width applies. A second write measures the
      // grown popup, which is what keeps an end-aligned listbox at the trigger's end.
      positioning.update()
      listenWhileOpen()
    } else {
      trigger.setAttribute('aria-expanded', 'false')
      unlistenWhileOpen()
      positioning?.destroy()
      positioning = null
    }
  }) as EventListener)

  // The roving tab stop of the options: the selected option is it, and while nothing is selected
  // every option stays script-focusable only, as the legacy markup renders it.
  for (const option of options_) {
    option.setAttribute('tabindex', option === selectedOptions[0] ? '0' : '-1')
  }
  const valueSpan = trigger.querySelector<HTMLElement>('.y2-select-value')
  const initial = selectedOptions[0]
  if (valueSpan && initial) valueSpan.textContent = labelOf(initial)
  trigger.setAttribute('aria-expanded', 'false')

  return {
    get value() {
      lifecycle.assertLive()
      return valueOf()
    },
    destroy: lifecycle.destroy,
  }
}
