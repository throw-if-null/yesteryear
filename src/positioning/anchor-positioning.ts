import { controllerRealm } from '../realm/realm.js'
import { PADDING, positionPopup, type PopupFullPlacement, type PopupPosition } from './positioning.js'

/**
 * Whether the engine implements the anchor-positioning features the native path needs. Read at
 * each open, so a document can opt out by making the query fail.
 */
export function supportsAnchorPositioning(): boolean {
  return typeof CSS === 'object' && CSS !== null
    && CSS.supports('anchor-name: --a')
    && CSS.supports('position-anchor: --a')
    && CSS.supports('top: anchor(bottom)')
    && CSS.supports('position-try-fallbacks: flip-block')
}

let anchorCount = 0

/**
 * The native path: CSS tethers the popup to the anchor and keeps it there through scrolls and
 * resizes, so no coordinates are written and no scroll listener is needed for the tether. The
 * controller still reports the contract's metadata, read from where CSS placed the popup.
 */
export function positionWithAnchor(anchor: Element, popup: HTMLElement, { placement, sideOffset }: { placement: PopupFullPlacement, sideOffset: number }): PopupPosition {
  // Side placements are declined to the measured path: the anchor tether is vertical-only
  // (D-56), and supportsAnchorPositioning() keeps being read per open by the caller.
  if (placement.startsWith('left') || placement.startsWith('right')) {
    return positionPopup(anchor, popup, { placement, sideOffset })
  }
  // The anchor's realm, as the measured path does: the viewport the popup is laid out in.
  const { document, window } = controllerRealm(anchor)
  const listeners = new AbortController()
  const name = `--y2-anchor-${(anchorCount += 1)}`
  const side = placement.startsWith('top') ? 'top' : 'bottom'
  const align = placement.endsWith('-start') ? 'start' : placement.endsWith('-end') ? 'end' : 'center'
  const style = popup.style
  const anchorStyle = (anchor as HTMLElement).style
  // removeProperty would leave a rewritten style attribute: the anchor's is restored verbatim.
  const anchorAttribute = anchor.getAttribute('style')
  anchorStyle.setProperty('anchor-name', name)
  style.setProperty('position-anchor', name)
  // An earlier open on the JavaScript path may have left coordinates: the native path owns none.
  style.removeProperty('left')
  style.removeProperty('top')
  if (side === 'bottom') {
    style.setProperty('top', 'anchor(bottom)')
    style.setProperty('bottom', 'auto')
  } else {
    style.setProperty('bottom', 'anchor(top)')
    style.setProperty('top', 'auto')
  }
  if (align === 'start') {
    style.setProperty('left', 'anchor(left)')
    style.setProperty('right', 'auto')
  } else if (align === 'end') {
    style.setProperty('right', 'anchor(right)')
    style.setProperty('left', 'auto')
  } else {
    style.setProperty('left', 'anchor(center)')
    style.setProperty('right', 'auto')
    style.setProperty('translate', '-50% 0')
  }
  style.setProperty('position-try-fallbacks', 'flip-block, flip-inline, flip-block flip-inline')

  // The metadata of the contract, read from the placement CSS chose, plus the shift back into
  // the viewport that position-try-fallbacks does not do: a corrective margin moves the popup
  // while CSS keeps the tether. The layout position, which the entry transition does not
  // transform, is the honest measure.
  const read = () => {
    const anchorRect = anchor.getBoundingClientRect()
    const width = popup.offsetWidth
    const height = popup.offsetHeight
    // The side CSS chose follows the same flip rule as the measured path.
    const spaceBelow = window.innerHeight - PADDING - anchorRect.bottom - sideOffset
    const spaceAbove = anchorRect.top - sideOffset - PADDING
    let placed = side
    if (side === 'bottom' && height > spaceBelow && spaceAbove > spaceBelow) placed = 'top'
    if (side === 'top' && height > spaceAbove && spaceBelow > spaceAbove) placed = 'bottom'
    const availableHeight = Math.max(placed === 'bottom' ? spaceBelow : spaceAbove, 0)
    const shownHeight = Math.min(height, availableHeight)

    const unshiftedLeft = align === 'start'
      ? anchorRect.left
      : align === 'end'
        ? anchorRect.right - width
        : anchorRect.left + (anchorRect.width - width) / 2
    const shiftedLeft = Math.min(Math.max(unshiftedLeft, PADDING), Math.max(window.innerWidth - PADDING - width, PADDING))
    const unshiftedTop = placed === 'bottom' ? anchorRect.bottom + sideOffset : anchorRect.top - sideOffset - shownHeight
    const shiftedTop = Math.min(Math.max(unshiftedTop, PADDING), Math.max(window.innerHeight - PADDING - shownHeight, PADDING))
    const horizontal = shiftedLeft - unshiftedLeft
    const vertical = shiftedTop - unshiftedTop
    if (align === 'end') popup.style.setProperty('margin-right', `${-horizontal}px`)
    else popup.style.setProperty('margin-left', `${horizontal}px`)
    popup.style.setProperty('margin-top', `${sideOffset + (placed === 'bottom' ? vertical : 0)}px`)
    popup.style.setProperty('margin-bottom', `${sideOffset + (placed === 'top' ? -vertical : 0)}px`)

    const placedAlign = Math.abs(shiftedLeft - anchorRect.left) <= 1 ? 'start' : Math.abs(shiftedLeft + width - anchorRect.right) <= 1 ? 'end' : 'center'
    popup.style.setProperty('--available-height', `${availableHeight}px`)
    popup.style.setProperty('--anchor-width', `${anchorRect.width}px`)
    popup.style.setProperty('--transform-origin', `${placed === 'bottom' ? 'top' : 'bottom'} ${placedAlign === 'start' ? 'left' : placedAlign === 'end' ? 'right' : 'center'}`)
    popup.dataset.y2Side = placed
    popup.dataset.align = placedAlign
  }
  read()
  // The side can change while the popup is open (a flip as the anchor scrolls), so the metadata
  // is refreshed; the tether itself is CSS's.
  document.addEventListener('scroll', read, { capture: true, passive: true, signal: listeners.signal })
  window.addEventListener('resize', read, { signal: listeners.signal })
  return {
    update: read,
    destroy() {
      listeners.abort()
      if (anchorAttribute === null) anchor.removeAttribute('style')
      else anchor.setAttribute('style', anchorAttribute)
      for (const property of ['position-anchor', 'top', 'bottom', 'left', 'right', 'margin-top', 'margin-bottom', 'margin-left', 'margin-right', 'translate', 'position-try-fallbacks']) {
        style.removeProperty(property)
      }
    },
  }
}

