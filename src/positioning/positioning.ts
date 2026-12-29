import { controllerRealm } from '../realm/realm.js'

/**
 * Popup positioning for the menu, the custom select and the tooltip — the crosscut of
 * [DECISIONS.md](../../docs/decisions/D-28-popup-positioning-local-module.md) D-28. It implements
 * the plan's section 4.3 minimum: flip, shift, available-height clamping, and the
 * `--available-height`, `--anchor-width` and `--transform-origin` custom properties and the
 * `data-y2-side`/`data-align` attributes the component CSS reads.
 *
 * The contract the three popup controllers share, and must not diverge from ([XCUT-1]):
 *
 * - A controller calls `positionPopup` once per open and calls `destroy()` on the returned handle
 *   when the popup closes or the controller is destroyed. `positionPopup` then holds two listeners
 *   — `scroll` on `document` (capture, passive) and `resize` on `window` — the open-popup listeners
 *   of [controller-lifecycle.md](../../docs/controller-lifecycle.md), and nothing else on the page.
 * - It writes only the popup's inline `left`/`top`, the three custom properties, `data-y2-side` and
 *   `data-align`. Every write goes through the CSSOM, which a strict CSP allows. The coordinates
 *   are viewport coordinates, so the popup must be a popover or otherwise `position: fixed`.
 * - The custom-property and attribute names above are what the component CSS of all three widgets
 *   reads (component-inventory.md section 3). Select and Tooltip consume this module unchanged;
 *   a change here is a change to all three controllers at once.
 * - The crosscut defines both the six vertical placements (`PopupPlacement`) and the six side
 *   placements (`PopupSidePlacement`, D-56) used by consumers that anchor beside their trigger.
 *   The three existing families expose only `PopupPlacement`; side placements widen only the
 *   internal parameter of `positionPopup`/`positionWithAnchor`, never a family's public option
 *   type. The native path declines side placements to the measured path (D-56).
 *
 * It is an internal crosscut: it is not exported from `src/index.ts`, and publishing it would be
 * a contract change.
 */

/** Where a popup sits against its anchor: the six vertical placements of the DOM baselines. */
export type PopupPlacement = 'bottom' | 'bottom-start' | 'bottom-end' | 'top' | 'top-start' | 'top-end'

/** Side placements (left/right) for consumers that anchor beside their trigger (D-56, UI-136). */
export type PopupSidePlacement = 'left' | 'left-start' | 'left-end' | 'right' | 'right-start' | 'right-end'

/** The placement set the positioning crosscut accepts internally (D-56). */
export type PopupFullPlacement = PopupPlacement | PopupSidePlacement

export interface PositionPopupOptions {
  /** Where the popup sits against the anchor. The controller that opens the popup owns the default. */
  placement: PopupFullPlacement
  /** Distance between anchor and popup, in px. */
  sideOffset: number
}

export interface PopupPosition {
  /** Positions the popup now; the scroll and resize listeners run the same write. */
  update(): void
  /** Removes the listeners. The last coordinates and custom properties stay on the popup. */
  destroy(): void
}

/** Viewport padding the popup never crosses, the one the PoC measured. */
export const PADDING = 8

/**
 * Positions one popup against one anchor and keeps it positioned while it is open. The popup flips
 * to the other side when the preferred side cannot hold it and the other side holds more, shifts
 * back into the viewport, reports the space through `--available-height` and `--anchor-width`,
 * derives `--transform-origin` from the final placement, and repositions on every scroll and window
 * resize.
 */
export function positionPopup(anchor: Element, popup: HTMLElement, options: PositionPopupOptions): PopupPosition {
  // The anchor's realm, so the viewport is the one the popup is laid out in and the listeners see
  // its scrolls and resizes, not those of the page that runs the module.
  const { document, window } = controllerRealm(anchor)
  return positionWithMetrics(anchor, popup, options, document, window)
}

// FALLBACK(anchor-positioning): Baseline 2024; this path places the popup by measured geometry
// in the engines without anchor positioning.
function positionWithMetrics(anchor: Element, popup: HTMLElement, options: PositionPopupOptions, document: Document, window: Window): PopupPosition {
  const { placement, sideOffset } = options
  const listeners = new AbortController()

  const apply = () => {
    const anchorRect = anchor.getBoundingClientRect()
    // The popup's untransformed size: the entry transition scales it, and getBoundingClientRect
    // would measure the scaled box.
    const width = popup.offsetWidth
    const height = popup.offsetHeight
    const horizontal = placement.startsWith('left') || placement.startsWith('right')
    const sidePref = horizontal
      ? (placement.startsWith('left') ? 'left' : 'right')
      : (placement.startsWith('top') ? 'top' : 'bottom')
    const align = placement.endsWith('-start') ? 'start' : placement.endsWith('-end') ? 'end' : 'center'

    let placed = sidePref
    let availableHeight: number
    let top: number
    let left: number
    let transformOrigin: string

    if (!horizontal) {
      const spaceBelow = window.innerHeight - PADDING - anchorRect.bottom - sideOffset
      const spaceAbove = anchorRect.top - sideOffset - PADDING

      // Flip only when the preferred side cannot hold the popup and the other side holds more.
      if (sidePref === 'bottom' && height > spaceBelow && spaceAbove > spaceBelow) placed = 'top'
      if (sidePref === 'top' && height > spaceAbove && spaceBelow > spaceAbove) placed = 'bottom'

      availableHeight = Math.max(placed === 'bottom' ? spaceBelow : spaceAbove, 0)
      // At the first write the popup's own max-height has not applied yet, so the height it will show
      // is the measured one held to the available space.
      const shownHeight = Math.min(height, availableHeight)
      top = placed === 'bottom'
        ? anchorRect.bottom + sideOffset
        : anchorRect.top - sideOffset - shownHeight
      left = align === 'start'
        ? anchorRect.left
        : align === 'end'
          ? anchorRect.right - width
          : anchorRect.left + (anchorRect.width - width) / 2
      // Shift back into the viewport when the popup overflows a side.
      if (left + width > window.innerWidth - PADDING) left = window.innerWidth - PADDING - width
      if (left < PADDING) left = PADDING
      if (top + shownHeight > window.innerHeight - PADDING) top = window.innerHeight - PADDING - shownHeight
      if (top < PADDING) top = PADDING

      transformOrigin = `${placed === 'bottom' ? 'top' : 'bottom'} ${align === 'start' ? 'left' : align === 'end' ? 'right' : 'center'}`
    } else {
      const spaceRight = window.innerWidth - PADDING - anchorRect.right - sideOffset
      const spaceLeft = anchorRect.left - sideOffset - PADDING

      // Flip only when the preferred side cannot hold the popup and the other side holds more.
      if (sidePref === 'right' && width > spaceRight && spaceLeft > spaceRight) placed = 'left'
      if (sidePref === 'left' && width > spaceLeft && spaceRight > spaceLeft) placed = 'right'

      availableHeight = Math.max(window.innerHeight - 2 * PADDING, 0)
      const shownHeight = Math.min(height, availableHeight)
      top = align === 'start'
        ? anchorRect.top
        : align === 'end'
          ? anchorRect.bottom - height
          : anchorRect.top + (anchorRect.height - height) / 2
      left = placed === 'right'
        ? anchorRect.right + sideOffset
        : anchorRect.left - sideOffset - width
      // Shift back into the viewport when the popup overflows a side.
      if (left + width > window.innerWidth - PADDING) left = window.innerWidth - PADDING - width
      if (left < PADDING) left = PADDING
      if (top + shownHeight > window.innerHeight - PADDING) top = window.innerHeight - PADDING - shownHeight
      if (top < PADDING) top = PADDING

      transformOrigin = `${align === 'start' ? 'top' : align === 'end' ? 'bottom' : 'center'} ${placed === 'right' ? 'left' : 'right'}`
    }

    popup.style.left = `${left}px`
    popup.style.top = `${top}px`
    popup.style.setProperty('--available-height', `${availableHeight}px`)
    popup.style.setProperty('--anchor-width', `${anchorRect.width}px`)
    popup.style.setProperty('--transform-origin', transformOrigin)
    popup.dataset.y2Side = placed
    popup.dataset.align = align
  }

  apply()
  document.addEventListener('scroll', apply, { capture: true, passive: true, signal: listeners.signal })
  window.addEventListener('resize', apply, { signal: listeners.signal })

  return {
    update: apply,
    destroy() {
      listeners.abort()
    },
  }
}
