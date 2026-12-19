import { YesteryearError } from '../yesteryear-error/yesteryear-error.js'

/**
 * The document and window of the element a controller controls. A controller accepts an element
 * from any same-origin document or shadow root, and every listener, geometry read, focus lookup
 * and node it creates belongs to that element's realm, not to the realm of the module.
 */
export interface ControllerRealm {
  /** The element's `ownerDocument`. */
  readonly document: Document
  /** The document's `defaultView`, the window the controller listens on and measures. */
  readonly window: Window
}

/**
 * Resolves the realm of `root` and validates it. A document whose window is missing or
 * inaccessible is not supported: a cross-origin frame's document, or a detached one such as
 * `document.implementation.createHTMLDocument()` returns. It raises `invalid-markup`
 * `yesteryear/unsupported-realm` before the controller changes anything (D-42).
 */
export function controllerRealm(root: Element): ControllerRealm {
  try {
    const document = root.ownerDocument
    const window = document.defaultView
    // A cross-origin document's window throws on access, and a detached document has none.
    if (window !== null && window.document === document) return { document, window }
  } catch {
    // The access crossed an origin boundary.
  }
  throw new YesteryearError('invalid-markup', 'yesteryear/unsupported-realm', 'The element is not in a same-origin document with a window.')
}
