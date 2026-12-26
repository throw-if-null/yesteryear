import { createControllerLifecycle } from '../../controller-lifecycle/controller-lifecycle.js'
import { controllerRealm } from '../../realm/realm.js'
import { activeElementOf, isElement, isNode } from '../../realm/realm-dom.js'
import { YesteryearError } from '../../yesteryear-error/yesteryear-error.js'
import { positionPopup } from '../../positioning/positioning.js'
import type { PopupPlacement } from '../../positioning/positioning.js'

/** The `placement` option of `createDropdownMenu`, from the positioning crosscut's placements. */
export type DropdownMenuPlacement = PopupPlacement

/** The `detail` of the `y2:dropdown-menu-change` event. */
export interface DropdownMenuChangeDetail {
  /** The `value` of the radio item the controller checked. */
  readonly value: string
}

declare global {
  interface GlobalEventHandlersEventMap {
    'y2:dropdown-menu-change': CustomEvent<DropdownMenuChangeDetail>
  }
}

export interface DropdownMenuOptions {
  /**
   * Where the menu opens against the trigger: one of the six vertical placements of the
   * positioning crosscut ([DECISIONS.md](../../docs/decisions/D-28-popup-positioning-local-module.md)
   * D-28). Default `'bottom-start'`.
   */
  placement?: DropdownMenuPlacement
  /** Distance between the trigger and the menu, in px, `0` or more. Default `6`. */
  sideOffset?: number
  /**
   * Whether activating an item closes the menu. Default `true`, as the legacy menu closes on a
   * selection; `false` keeps the menu open, so that a selection stays visible while the consumer
   * reacts to it or the user dismisses the menu.
   */
  closeOnClick?: boolean
}

export interface DropdownMenuHandle {
  /**
   * The `value` of the checked radio item: of the radio group the controller changed last, and at
   * creation of the first checked item in the markup. `null` when no radio item is checked. A read
   * after `destroy()` raises `invalid-state` `dropdown-menu/destroyed`.
   */
  readonly value: string | null
  /**
   * Closes an open menu and removes everything the controller added: its listeners, the
   * positioning's listeners and writes on the menu, and the trigger's `aria-expanded` if the
   * controller added it. The radio items' `aria-checked` keeps its value. A second call does
   * nothing.
   */
  destroy(): void
}

const PLACEMENTS = ['bottom', 'bottom-start', 'bottom-end', 'top', 'top-start', 'top-end'] as const

const ITEM_SELECTOR = 'button[role="menuitem"], button[role="menuitemradio"]'

/**
 * Makes a `<button aria-haspopup="menu">` whose `popovertarget` names a `<div popover role="menu">`
 * open and control that menu. The menu is a popover: the browser carries it in the top layer and
 * dismisses it on an outside press and on a close request. The controller adds what the browsers do
 * not: the trigger's `aria-expanded`, positioning while the menu is open, the APG keyboard behavior
 * and roving focus (D-13), and close on item activation.
 *
 * The trigger's `aria-haspopup="menu"`, the menu's `popovertarget` link, `role="menu"`,
 * `tabindex="-1"` and every item are consumer markup. An item is a `<button role="menuitem">`; its
 * native `click` is the activation event, and the controller closes the menu after it. A disabled
 * item is a `<button disabled>`: the controller skips it when it moves focus. A radio item is a
 * `<button role="menuitemradio">` with a `value` and an initial `aria-checked`; its checked state is
 * state the controller owns: activating it makes it the only checked item of its group — the item's
 * nearest `role="group"` ancestor inside the menu, or the menu — and the controller dispatches
 * `y2:dropdown-menu-change` on the menu with `detail: { value }`, the checked value, after it
 * applied the state (D-01, D-24). The platform has no event for that state; the item's `click` and
 * the menu's `toggle` stay the platform's events, which the controller does not duplicate. The menu
 * closes on the activation of an item, radio or not, unless `closeOnClick` is `false`. The
 * controller adds `aria-expanded` on the trigger and, through the positioning crosscut, `left`,
 * `top`, `--available-height`, `--anchor-width`, `--transform-origin`, `data-y2-side` and `data-align`
 * on the menu.
 *
 * Keys on the trigger: Enter, Space and a click open the menu through the button's native
 * activation, with focus on the first item; the controller handles ArrowDown, which opens with
 * focus on the first item, and ArrowUp, which opens with focus on the last. Keys in the menu:
 * ArrowDown and ArrowUp wrap, Home and End jump, a typed letter moves to the next item whose text
 * starts with it, disabled items are skipped, hovering an item focuses it, Escape closes the menu
 * and cancels the `keydown`, and Tab closes the menu and lets focus move on.
 *
 * The trigger may be in any same-origin document or shadow root: the controller listens on that
 * document and reads its active element, and the menu is positioned in that window. Another realm
 * raises `invalid-markup` `yesteryear/unsupported-realm` (D-42). The items are queried on every
 * interaction, so they may be added, removed, relabeled or disabled while the menu lives; the
 * checked value is read at creation and kept by the controller after that.
 *
 * Raises a `YesteryearError` before it changes anything:
 *
 * - `invalid-markup` `dropdown-menu/not-a-button`: `trigger` is not a `<button>`.
 * - `invalid-argument` `dropdown-menu/invalid-option`: `options` is not an object, `placement` is
 *   not one of the six placements, `sideOffset` is not a number of px `0` or more, or `closeOnClick`
 *   is not a boolean.
 * - `invalid-state` `dropdown-menu/already-enhanced`: the trigger already has a menu controller.
 * - `invalid-markup` `dropdown-menu/not-a-trigger`: `aria-haspopup` is missing or is not `menu`.
 * - `invalid-markup` `dropdown-menu/no-menu`: the trigger has no `popovertarget`, its target is
 *   missing, or the target has no `popover` attribute.
 */
export function createDropdownMenu(trigger: HTMLButtonElement, options: DropdownMenuOptions = {}): DropdownMenuHandle {
  // The type tag rather than instanceof, so that a trigger from another window passes too.
  if (Object.prototype.toString.call(trigger) !== '[object HTMLButtonElement]') {
    throw new YesteryearError('invalid-markup', 'dropdown-menu/not-a-button', 'createDropdownMenu needs a <button> element as the trigger.')
  }
  const { document, window } = controllerRealm(trigger)
  if (typeof options !== 'object' || options === null) {
    throw new YesteryearError('invalid-argument', 'dropdown-menu/invalid-option', 'The options of createDropdownMenu must be an object.')
  }
  const { placement = 'bottom-start', sideOffset = 6 } = options
  const closeOnClick = options.closeOnClick ?? true
  if (!PLACEMENTS.includes(placement)) {
    throw new YesteryearError('invalid-argument', 'dropdown-menu/invalid-option', `placement is ${JSON.stringify(placement)}; use one of ${PLACEMENTS.join(', ')}.`)
  }
  if (typeof sideOffset !== 'number' || !Number.isFinite(sideOffset) || sideOffset < 0) {
    throw new YesteryearError('invalid-argument', 'dropdown-menu/invalid-option', 'sideOffset must be a number of px, 0 or more.')
  }
  if (typeof closeOnClick !== 'boolean') {
    throw new YesteryearError('invalid-argument', 'dropdown-menu/invalid-option', 'closeOnClick must be a boolean.')
  }
  if (trigger.getAttribute('aria-haspopup') !== 'menu') {
    throw new YesteryearError('invalid-markup', 'dropdown-menu/not-a-trigger', 'A menu trigger needs aria-haspopup="menu".')
  }
  const menuId = trigger.getAttribute('popovertarget')
  const root = trigger.getRootNode()
  // A document and a shadow root have getElementById; a detached tree the consumer fills before
  // inserting has only querySelector.
  const menu: HTMLElement | null = menuId
    ? ('getElementById' in root
        ? (root as Document | ShadowRoot).getElementById(menuId)
        : (root as ParentNode).querySelector(`#${CSS.escape(menuId)}`)) as HTMLElement | null
    : null
  if (menu === null || !menu.hasAttribute('popover')) {
    throw new YesteryearError('invalid-markup', 'dropdown-menu/no-menu', `No <div popover> with id "${menuId ?? ''}" sits where the trigger's popovertarget points.`)
  }

  // The listeners a controller holds only while its menu is open (D-08).
  let positioning: { destroy(): void } | null = null
  // Whether the close returns focus to the trigger: an outside press and Escape do, Tab and a
  // trigger press do not.
  let focusReturnOnClose = false
  const addedExpanded = !trigger.hasAttribute('aria-expanded')

  const isOpen = () => menu.matches(':popover-open')

  const items = () => [...menu.querySelectorAll<HTMLButtonElement>(ITEM_SELECTOR)]
  const enabledItems = () =>
    items().filter(item => !item.disabled && item.getAttribute('aria-disabled') !== 'true')

  // The radio items: `<button role="menuitemradio">` items whose checked state the controller owns.
  // A group is the item's nearest `role="group"` ancestor inside the menu, or the menu itself.
  const radiosOf = (group: ParentNode) => [...group.querySelectorAll<HTMLButtonElement>('button[role="menuitemradio"]')]
  const groupOf = (item: HTMLButtonElement) => {
    const group = item.closest<HTMLElement>('[role="group"]')
    return group !== null && menu.contains(group) ? group : menu
  }
  const valueOf = (item: HTMLButtonElement) => item.getAttribute('value') ?? ''
  // The state the handle exposes (D-24): the value of the checked radio item of the group the
  // controller changed last; at creation, of the first checked item in the markup.
  let lastValue: string | null = null
  for (const radio of radiosOf(menu)) {
    if (radio.getAttribute('aria-checked') === 'true') {
      lastValue = valueOf(radio)
      break
    }
  }

  // Activating a radio item makes it its group's only checked item and reports the state the
  // controller applied: the event runs on the menu after the write, bubbles, is not cancelable and
  // is not composed (D-01), as the change transition of D-24.
  const select = (item: HTMLButtonElement) => {
    for (const radio of radiosOf(groupOf(item))) radio.setAttribute('aria-checked', radio === item ? 'true' : 'false')
    lastValue = valueOf(item)
    menu.dispatchEvent(new CustomEvent<DropdownMenuChangeDetail>('y2:dropdown-menu-change', { bubbles: true, detail: { value: lastValue } }))
  }

  const onPointerDown = (event: Event) => {
    if (!isOpen()) return
    const target = event.target
    if (!isNode(window, target) || menu.contains(target) || trigger.contains(target)) return
    event.preventDefault()
    close(true)
  }
  const onMouseOver = (event: Event) => {
    const item = isElement(window, event.target) ? event.target.closest<HTMLButtonElement>(ITEM_SELECTOR) : null
    if (item !== null) item.focus()
  }
  let openListenersActive = false
  const listenWhileOpen = () => {
    if (openListenersActive) return
    // An outside press closes the menu through this listener rather than the browser's light
    // dismissal alone: the controller closes first, and cancelling the press keeps its focus and
    // selection from moving off the trigger, which the legacy menu returns to. The press's click
    // still reaches the element outside. A press on the trigger is left to the native popover
    // relationship, which toggles the menu on the click.
    lifecycle.listen(document, 'pointerdown', onPointerDown as EventListener, { capture: true })
    // Hovering an item focuses it, so that the highlight the CSS styles with `:focus` follows the
    // pointer as it does in the legacy menu. A disabled item receives no item-targeted mouseover,
    // so the focus stays where it is.
    lifecycle.listen(menu, 'mouseover', onMouseOver as EventListener)
    openListenersActive = true
  }
  const unlistenWhileOpen = () => {
    if (!openListenersActive) return
    document.removeEventListener('pointerdown', onPointerDown as EventListener, { capture: true })
    menu.removeEventListener('mouseover', onMouseOver as EventListener)
    openListenersActive = false
  }

  const open = (focus: 'first' | 'last') => {
    if (isOpen()) return
    // The native algorithm: the toggle listener below applies the state, positioning and
    // listeners, and the focus lands with the open state in this same task.
    menu.showPopover()
    trigger.setAttribute('aria-expanded', 'true')
    positioning ??= positionPopup(trigger, menu, { placement, sideOffset })
    listenWhileOpen()
    const enabled = enabledItems()
    const item = focus === 'last' ? enabled[enabled.length - 1] : enabled[0]
    if (item) item.focus()
    else menu.focus()
  }

  const close = (returnFocus: boolean) => {
    if (!isOpen()) return
    trigger.setAttribute('aria-expanded', 'false')
    unlistenWhileOpen()
    positioning?.destroy()
    positioning = null
    focusReturnOnClose = returnFocus
    menu.hidePopover()
    if (returnFocus && trigger.isConnected && !trigger.matches(':focus')) trigger.focus()
  }

  const lifecycle = createControllerLifecycle(trigger, 'dropdown-menu', () => {
    close(false)
    if (addedExpanded) trigger.removeAttribute('aria-expanded')
    // The positioning writes stay while the menu is open or leaving; destroy() is the last
    // moment they may go.
    for (const property of ['left', 'top', '--available-height', '--anchor-width', '--transform-origin']) {
      menu.style.removeProperty(property)
    }
    menu.removeAttribute('data-y2-side')
    menu.removeAttribute('data-align')
    // removeProperty leaves an empty style attribute, which the browser serializes as style="".
    if (menu.getAttribute('style') === '') menu.removeAttribute('style')
  })

  // The click toggles the menu synchronously: the invoker relationship's own activation is a
  // later task, and the first-frame placement and the open focus must land with the open state
  // (UI-062 evaluated it; the acceptance tests observe it). The relationship stays for the no-JS
  // path; the controller no longer needs a press-swallowing workaround, because a trigger press
  // is no longer closed by the outside-press listener.
  lifecycle.listen(trigger, 'click', event => {
    event.preventDefault()
    if (isOpen()) close(true)
    else open('first')
  })

  // The trigger's arrow keys are script-handled, so that they work the same for trusted and emulated
  // input. Enter and Space need no handler: the button's native activation fires its click, which
  // opens the menu, in every browser at the support floor.
  lifecycle.listen(trigger, 'keydown', ((event: KeyboardEvent) => {
    if (isOpen() || event.ctrlKey || event.metaKey || event.altKey) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      open('first')
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      open('last')
    }
  }) as EventListener)

  lifecycle.listen(menu, 'click', event => {
    const item = isElement(window, event.target) ? event.target.closest<HTMLButtonElement>(ITEM_SELECTOR) : null
    if (item === null) return
    if (item.getAttribute('role') === 'menuitemradio') select(item)
    if (closeOnClick) close(true)
  })

  lifecycle.listen(menu, 'keydown', ((event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const key = event.key
    if (key === 'Escape') {
      // The Escape close is the browser's close request; cancelling the keydown keeps the rest of
      // the page from reacting to it.
      event.preventDefault()
      close(true)
      return
    }
    if (key === 'Tab') {
      close(false)
      return
    }
    const enabled = enabledItems()
    if (enabled.length === 0) return
    const active = activeElementOf(document)
    const current = active !== null ? enabled.indexOf(active as HTMLButtonElement) : -1
    let next: HTMLButtonElement | null = null
    if (key === 'ArrowDown') {
      next = enabled[(current + 1) % enabled.length]
    } else if (key === 'ArrowUp') {
      next = enabled[current <= 0 ? enabled.length - 1 : current - 1]
    } else if (key === 'Home') {
      next = enabled[0]
    } else if (key === 'End') {
      next = enabled[enabled.length - 1]
    } else if (key.length === 1 && key !== ' ') {
      const letter = key.toLowerCase()
      for (let step = 1; step <= enabled.length; step += 1) {
        const candidate = enabled[(current + step) % enabled.length]
        if (candidate.textContent?.trim().toLowerCase().startsWith(letter)) {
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

  // Everything runs through this listener, whoever opens or closes the menu: the controller's own
  // paths close synchronously before it, and it repeats their work idempotently. It is the only
  // path of a close the controller does not initiate, such as a close request while focus is
  // outside the menu.
  lifecycle.listen(menu, 'toggle', ((event: Event) => {
    if ((event as { newState?: string }).newState === 'open') {
      trigger.setAttribute('aria-expanded', 'true')
      positioning ??= positionPopup(trigger, menu, { placement, sideOffset })
      listenWhileOpen()
    } else {
      trigger.setAttribute('aria-expanded', 'false')
      unlistenWhileOpen()
      positioning?.destroy()
      positioning = null
      if (focusReturnOnClose) {
        focusReturnOnClose = false
        if (trigger.isConnected && !trigger.matches(':focus')) trigger.focus()
      }
    }
  }) as EventListener)

  trigger.setAttribute('aria-expanded', 'false')

  return {
    get value() {
      lifecycle.assertLive()
      return lastValue
    },
    destroy: lifecycle.destroy,
  }
}
