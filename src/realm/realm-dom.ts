/**
 * The realm-aware DOM reads the popup controllers share: a check or a lookup against the element's
 * own document and window, never the module's. It is an internal crosscut, not exported from
 * `src/index.ts`.
 */

/**
 * The element that holds focus in `document`, descending into shadow roots: `activeElement`
 * stops at a shadow host, and the controller of an element inside the shadow root needs the
 * element within it.
 */
export function activeElementOf(document: Document): Element | null {
  let active = document.activeElement
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement
  return active
}

/** Whether `value` is a `Node` of the realm, so the check holds for another document's nodes. */
export function isNode(window: Window, value: unknown): value is Node {
  return value instanceof (window as Window & typeof globalThis).Node
}

/** Whether `value` is an `Element` of the realm, so the check holds for another document's elements. */
export function isElement(window: Window, value: unknown): value is Element {
  return value instanceof (window as Window & typeof globalThis).Element
}
