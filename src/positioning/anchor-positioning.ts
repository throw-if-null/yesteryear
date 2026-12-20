import { controllerRealm } from '../realm/realm.js'
import { PADDING, type PopupPlacement, type PopupPosition } from './positioning.js'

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
export function positionWithAnchor(anchor: Element, popup: HTMLElement, { placement, sideOffset }: { placement: PopupPlacement, sideOffset: number }): PopupPosition {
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
    style.setProperty('margin-top', `${sideOffset}px`)
  } else {
    style.setProperty('bottom', 'anchor(top)')
    style.setProperty('top', 'auto')
    style.setProperty('margin-bottom', `${sideOffset}px`)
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

  // The metadata of the contract, read from the placement CSS chose: the layout position, which
  // the entry transition does not transform.
  const read = () => {
    const anchorRect = anchor.getBoundingClientRect()
    const left = popup.offsetLeft
    const top = popup.offsetTop
    const width = popup.offsetWidth
    const height = popup.offsetHeight
    const placed = top >= anchorRect.bottom - sideOffset - 0.5 ? 'bottom' : top + height <= anchorRect.top + sideOffset + 0.5 ? 'top' : top < anchorRect.top ? 'top' : 'bottom'
    const placedAlign = Math.abs(left - anchorRect.left) <= 1 ? 'start' : Math.abs(left + width - anchorRect.right) <= 1 ? 'end' : 'center'
    const availableHeight = Math.max(placed === 'bottom' ? window.innerHeight - PADDING - anchorRect.bottom - sideOffset : anchorRect.top - sideOffset - PADDING, 0)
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
      for (const property of ['position-anchor', 'top', 'bottom', 'left', 'right', 'margin-top', 'margin-bottom', 'translate', 'position-try-fallbacks']) {
        style.removeProperty(property)
      }
    },
  }
}

