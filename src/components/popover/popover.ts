import { createControllerLifecycle } from '../../controller-lifecycle/controller-lifecycle.js'
import { controllerRealm } from '../../realm/realm.js'
import { isNode } from '../../realm/realm-dom.js'
import { YesteryearError } from '../../yesteryear-error/yesteryear-error.js'
import { positionPopup } from '../../positioning/positioning.js'
import { positionWithAnchor, supportsAnchorPositioning } from '../../positioning/anchor-positioning.js'
import type { PopupFullPlacement, PopupPosition } from '../../positioning/positioning.js'

/** The `placement` option of `createPopover`, from the positioning crosscut's placements (D-56). */
export type PopoverPlacement = PopupFullPlacement

export interface PopoverOptions {
  /**
   * Where the popover opens against the trigger: one of the full placement set of the
   * positioning crosscut ([DECISIONS.md](../../docs/decisions/D-56-popup-positioning-side-placements.md)
   * D-56). Default `'bottom-start'`.
   */
  placement?: PopoverPlacement
  /** Distance between the trigger and the popover, in px, `0` or more. Default `6`. */
  sideOffset?: number
}

export interface PopoverHandle {
  /**
   * Removes the listeners, the mark, the `aria-expanded` and `aria-controls` the controller added,
   * and the positioning's listeners and writes on the popover. A second call does nothing.
   */
  destroy(): void
}

const PLACEMENTS = [
  'bottom', 'bottom-start', 'bottom-end',
  'top', 'top-start', 'top-end',
  'left', 'left-start', 'left-end',
  'right', 'right-start', 'right-end',
] as const

/**
 * Makes a `<button>` whose `popovertarget` names a `<div popover class="y2-popover">` open and
 * control that popover. The popover is a popover: the browser carries it in the top layer and
 * dismisses it on an outside press and on a close request. The controller adds what the browsers do
 * not: the trigger's `aria-expanded` (and `aria-controls` when it is missing), positioning while
 * the popover is open, focus return on Escape and outside press, and the open/close toggle.
 *
 * The trigger's `popovertarget` link and the popover's `popover` attribute are consumer markup;
 * the popover carries no role: it is generic content, not a menu, and not a modal dialog. The
 * controller owns the trigger's `aria-expanded` and, through the positioning crosscut, `left`,
 * `top`, `--available-height`, `--anchor-width`, `--transform-origin`, `data-y2-side` and
 * `data-align` on the popover. Positioning uses CSS anchor positioning where the engine supports
 * it for the vertical placements, and the measured path everywhere else, including the side
 * placements (D-56).
 *
 * The popover may hold any content, including focusable elements; it does not trap focus. Escape
 * closes it and returns focus to the trigger; an outside press does the same. A close button inside
 * the popover uses the native `popovertarget`/`popovertargetaction="hide"` pair.
 *
 * The trigger may be in any same-origin document or shadow root: the controller listens on that
 * document and positions the popover in that window. Another realm raises `invalid-markup`
 * `yesteryear/unsupported-realm` (D-42). The popover is resolved once: after creation, change its
 * content by `destroy()` and a new `createPopover` call.
 *
 * It dispatches no `y2:` event: every transition the platform reports (`toggle`, `click`,
 * Escape and light dismiss) stays native (D-01, D-24).
 *
 * Raises a `YesteryearError` before it changes anything:
 *
 * - `invalid-markup` `popover/not-a-button`: `trigger` is not a `<button>`.
 * - `invalid-argument` `popover/invalid-option`: `options` is not an object, `placement` is not
 *   one of the placements, or `sideOffset` is not a number of px `0` or more.
 * - `invalid-state` `popover/already-enhanced`: the trigger already has a popover controller.
 * - `invalid-markup` `popover/no-popover`: the trigger has no `popovertarget`, its target is
 *   missing, or the target has no `popover` attribute.
 */
export function createPopover(trigger: HTMLButtonElement, options: PopoverOptions = {}): PopoverHandle {
  if (Object.prototype.toString.call(trigger) !== '[object HTMLButtonElement]') {
    throw new YesteryearError('invalid-markup', 'popover/not-a-button', 'createPopover needs a <button> element as the trigger.')
  }
  const { document, window } = controllerRealm(trigger)
  if (typeof options !== 'object' || options === null) {
    throw new YesteryearError('invalid-argument', 'popover/invalid-option', 'The options of createPopover must be an object.')
  }
  const { placement = 'bottom-start', sideOffset = 6 } = options
  if (!PLACEMENTS.includes(placement)) {
    throw new YesteryearError('invalid-argument', 'popover/invalid-option', `placement is ${JSON.stringify(placement)}; use one of ${PLACEMENTS.join(', ')}.`)
  }
  if (typeof sideOffset !== 'number' || !Number.isFinite(sideOffset) || sideOffset < 0) {
    throw new YesteryearError('invalid-argument', 'popover/invalid-option', 'sideOffset must be a number of px, 0 or more.')
  }
  const popupId = trigger.getAttribute('popovertarget')
  const root = trigger.getRootNode()
  const popup: HTMLElement | null = popupId
    ? ('getElementById' in root
        ? (root as Document | ShadowRoot).getElementById(popupId)
        : (root as ParentNode).querySelector(`#${CSS.escape(popupId)}`)) as HTMLElement | null
    : null
  if (popup === null || !popup.hasAttribute('popover')) {
    throw new YesteryearError('invalid-markup', 'popover/no-popover', `No <div popover> with id "${popupId ?? ''}" sits where the trigger's popovertarget points.`)
  }

  const addedExpanded = !trigger.hasAttribute('aria-expanded')
  const addedControls = popup.id !== '' && !trigger.hasAttribute('aria-controls')

  const anchorPositioning = (anchor: Element, popupElement: HTMLElement, opts: { placement: PopupFullPlacement, sideOffset: number }): PopupPosition =>
    (placement.startsWith('left') || placement.startsWith('right') || !supportsAnchorPositioning())
      ? positionPopup(anchor, popupElement, opts)
      : positionWithAnchor(anchor, popupElement, opts)

  let positioning: PopupPosition | null = null
  let focusReturnOnClose = false
  const isOpen = () => popup.matches(':popover-open')

  const onPointerDown = (event: Event) => {
    if (!isOpen()) return
    const target = event.target
    if (!isNode(window, target) || popup.contains(target) || trigger.contains(target)) return
    event.preventDefault()
    close(true)
  }
  const onKeyDown = (event: Event) => {
    const ke = event as KeyboardEvent
    if (ke.key !== 'Escape') return
    if (event.defaultPrevented) return
    if (!isOpen()) return
    event.preventDefault()
    close(true)
  }

  let openListenersActive = false
  const listenWhileOpen = () => {
    if (openListenersActive) return
    lifecycle.listen(document, 'pointerdown', onPointerDown as EventListener, { capture: true })
    lifecycle.listen(document, 'keydown', onKeyDown as EventListener, { capture: true })
    openListenersActive = true
  }
  const unlistenWhileOpen = () => {
    if (!openListenersActive) return
    document.removeEventListener('pointerdown', onPointerDown as EventListener, { capture: true })
    document.removeEventListener('keydown', onKeyDown as EventListener, { capture: true })
    openListenersActive = false
  }

  const open = () => {
    if (isOpen()) return
    if (trigger.disabled || trigger.getAttribute('aria-disabled') === 'true') return
    popup.showPopover()
    trigger.setAttribute('aria-expanded', 'true')
    positioning ??= anchorPositioning(trigger, popup, { placement, sideOffset })
    listenWhileOpen()
  }

  const close = (returnFocus: boolean) => {
    if (!isOpen()) return
    trigger.setAttribute('aria-expanded', 'false')
    unlistenWhileOpen()
    positioning?.destroy()
    positioning = null
    focusReturnOnClose = returnFocus
    popup.hidePopover()
    if (returnFocus && trigger.isConnected && !trigger.matches(':focus')) trigger.focus()
  }

  const lifecycle = createControllerLifecycle(trigger, 'popover', () => {
    close(false)
    if (addedExpanded) trigger.removeAttribute('aria-expanded')
    if (addedControls) trigger.removeAttribute('aria-controls')
    for (const property of ['left', 'top', '--available-height', '--anchor-width', '--transform-origin']) {
      popup.style.removeProperty(property)
    }
    popup.removeAttribute('data-y2-side')
    popup.removeAttribute('data-align')
    if (popup.getAttribute('style') === '') popup.removeAttribute('style')
  })

  lifecycle.listen(trigger, 'click', (event: Event) => {
    event.preventDefault()
    if (trigger.disabled || trigger.getAttribute('aria-disabled') === 'true') return
    if (isOpen()) close(true)
    else open()
  })

  lifecycle.listen(popup, 'toggle', ((event: Event) => {
    if ((event as ToggleEvent).newState === 'open') {
      trigger.setAttribute('aria-expanded', 'true')
      positioning ??= anchorPositioning(trigger, popup, { placement, sideOffset })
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

  if (addedControls) trigger.setAttribute('aria-controls', popup.id)
  trigger.setAttribute('aria-expanded', 'false')

  return {
    destroy: lifecycle.destroy,
  }
}
