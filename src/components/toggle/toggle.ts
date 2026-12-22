import { createControllerLifecycle } from '../../controller-lifecycle/controller-lifecycle.js'
import { controllerRealm } from '../../realm/realm.js'
import { YesteryearError } from '../../yesteryear-error/yesteryear-error.js'

/** The `detail` of the `y2:toggle-change` event. */
export interface ToggleChangeDetail {
  /** Whether the toggle is pressed after the change. */
  readonly pressed: boolean
}

declare global {
  interface GlobalEventHandlersEventMap {
    'y2:toggle-change': CustomEvent<ToggleChangeDetail>
  }
}

/** Controls one toggle. `createToggle` returns it. */
export interface ToggleHandle {
  /** Whether the toggle is pressed, that is, whether its `aria-pressed` is `"true"`. */
  readonly pressed: boolean
  /**
   * Writes `aria-pressed` and dispatches no event. Raises `invalid-argument` `toggle/not-a-boolean`
   * if `pressed` is not a boolean.
   */
  setPressed(pressed: boolean): void
  /**
   * Removes the click listener and the mark. `aria-pressed` keeps its value. A second call does
   * nothing.
   */
  destroy(): void
}

/**
 * Makes a `<button>` with `aria-pressed="true"` or `aria-pressed="false"` a toggle. Each click on it,
 * including the click a browser dispatches for Enter and Space, flips `aria-pressed` and then
 * dispatches `y2:toggle-change` on the button. The event bubbles, is not cancelable and is not
 * composed. A disabled button receives no click. The controller adds no attribute, and it writes
 * `aria-pressed` until `destroy()`.
 *
 * The button may be in any same-origin document or shadow root. Another realm raises
 * `invalid-markup` `yesteryear/unsupported-realm` (D-42). The controller reads the markup once:
 * after creation, change the button, its label or its disabled state by `destroy()` and a new
 * `createToggle` call.
 *
 * Raises a `YesteryearError` and leaves the element as it was:
 *
 * - `invalid-markup` `toggle/not-a-button`: `root` is not a `<button>`.
 * - `invalid-state` `toggle/already-enhanced`: `root` already has a toggle controller.
 * - `invalid-markup` `toggle/invalid-pressed`: `aria-pressed` is missing, or is neither `true` nor
 *   `false`.
 *
 * After `destroy()`, `pressed` and `setPressed()` raise `invalid-state` `toggle/destroyed`.
 */
export function createToggle(root: Element): ToggleHandle {
  if ((root as Element | null | undefined)?.localName !== 'button') {
    throw new YesteryearError('invalid-markup', 'toggle/not-a-button', 'createToggle needs a <button> element.')
  }
  controllerRealm(root)
  const initial = root.getAttribute('aria-pressed')
  if (initial !== 'true' && initial !== 'false') {
    throw new YesteryearError('invalid-markup', 'toggle/invalid-pressed', 'A toggle needs aria-pressed="true" or aria-pressed="false".')
  }
  const lifecycle = createControllerLifecycle(root, 'toggle')
  const isPressed = () => root.getAttribute('aria-pressed') === 'true'
  const write = (pressed: boolean) => root.setAttribute('aria-pressed', String(pressed))

  root.addEventListener('click', () => {
    const pressed = !isPressed()
    write(pressed)
    root.dispatchEvent(new CustomEvent<ToggleChangeDetail>('y2:toggle-change', { bubbles: true, detail: { pressed } }))
  }, { signal: lifecycle.signal })

  return {
    get pressed() {
      lifecycle.assertLive()
      return isPressed()
    },
    setPressed(pressed) {
      lifecycle.assertLive()
      if (typeof pressed !== 'boolean') {
        throw new YesteryearError('invalid-argument', 'toggle/not-a-boolean', 'setPressed takes true or false.')
      }
      write(pressed)
    },
    destroy: lifecycle.destroy,
  }
}
