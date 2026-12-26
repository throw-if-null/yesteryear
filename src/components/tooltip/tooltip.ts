import { createControllerLifecycle } from '../../controller-lifecycle/controller-lifecycle.js'
import { controllerRealm } from '../../realm/realm.js'
import { YesteryearError } from '../../yesteryear-error/yesteryear-error.js'
import { positionWithAnchor, supportsAnchorPositioning } from '../../positioning/anchor-positioning.js'
import { positionPopup } from '../../positioning/positioning.js'
import type { PopupPlacement, PopupPosition } from '../../positioning/positioning.js'

/** The `placement` option of `createTooltip`, from the positioning crosscut's placements. */
export type TooltipPlacement = PopupPlacement

// The Tooltip's positioning: CSS anchor positioning where the engine supports it, the measured
// path everywhere else (UI-061; both pass this suite).
const anchorPositioning = (trigger: Element, tooltipElement: HTMLElement, options: { placement: PopupPlacement, sideOffset: number }): PopupPosition =>
  supportsAnchorPositioning() ? positionWithAnchor(trigger, tooltipElement, options) : positionPopup(trigger, tooltipElement, options)

export interface TooltipGroupOptions {
  /**
   * How long a tooltip of the group waits before it opens on hover, in ms. `0` opens it at once.
   * Default 600.
   */
  delay?: number
  /**
   * How long a tooltip of the group stays shown after the pointer leaves its trigger and the
   * tooltip, in ms. Default 0.
   */
  closeDelay?: number
}

/** One caller-created timing scope that tooltips join with the `group` option of `createTooltip`. */
export interface TooltipGroup {
  /** How long a tooltip of the group waits before it opens on hover, in ms. */
  readonly delay: number
  /** How long a tooltip of the group stays shown after the pointer leaves, in ms. */
  readonly closeDelay: number
}

export interface TooltipOptions {
  /**
   * A group created by `createTooltipGroup`. A tooltip of a group opens without the delay while
   * another tooltip of the same group is shown. Default: none.
   */
  group?: TooltipGroup
  /**
   * How long the tooltip waits before it opens on hover, in ms. `0` opens it at once. Default: its
   * group's `delay`, or 600 without a group.
   */
  delay?: number
  /**
   * How long the tooltip stays shown after the pointer leaves its trigger and the tooltip, in ms.
   * Default: its group's `closeDelay`, or 0 without a group.
   */
  closeDelay?: number
  /**
   * Where the tooltip sits against the trigger: one of the six vertical placements of the
   * positioning crosscut ([DECISIONS.md](../../docs/decisions/D-28-popup-positioning-local-module.md)
   * D-28). Default `'top'`.
   */
  placement?: TooltipPlacement
  /** Distance between the trigger and the tooltip, in px, `0` or more. Default `6`. */
  sideOffset?: number
}

export interface TooltipHandle {
  /**
   * Hides an open tooltip and removes everything the controller added: its listeners, its timers,
   * the positioning's listeners and writes on the tooltip, and the mark. A second call does
   * nothing.
   */
  destroy(): void
}

/** Marks an object a `createTooltipGroup` call created, so `createTooltip` can accept only those. */
const GROUP_MARK = Symbol.for('@throw-if-null/yesteryear:tooltip-group')
/** The tooltip of a group that is shown, if any; the slot the group's instant-open rule reads. */
const GROUP_CURRENT = Symbol('tooltip-group-current')

interface TooltipGroupRecord extends TooltipGroup {
  [GROUP_CURRENT]: object | null
}

const PLACEMENTS = ['bottom', 'bottom-start', 'bottom-end', 'top', 'top-start', 'top-end'] as const

const isNonNegativeNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0

/**
 * Creates one timing scope for the tooltips that join it. The group holds no listeners and no DOM:
 * it needs no `destroy()`. It is a plain object, so two groups are independent and a caller that
 * keeps no reference to one collects it.
 *
 * Raises a `YesteryearError` before it returns anything:
 * - `invalid-argument` `tooltip/invalid-option`: `options` is not an object, or `delay` or
 *   `closeDelay` is not a number of ms `0` or more.
 */
export function createTooltipGroup(options: TooltipGroupOptions = {}): TooltipGroup {
  if (typeof options !== 'object' || options === null) {
    throw new YesteryearError('invalid-argument', 'tooltip/invalid-option', 'The options of createTooltipGroup must be an object.')
  }
  const { delay = 600, closeDelay = 0 } = options
  if (!isNonNegativeNumber(delay)) {
    throw new YesteryearError('invalid-argument', 'tooltip/invalid-option', 'delay must be a number of ms, 0 or more.')
  }
  if (!isNonNegativeNumber(closeDelay)) {
    throw new YesteryearError('invalid-argument', 'tooltip/invalid-option', 'closeDelay must be a number of ms, 0 or more.')
  }
  const group: TooltipGroupRecord = { delay, closeDelay, [GROUP_CURRENT]: null }
  Object.defineProperty(group, GROUP_MARK, { value: true })
  return group
}

/**
 * Shows a `<div popover="manual" role="tooltip">` while the pointer hovers or the keyboard focus
 * rests on a trigger `<button aria-describedby="…">`, and hides it again. The trigger is already
 * named; the tooltip is a supplementary description, so it takes no focus, holds no interactive
 * content and the markup carries the `aria-describedby` that names it as the trigger's accessible
 * description. The controller adds what the browsers do not: the hover and focus timing, Escape,
 * the tooltip staying shown while the pointer moves onto it (WCAG 1.4.13), and positioning while
 * it is open.
 *
 * The controller resolves the tooltip from the trigger's `aria-describedby`: the first id the
 * attribute lists whose element carries a `popover` attribute. The attribute is consumer markup the
 * controller never writes. The tooltip is positioned by the controller while it is open; the markup
 * sets no position.
 *
 * It raises no `y2:` event: the vocabulary of D-24 has `change` for state the controller owns and
 * `close-request` for a close it does not perform, and a tooltip's show and hide are neither — a
 * visual description has no state a caller reads back and every close is the controller's own.
 *
 * The trigger may be in any same-origin document or shadow root: the controller listens on that
 * document and the tooltip is positioned in that window. Another realm raises `invalid-markup`
 * `yesteryear/unsupported-realm` (D-42). The tooltip is resolved once: after creation, change the
 * trigger's description or the tooltip's content by `destroy()` and a new `createTooltip` call.
 *
 * Raises a `YesteryearError` before it changes anything:
 *
 * - `invalid-markup` `tooltip/not-a-button`: `trigger` is not a `<button>`.
 * - `invalid-argument` `tooltip/invalid-option`: `options` is not an object, `delay` or `closeDelay`
 *   is not a number of ms `0` or more, `placement` is not one of the six placements, `sideOffset`
 *   is not a number of px `0` or more, or `group` is not a `createTooltipGroup` result.
 * - `invalid-state` `tooltip/already-enhanced`: the trigger already has a tooltip controller.
 * - `invalid-markup` `tooltip/not-a-trigger`: `aria-describedby` is missing or is empty.
 * - `invalid-markup` `tooltip/no-tooltip`: no id `aria-describedby` lists resolves to an element
 *   with a `popover` attribute.
 */
export function createTooltip(trigger: HTMLButtonElement, options: TooltipOptions = {}): TooltipHandle {
  // The type tag rather than instanceof, so that a trigger from another window passes too.
  if (Object.prototype.toString.call(trigger) !== '[object HTMLButtonElement]') {
    throw new YesteryearError('invalid-markup', 'tooltip/not-a-button', 'createTooltip needs a <button> element as the trigger.')
  }
  const { document, window } = controllerRealm(trigger)
  if (typeof options !== 'object' || options === null) {
    throw new YesteryearError('invalid-argument', 'tooltip/invalid-option', 'The options of createTooltip must be an object.')
  }
  const { group, delay, closeDelay, placement = 'top', sideOffset = 6 } = options
  if (delay !== undefined && !isNonNegativeNumber(delay)) {
    throw new YesteryearError('invalid-argument', 'tooltip/invalid-option', 'delay must be a number of ms, 0 or more.')
  }
  if (closeDelay !== undefined && !isNonNegativeNumber(closeDelay)) {
    throw new YesteryearError('invalid-argument', 'tooltip/invalid-option', 'closeDelay must be a number of ms, 0 or more.')
  }
  if (!PLACEMENTS.includes(placement)) {
    throw new YesteryearError('invalid-argument', 'tooltip/invalid-option', `placement is ${JSON.stringify(placement)}; use one of ${PLACEMENTS.join(', ')}.`)
  }
  if (!isNonNegativeNumber(sideOffset)) {
    throw new YesteryearError('invalid-argument', 'tooltip/invalid-option', 'sideOffset must be a number of px, 0 or more.')
  }
  if (group !== undefined && (typeof group !== 'object' || group === null || !Object.hasOwn(group, GROUP_MARK))) {
    throw new YesteryearError('invalid-argument', 'tooltip/invalid-option', 'group must be a createTooltipGroup result.')
  }
  const describedBy = trigger.getAttribute('aria-describedby')
  if (describedBy === null || describedBy.trim() === '') {
    throw new YesteryearError('invalid-markup', 'tooltip/not-a-trigger', 'A tooltip trigger needs an aria-describedby that names the tooltip.')
  }
  const root = trigger.getRootNode()
  // A document and a shadow root have getElementById; a detached tree the consumer fills before
  // inserting has only querySelector.
  const byId = (id: string) =>
    'getElementById' in root
      ? (root as Document | ShadowRoot).getElementById(id)
      : (root as ParentNode).querySelector(`#${CSS.escape(id)}`)
  const tooltip = describedBy.trim().split(/\s+/).map(byId).find(part => part !== null && part.hasAttribute('popover') && 'showPopover' in part) ?? null
  if (tooltip === null) {
    throw new YesteryearError('invalid-markup', 'tooltip/no-tooltip', `No element with a popover attribute sits at the ids the trigger's aria-describedby (${describedBy.trim()}) lists.`)
  }
  const tooltipElement = tooltip as HTMLElement
  const groupRecord = group === undefined ? null : (group as TooltipGroupRecord)
  // The tooltip's own timing wins over its group's; the group's is the default.
  const openDelay = delay ?? groupRecord?.delay ?? 600
  const closeLinger = closeDelay ?? groupRecord?.closeDelay ?? 0
  // The token by which the group knows this tooltip while it is shown.
  const token = {}

  // The listeners a controller holds only while its tooltip is open (D-08).
  let positioning: PopupPosition | null = null
  let showTimer: number | undefined
  let hideTimer: number | undefined

  const isOpen = () => tooltipElement.matches(':popover-open')

  const onKeyDown = (event: Event) => {
    const ke = event as KeyboardEvent
    if (ke.key === 'Escape' && isOpen()) {
      event.preventDefault()
      closeNow()
    }
  }
  let openListenersActive = false
  const listenWhileOpen = () => {
    if (openListenersActive) return
    // Escape dismisses the tooltip wherever the focus rests. Cancelling the keydown, as the menu
    // does, keeps the rest of the page — a dialog behind the tooltip, for example — from reacting
    // to the same press.
    lifecycle.listen(document, 'keydown', onKeyDown as EventListener, { capture: true })
    openListenersActive = true
  }
  const unlistenWhileOpen = () => {
    if (!openListenersActive) return
    document.removeEventListener('keydown', onKeyDown as EventListener, { capture: true })
    openListenersActive = false
  }

  const openNow = () => {
    window.clearTimeout(showTimer)
    showTimer = undefined
    if (isOpen()) return
    tooltipElement.showPopover()
    listenWhileOpen()
    positioning ??= anchorPositioning(trigger, tooltipElement, { placement, sideOffset })
    if (groupRecord !== null) groupRecord[GROUP_CURRENT] = token
  }

  const closeNow = () => {
    window.clearTimeout(hideTimer)
    hideTimer = undefined
    if (!isOpen()) return
    tooltipElement.hidePopover()
    unlistenWhileOpen()
    positioning?.destroy()
    positioning = null
    if (groupRecord !== null && groupRecord[GROUP_CURRENT] === token) groupRecord[GROUP_CURRENT] = null
  }

  // Opens without the delay: on keyboard focus, or while another tooltip of the same group is
  // shown, which is what a group is for.
  const show = (how: 'hover' | 'focus') => {
    window.clearTimeout(hideTimer)
    hideTimer = undefined
    if (isOpen()) {
      if (groupRecord !== null) groupRecord[GROUP_CURRENT] = token
      return
    }
    window.clearTimeout(showTimer)
    const instant = how === 'focus'
      || (groupRecord !== null && groupRecord[GROUP_CURRENT] !== null && groupRecord[GROUP_CURRENT] !== token)
    if (instant) openNow()
    else showTimer = window.setTimeout(openNow, openDelay)
  }

  // Closes after the close delay, so that a pointer on its way from the trigger to the tooltip or
  // back, and a focus that returns, find it open.
  const scheduleHide = () => {
    window.clearTimeout(hideTimer)
    hideTimer = window.setTimeout(closeNow, closeLinger)
  }

  const lifecycle = createControllerLifecycle(trigger, 'tooltip', () => {
    // A timer the controller scheduled must not survive it.
    window.clearTimeout(showTimer)
    window.clearTimeout(hideTimer)
    showTimer = undefined
    hideTimer = undefined
    closeNow()
    // The positioning writes stay while the tooltip is open or leaving; destroy() is the last
    // moment they may go.
    for (const property of ['left', 'top', '--available-height', '--anchor-width', '--transform-origin']) {
      tooltipElement.style.removeProperty(property)
    }
    tooltipElement.removeAttribute('data-y2-side')
    tooltipElement.removeAttribute('data-align')
    // removeProperty leaves an empty style attribute, which the browser serializes as style="".
    if (tooltipElement.getAttribute('style') === '') tooltipElement.removeAttribute('style')
  })

  // Everything runs through this listener, whoever opens or closes the tooltip: the controller's
  // own paths change the state synchronously before it, and it repeats their work idempotently. It
  // is also the path of a show or close the consumer performs on the manual popover itself.
  lifecycle.listen(tooltipElement, 'toggle', ((event: Event) => {
    if ((event as { newState?: string }).newState === 'open') {
      listenWhileOpen()
      positioning ??= anchorPositioning(trigger, tooltipElement, { placement, sideOffset })
      if (groupRecord !== null) groupRecord[GROUP_CURRENT] = token
    } else {
      unlistenWhileOpen()
      positioning?.destroy()
      positioning = null
      if (groupRecord !== null && groupRecord[GROUP_CURRENT] === token) groupRecord[GROUP_CURRENT] = null
    }
  }) as EventListener)

  // Hover. Touch taps the trigger instead of hovering it, so a touch pointer schedules nothing.
  lifecycle.listen(trigger, 'pointerenter', ((event: PointerEvent) => {
    if (event.pointerType !== 'touch') show('hover')
  }) as EventListener)
  lifecycle.listen(trigger, 'pointerleave', ((event: PointerEvent) => {
    if (event.pointerType === 'touch') return
    // The tooltip's own pointerenter cancels this close while the pointer moves onto it, which is
    // what keeps it open (WCAG 1.4.13).
    scheduleHide()
  }) as EventListener)
  lifecycle.listen(tooltipElement, 'pointerenter', ((event: PointerEvent) => {
    if (event.pointerType !== 'touch') {
      window.clearTimeout(hideTimer)
      hideTimer = undefined
    }
  }) as EventListener)
  lifecycle.listen(tooltipElement, 'pointerleave', ((event: PointerEvent) => {
    if (event.pointerType === 'touch') return
    // Moving back to the trigger reaches its pointerenter, which cancels this close.
    scheduleHide()
  }) as EventListener)

  // Focus. A tooltip opens without the delay on keyboard focus, and stays while the pointer rests
  // on it or the trigger.
  lifecycle.listen(trigger, 'focusin', () => show('focus'))
  lifecycle.listen(trigger, 'focusout', () => {
    if (trigger.matches(':hover') || tooltipElement.matches(':hover')) return
    scheduleHide()
  })

  return {
    destroy: lifecycle.destroy,
  }
}
