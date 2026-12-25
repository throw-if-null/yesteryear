import { createControllerLifecycle } from '../../controller-lifecycle/controller-lifecycle.js'
import { controllerRealm } from '../../realm/realm.js'
import { YesteryearError } from '../../yesteryear-error/yesteryear-error.js'

/** Controls one password input. `createPasswordInput` returns it. */
export interface PasswordInputHandle {
  /** Whether the password is currently visible, that is, whether the input's type is `text`. */
  readonly visible: boolean
  /**
   * Sets whether the password is visible: writes the input's type (`password` ↔ `text`),
   * `aria-pressed` on the toggle and its `aria-label`. Dispatches no event. Raises
   * `invalid-argument` `password-input/not-a-boolean` if `visible` is not a boolean.
   */
  setVisible(visible: boolean): void
  /**
   * Flips the visibility, the programmatic equivalent of clicking the toggle. Dispatches no
   * event.
   */
  toggle(): void
  /**
   * Removes the click listener and the mark. The input's type and `aria-pressed` keep their
   * values, and the toggle's `aria-label` returns to the text it carried at creation. A second
   * call does nothing.
   */
  destroy(): void
}

/**
 * Makes an element with `y2-password-input` a password input. It wires the required toggle, a
 * `<button type="button">` with class `y2-password-input-toggle` carrying `aria-pressed="true"`
 * or `aria-pressed="false"`; both icons (`data-y2-icon="show"` and `data-y2-icon="hide"`) live in
 * the markup. The wrapper may be composed with `y2-input-group` for the framed look; a bare
 * `y2-password-input` wrapper also works.
 *
 * The element may be in any same-origin document or shadow root. Another realm raises
 * `invalid-markup` `yesteryear/unsupported-realm` (D-42). The controller reads the markup once:
 * after creation, change the input, the toggle or its label by `destroy()` and a new
 * `createPasswordInput` call.
 *
 * Clicking the toggle (and Enter or Space, which the browser turns into a click) flips the
 * input's type between `password` and `text`, flips the toggle's `aria-pressed`, and swaps its
 * `aria-label` between `"Show password"` and `"Hide password"`. The value, the text selection and
 * the focus survive the flip. A disabled or readonly input is left alone: the controller changes
 * only the type, and the input keeps its own semantics.
 *
 * The controller never reads, logs or stores the input's value; only the browser's own type
 * change touches it. It dispatches no `y2:` event (D-24): the native click and `aria-pressed`
 * carry the transition.
 *
 * Raises a `YesteryearError` and leaves the element as it was:
 *
 * - `invalid-markup` `password-input/not-a-password-input`: `root` is not an element carrying `y2-password-input`.
 * - `invalid-markup` `yesteryear/unsupported-realm`: the element belongs to an unsupported realm (D-42).
 * - `invalid-markup` `password-input/missing-input`: the wrapper holds no `<input class="y2-input">` whose `type` is `password` or `text`.
 * - `invalid-markup` `password-input/not-a-button`: the toggle is missing or is not a `<button type="button">`.
 * - `invalid-markup` `password-input/invalid-pressed`: the toggle's `aria-pressed` is missing or neither `true` nor `false`.
 * - `invalid-state` `password-input/already-enhanced`: `root` already has a password-input controller.
 * - `invalid-argument` `password-input/not-a-boolean`: `setVisible()` gets a value that is not a boolean.
 *
 * After `destroy()`, `visible`, `setVisible()` and `toggle()` raise `invalid-state` `password-input/destroyed`.
 */
export function createPasswordInput(root: Element): PasswordInputHandle {
  if (!root || typeof root.getAttribute !== 'function' || !String(root.getAttribute('class') ?? '').split(/\s+/).includes('y2-password-input')) {
    throw new YesteryearError('invalid-markup', 'password-input/not-a-password-input', 'needs y2-password-input.')
  }
  const realm = controllerRealm(root)
  const input = root.querySelector('input.y2-input') as (HTMLInputElement | null)
  if (!input || (input.type !== 'password' && input.type !== 'text')) {
    throw new YesteryearError('invalid-markup', 'password-input/missing-input', 'needs an input.')
  }
  const toggle = root.querySelector('.y2-password-input-toggle') as (HTMLElement | null)
  if (!toggle || !(toggle.localName === 'button' && toggle.getAttribute('type') === 'button')) {
    throw new YesteryearError('invalid-markup', 'password-input/not-a-button', 'A password-input toggle must be a <button type="button">.')
  }
  const initialPressed = toggle.getAttribute('aria-pressed')
  if (initialPressed !== 'true' && initialPressed !== 'false') {
    throw new YesteryearError('invalid-markup', 'password-input/invalid-pressed', 'bad pressed.')
  }

  const originalLabel = toggle.getAttribute('aria-label') ?? ''

  const lifecycle = createControllerLifecycle(root, 'password-input', () => {
    toggle.setAttribute('aria-label', originalLabel)
  })

  let pointerActivation = false
  toggle.addEventListener('pointerdown', () => { pointerActivation = true }, { signal: lifecycle.signal })
  toggle.addEventListener('keydown', () => { pointerActivation = false }, { signal: lifecycle.signal })

  const isVisible = () => (input as HTMLInputElement).type === 'text'

  const apply = (visible: boolean) => {
    const inp = input as HTMLInputElement
    const wasActive = realm.document.activeElement
    const start = inp.selectionStart
    const end = inp.selectionEnd
    const direction = inp.selectionDirection
    inp.type = visible ? 'text' : 'password'
    if (wasActive === inp || (pointerActivation && wasActive === toggle)) inp.focus()
    pointerActivation = false
    try {
      if (start !== null && end !== null) inp.setSelectionRange(start, end, direction ?? 'none')
    } catch {
      // Some input types do not support selection ranges; ignore.
    }
    toggle.setAttribute('aria-pressed', String(visible))
    toggle.setAttribute('aria-label', visible ? 'Hide password' : 'Show password')
  }

  toggle.addEventListener('click', () => {
    apply(!isVisible())
  }, { signal: lifecycle.signal })

  return {
    get visible() {
      lifecycle.assertLive()
      return isVisible()
    },
    setVisible(visible) {
      lifecycle.assertLive()
      if (typeof visible !== 'boolean') {
        throw new YesteryearError('invalid-argument', 'password-input/not-a-boolean', 'setVisible takes true or false.')
      }
      apply(visible)
    },
    toggle() {
      lifecycle.assertLive()
      apply(!isVisible())
    },
    destroy: lifecycle.destroy,
  }
}