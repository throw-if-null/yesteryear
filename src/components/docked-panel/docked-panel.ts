import { createControllerLifecycle } from '../../controller-lifecycle/controller-lifecycle.js'
import { controllerRealm } from '../../realm/realm.js'
import { isNode } from '../../realm/realm-dom.js'
import { YesteryearError } from '../../yesteryear-error/yesteryear-error.js'

/** The `detail` of the `y2:docked-panel-close-request` event (D-24). */
export interface DockedPanelCloseRequestDetail {
  /** The gesture that asked for the close. */
  readonly reason: 'escape'
}

declare global {
  interface GlobalEventHandlersEventMap {
    'y2:docked-panel-close-request': CustomEvent<DockedPanelCloseRequestDetail>
  }
}

/** Options of `createDockedPanel`. None are defined today. */
export type DockedPanelOptions = object

/** Controls one docked panel. `createDockedPanel` returns it. */
export interface DockedPanelHandle {
  /**
   * Removes the keydown listener and the mark. The panel keeps its markup. A second call does
   * nothing.
   */
  destroy(): void
}

/**
 * Turns Escape inside a `<section class="y2-chrome y2-docked-panel">` into a close request. The
 * controller adds no close of its own: it dispatches `y2:docked-panel-close-request` on the
 * section, with `detail: { reason: 'escape' }`, and the consumer performs the close. The listener
 * is on the panel, not on `document` or `window` (D-08, LIB-5): an Escape a nested popup, such as
 * an open Select, already handled — its keydown calls `preventDefault()` — does not reach the
 * panel. Focus must rest inside the panel for the keydown to reach it, so an Escape pressed
 * outside the panel does nothing.
 *
 * The panel may be in any same-origin document or shadow root. Another realm raises
 * `invalid-markup` `yesteryear/unsupported-realm` (D-42).
 *
 * Raises a `YesteryearError` before it changes anything:
 *
 * - `invalid-markup` `docked-panel/not-a-section`: `panel` is not a `<section>` element.
 * - `invalid-argument` `docked-panel/invalid-option`: `options` is not an object.
 * - `invalid-state` `docked-panel/already-enhanced`: the panel already has a docked-panel controller.
 *
 * After `destroy()`, the handle's methods raise `invalid-state` `docked-panel/destroyed`.
 */
export function createDockedPanel(panel: Element, options: DockedPanelOptions = {}): DockedPanelHandle {
  if ((panel as Element | null | undefined)?.localName !== 'section') {
    throw new YesteryearError('invalid-markup', 'docked-panel/not-a-section', 'createDockedPanel needs a <section> element.')
  }
  const { window } = controllerRealm(panel)
  if (typeof options !== 'object' || options === null) {
    throw new YesteryearError('invalid-argument', 'docked-panel/invalid-option', 'The options of createDockedPanel must be an object.')
  }
  const lifecycle = createControllerLifecycle(panel, 'docked-panel')
  const { signal } = lifecycle

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return
    if (event.defaultPrevented) return
    const target = event.target
    if (!isNode(window, target) || !panel.contains(target)) return
    panel.dispatchEvent(new CustomEvent<DockedPanelCloseRequestDetail>('y2:docked-panel-close-request', {
      bubbles: true,
      cancelable: false,
      composed: false,
      detail: { reason: 'escape' },
    }))
  }
  panel.addEventListener('keydown', onKeyDown as EventListener, { signal })

  return {
    destroy: lifecycle.destroy,
  }
}