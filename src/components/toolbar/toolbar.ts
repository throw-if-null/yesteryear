import { createControllerLifecycle } from '../../controller-lifecycle/controller-lifecycle.js'
import { controllerRealm } from '../../realm/realm.js'
import { YesteryearError } from '../../yesteryear-error/yesteryear-error.js'

/** Controls one toolbar. `createToolbar` returns it. */
export interface ToolbarHandle {
  /**
   * Removes the listeners and the `tabindex` attributes the controller added. A second call does
   * nothing.
   */
  destroy(): void
}

export interface ToolbarOptions {
  // The orientation is read from the root's `aria-orientation` (default `horizontal`); no option
  // changes it. The index signature keeps this an object type rather than an empty one.
  [key: string]: unknown
}

/**
 * Makes the `<button>` elements inside an element with `role="toolbar"` share one roving tab stop.
 * Arrow keys move focus between the navigable items and wrap around, Home and End jump to the
 * first and last navigable item, and the tab stop follows focus. An item with
 * `aria-disabled="true"` is navigable — it can hold the tab stop — and activating it does nothing;
 * an item with a native `disabled` attribute is not, because a disabled button cannot receive DOM
 * focus: the arrows, Home and End skip it, and it never holds the tab stop. The controller owns
 * the items' `tabindex` only; their own state, such as a toggle's `aria-pressed`, stays theirs. It
 * composes with the other controllers on the same button.
 *
 * The toolbar may be in any same-origin document or shadow root; another realm raises
 * `invalid-markup` `yesteryear/unsupported-realm` (D-42). The items are read once: after
 * creation, add or remove a button, or change its disabled state, by `destroy()` and a new
 * `createToolbar` call.
 *
 * Raises a `YesteryearError` and leaves the toolbar as it was:
 *
 * - `invalid-markup` `toolbar/not-a-toolbar`: `root` has no `role="toolbar"`.
 * - `invalid-markup` `toolbar/without-item`: `root` holds no `<button>`.
 * - `invalid-argument` `toolbar/invalid-option`: `options` is not an object.
 * - `invalid-state` `toolbar/already-enhanced`: `root` already has a toolbar controller.
 *
 * After `destroy()`, the handle raises `invalid-state` `toolbar/destroyed` for every other method.
 */
export function createToolbar(root: Element, options: ToolbarOptions = {}): ToolbarHandle {
  if ((root as Element | null | undefined)?.getAttribute?.('role') !== 'toolbar') {
    throw new YesteryearError('invalid-markup', 'toolbar/not-a-toolbar', 'createToolbar needs an element with role="toolbar".')
  }
  controllerRealm(root)
  if (typeof options !== 'object' || options === null) {
    throw new YesteryearError('invalid-argument', 'toolbar/invalid-option', 'The options of createToolbar must be an object.')
  }

  const items = [...(root as Element).querySelectorAll('button')]
  if (items.length === 0) {
    throw new YesteryearError('invalid-markup', 'toolbar/without-item', 'A toolbar needs at least one <button>.')
  }

  const isNativeDisabled = (item: Element) => item.hasAttribute('disabled')
  const isAriaDisabled = (item: Element) => item.getAttribute('aria-disabled') === 'true'
  const isVertical = () => root.getAttribute('aria-orientation') === 'vertical' || root.getAttribute('data-orientation') === 'vertical'

  const lifecycle = createControllerLifecycle(root, 'toolbar', () => {
    for (const item of items) item.removeAttribute('tabindex')
  })

  const setTabStop = (focused: Element) => {
    for (const item of items) item.setAttribute('tabindex', item === focused ? '0' : '-1')
  }

  // One roving tab stop: the first navigable item — a native disabled attribute bars an item from
  // it, an aria-disabled one does not — or the first item when every item has one, which the
  // browser then focuses none of.
  const firstFocusable = items.findIndex(item => !isNativeDisabled(item))
  setTabStop(items[firstFocusable === -1 ? 0 : firstFocusable])

  // An aria-disabled item stays focusable but does not activate. A native disabled one needs no
  // guard: the browser fires no click and no key activation on it.
  for (const item of items) {
    if (!isAriaDisabled(item) || isNativeDisabled(item)) continue
    item.addEventListener('click', event => {
      event.preventDefault()
      event.stopPropagation()
    }, { capture: true, signal: lifecycle.signal })
    item.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        event.stopPropagation()
      }
    }, { capture: true, signal: lifecycle.signal })
  }

  // The roving focus never lands on a native disabled item: the arrows step over it, around the
  // wrap, and Home and End go to the first and last item that lacks the attribute.
  const firstNavigable = items.find(item => !isNativeDisabled(item)) ?? items[0]
  const lastNavigable = items.findLast(item => !isNativeDisabled(item)) ?? items[items.length - 1]
  const step = (from: number, delta: 1 | -1): Element | null => {
    for (let move = 1; move <= items.length; move += 1) {
      const candidate = items[(from + delta * move + items.length * move) % items.length]
      if (!isNativeDisabled(candidate)) return candidate
    }
    return null
  }

  const onKeydown = (item: Element) => (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const index = items.indexOf(item as HTMLButtonElement)
    const forward = isVertical() ? 'ArrowDown' : 'ArrowRight'
    const backward = isVertical() ? 'ArrowUp' : 'ArrowLeft'
    let next: Element | null = null
    if (event.key === forward) next = step(index, 1)
    else if (event.key === backward) next = step(index, -1)
    else if (event.key === 'Home') next = firstNavigable
    else if (event.key === 'End') next = lastNavigable
    if (next === null || next === item) return
    event.preventDefault()
    ;(next as HTMLElement).focus()
  }

  for (const item of items) {
    item.addEventListener('focus', () => setTabStop(item), { signal: lifecycle.signal })
    item.addEventListener('keydown', onKeydown(item) as EventListener, { signal: lifecycle.signal })
  }

  return {
    destroy: lifecycle.destroy,
  }
}