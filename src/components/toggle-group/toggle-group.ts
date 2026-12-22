import { createControllerLifecycle } from '../../controller-lifecycle/controller-lifecycle.js'
import { controllerRealm } from '../../realm/realm.js'
import { YesteryearError } from '../../yesteryear-error/yesteryear-error.js'

/** The `detail` of the `y2:toggle-group-change` event. */
export interface ToggleGroupChangeDetail {
  /** The values of the pressed toggles after the change, in the order of the markup. */
  readonly value: string[]
}

declare global {
  interface GlobalEventHandlersEventMap {
    'y2:toggle-group-change': CustomEvent<ToggleGroupChangeDetail>
  }
}

export interface ToggleGroupOptions {
  /** Default `false`. With `true`, several toggles of the group can be pressed at once. */
  multiple?: boolean
}

/** Controls one toggle group. `createToggleGroup` returns it. */
export interface ToggleGroupHandle {
  /** The values of the pressed toggles, in the order of the markup. */
  readonly value: string[]
  /**
   * Removes the listeners, the mark, and the `tabindex` and `disabled` attributes the controller
   * added. `aria-pressed` keeps its value. A second call does nothing.
   */
  destroy(): void
}

/**
 * Makes the toggles of a group — the `<button class="y2-button y2-toggle">` elements with
 * `aria-pressed="true"` or `aria-pressed="false"` and a non-empty `value` inside an element with
 * `role="group"` — share one value. In single selection, pressing one releases the others; with
 * `multiple`, each toggle keeps its own state. The controller owns the toggles' `aria-pressed`,
 * their roving `tabindex` — one tab stop, which follows focus, as Base UI renders it today — and,
 * on a group with `aria-disabled="true"`, the `disabled` of its toggles. Arrows move focus to the
 * next or previous non-disabled toggle and wrap around, Home and End move it to the first and last,
 * and Tab enters and leaves the group at the one tab stop. Each click that changes the value writes
 * `aria-pressed` and then dispatches `y2:toggle-group-change` on the group. The event bubbles, is
 * not cancelable and is not composed. A disabled toggle receives no click.
 *
 * The group may be in any same-origin document or shadow root. Another realm raises
 * `invalid-markup` `yesteryear/unsupported-realm` (D-42). The toggles are read once: after
 * creation, add or remove a toggle, or change its value, pressed state or disabled state, by
 * `destroy()` and a new `createToggleGroup` call.
 *
 * Raises a `YesteryearError` and leaves the group as it was:
 *
 * - `invalid-markup` `toggle-group/not-a-group`: `root` has no `role="group"`.
 * - `invalid-markup` `toggle-group/without-toggle`: `root` holds no button with the `y2-toggle`
 *   class.
 * - `invalid-markup` `toggle-group/invalid-pressed`: a toggle's `aria-pressed` is missing, or is
 *   neither `true` nor `false`.
 * - `invalid-markup` `toggle-group/invalid-value`: a toggle has no non-empty `value`.
 * - `invalid-argument` `toggle-group/invalid-option`: `options` is not an object, or `multiple` is
 *   not a boolean.
 * - `invalid-state` `toggle-group/already-enhanced`: `root` already has a toggle-group controller.
 *
 * After `destroy()`, `value` raises `invalid-state` `toggle-group/destroyed`.
 */
export function createToggleGroup(root: Element, options: ToggleGroupOptions = {}): ToggleGroupHandle {
  if ((root as Element | null | undefined)?.getAttribute('role') !== 'group') {
    throw new YesteryearError('invalid-markup', 'toggle-group/not-a-group', 'createToggleGroup needs an element with role="group".')
  }
  controllerRealm(root)
  if (typeof options !== 'object' || options === null) {
    throw new YesteryearError('invalid-argument', 'toggle-group/invalid-option', 'The options of createToggleGroup must be an object.')
  }
  const { multiple = false } = options
  if (typeof multiple !== 'boolean') {
    throw new YesteryearError('invalid-argument', 'toggle-group/invalid-option', 'multiple must be a boolean.')
  }
  const toggles = [...root.querySelectorAll('button')].filter(isToggle)
  if (toggles.length === 0) {
    throw new YesteryearError('invalid-markup', 'toggle-group/without-toggle', 'A toggle group needs a <button> with the y2-toggle class.')
  }
  for (const toggle of toggles) {
    const pressed = toggle.getAttribute('aria-pressed')
    if (pressed !== 'true' && pressed !== 'false') {
      throw new YesteryearError('invalid-markup', 'toggle-group/invalid-pressed', 'A toggle of the group needs aria-pressed="true" or aria-pressed="false".')
    }
    if (!toggle.getAttribute('value')) {
      throw new YesteryearError('invalid-markup', 'toggle-group/invalid-value', 'A toggle of the group needs a non-empty value attribute.')
    }
  }
  const disabled = new Set<HTMLButtonElement>()
  const lifecycle = createControllerLifecycle(root, 'toggle-group', () => {
    for (const toggle of toggles) toggle.removeAttribute('tabindex')
    for (const toggle of disabled) toggle.removeAttribute('disabled')
  })

  // One roving tab stop, on the first toggle even when another one is pressed. It follows focus, so
  // a click that focuses a toggle moves it too, as Base UI's items do.
  const setTabStop = (focused: HTMLButtonElement) => {
    for (const toggle of toggles) toggle.setAttribute('tabindex', toggle === focused ? '0' : '-1')
  }
  setTabStop(toggles[0])

  // The disabled group of the legacy component: one aria-disabled="true" on the group disables
  // every toggle, as Base UI does. Destroy removes only the disabled the controller added.
  if (root.getAttribute('aria-disabled') === 'true') {
    for (const toggle of toggles) {
      if (!toggle.hasAttribute('disabled')) {
        toggle.setAttribute('disabled', '')
        disabled.add(toggle)
      }
    }
  }

  const value = () =>
    toggles.filter(toggle => toggle.getAttribute('aria-pressed') === 'true').map(toggle => toggle.getAttribute('value') ?? '')
  const isDisabled = (toggle: HTMLButtonElement) => toggle.hasAttribute('disabled')
  // The nearest non-disabled toggle in `step` direction, wrapping around, or null when none is
  // focusable. A disabled toggle cannot take focus.
  const neighbor = (from: number, step: number): HTMLButtonElement | null => {
    for (let distance = 1; distance <= toggles.length; distance += 1) {
      const toggle = toggles[(((from + step * distance) % toggles.length) + toggles.length) % toggles.length]
      if (!isDisabled(toggle)) return toggle
    }
    return null
  }
  // The first or last non-disabled toggle, for Home and End.
  const end = (fromEnd: boolean): HTMLButtonElement | null => {
    const ordered = fromEnd ? [...toggles].reverse() : toggles
    return ordered.find(toggle => !isDisabled(toggle)) ?? null
  }

  const onPress = (toggle: HTMLButtonElement) => {
    const pressed = toggle.getAttribute('aria-pressed') !== 'true'
    toggle.setAttribute('aria-pressed', String(pressed))
    if (!multiple) {
      for (const other of toggles) {
        if (other !== toggle) other.setAttribute('aria-pressed', 'false')
      }
    }
    root.dispatchEvent(new CustomEvent<ToggleGroupChangeDetail>('y2:toggle-group-change', { bubbles: true, detail: { value: value() } }))
  }
  const onKeydown = (toggle: HTMLButtonElement) => (event: KeyboardEvent) => {
    // The group's orientation decides which arrows move, as Base UI moves in its orientation.
    const vertical = root.getAttribute('aria-orientation') === 'vertical'
    const forward = vertical ? 'ArrowDown' : 'ArrowRight'
    const backward = vertical ? 'ArrowUp' : 'ArrowLeft'
    const next =
      event.key === forward ? neighbor(toggles.indexOf(toggle), 1)
      : event.key === backward ? neighbor(toggles.indexOf(toggle), -1)
      : event.key === 'Home' ? end(false)
      : event.key === 'End' ? end(true)
      : null
    if (next === null || next === toggle) return
    event.preventDefault()
    next.focus()
  }

  for (const toggle of toggles) {
    toggle.addEventListener('click', () => onPress(toggle), { signal: lifecycle.signal })
    toggle.addEventListener('focus', () => setTabStop(toggle), { signal: lifecycle.signal })
    toggle.addEventListener('keydown', onKeydown(toggle), { signal: lifecycle.signal })
  }

  return {
    get value() {
      lifecycle.assertLive()
      return value()
    },
    destroy: lifecycle.destroy,
  }
}

// The group's toggles carry the `y2-toggle` class, as the stylesheet's rules for a toggle do.
// Another `<button>` inside the group is no toggle of it.
function isToggle(button: Element): button is HTMLButtonElement {
  return (button.getAttribute('class') ?? '').split(/\s+/).includes('y2-toggle')
}
