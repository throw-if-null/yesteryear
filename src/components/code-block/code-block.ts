import { createControllerLifecycle } from '../../controller-lifecycle/controller-lifecycle.js'
import { controllerRealm } from '../../realm/realm.js'
import { YesteryearError } from '../../yesteryear-error/yesteryear-error.js'

/** Controls one code block. `createCodeBlock` returns it. */
export interface CodeBlockHandle {
  /** Whether wrapping is enabled, that is, whether the root carries `data-y2-wrap`. */
  readonly wrapped: boolean
  /**
   * Writes `aria-pressed` on the wrap control and `data-y2-wrap` on the root. Raises
   * `invalid-argument` `code-block/not-a-boolean` if `wrapped` is not a boolean.
   */
  setWrapped(wrapped: boolean): void
  /**
   * Removes the listeners and the mark, clears the copy timer and restores the status element's
   * original text. `aria-pressed` and `data-y2-wrap` keep their values. A second call does
   * nothing.
   */
  destroy(): void
}


/**
 * Makes an element with `y2-code-block` a code block. It wires the optional copy and wrap
 * controls; both are `<button type="button">`s already in the markup, and neither is required.
 *
 * The element may be in any same-origin document or shadow root. Another realm raises
 * `invalid-markup` `yesteryear/unsupported-realm` (D-42). The controller reads the markup once:
 * after creation, change the code, its lines or its controls by `destroy()` and a new
 * `createCodeBlock` call.
 *
 * Raises a `YesteryearError` and leaves the element as it was:
 *
 * - `invalid-markup` `code-block/not-a-code-block`: `root` is not an element carrying `y2-code-block`.
 * - `invalid-markup` `yesteryear/unsupported-realm`: the element belongs to an unsupported realm.
 * - `invalid-markup` `code-block/missing-code`: the required `.y2-code-block-pre > .y2-code-block-code` part is missing.
 * - `invalid-markup` `code-block/not-a-button`: a copy or wrap control is not a `<button type="button">`.
 * - `invalid-markup` `code-block/missing-status`: a copy button is present without `.y2-code-block-status`.
 * - `invalid-markup` `code-block/invalid-pressed`: a wrap button's `aria-pressed` is missing or neither `true` nor `false`.
 * - `invalid-state` `code-block/already-enhanced`: `root` already has a code-block controller.
 * - `invalid-argument` `code-block/not-a-boolean`: `setWrapped()` gets a value that is not a boolean.
 *
 * After `destroy()`, `wrapped` and `setWrapped()` raise `invalid-state` `code-block/destroyed`.
 */
export function createCodeBlock(root: Element): CodeBlockHandle {
  if (!root || typeof root.getAttribute !== 'function' || !String(root.getAttribute('class') ?? '').split(/\s+/).includes('y2-code-block')) {
    throw new YesteryearError('invalid-markup', 'code-block/not-a-code-block', 'needs y2-code-block.')
  }
  const realm = controllerRealm(root)
  const code = root.querySelector('.y2-code-block-pre > .y2-code-block-code')
  if (!code) {
    throw new YesteryearError('invalid-markup', 'code-block/missing-code', 'needs code.')
  }
  const copyButton = root.querySelector('.y2-code-block-copy')
  const wrapButton = root.querySelector('.y2-code-block-wrap')

  if (copyButton && !(copyButton.localName === 'button' && copyButton.getAttribute('type') === 'button')) {
    throw new YesteryearError('invalid-markup', 'code-block/not-a-button', 'A code-block control must be a <button type="button">.')
  }
  if (wrapButton && !(wrapButton.localName === 'button' && wrapButton.getAttribute('type') === 'button')) {
    throw new YesteryearError('invalid-markup', 'code-block/not-a-button', 'A code-block control must be a <button type="button">.')
  }
  const status = root.querySelector('.y2-code-block-status')
  if (copyButton && !status) {
    throw new YesteryearError('invalid-markup', 'code-block/missing-status', 'missing status.')
  }
  if (wrapButton) {
    const initial = wrapButton.getAttribute('aria-pressed')
    if (initial !== 'true' && initial !== 'false') {
      throw new YesteryearError('invalid-markup', 'code-block/invalid-pressed', 'bad pressed.')
    }
  }

  let timer: number | null = null
  let destroyedFlag = false
  const originalStatusText = status ? (status.textContent ?? '') : ''

  const lifecycle = createControllerLifecycle(root, 'code-block', () => {
    destroyedFlag = true
    if (timer !== null) {
      realm.window.clearTimeout(timer)
      timer = null
    }
    if (status) status.textContent = originalStatusText
  })

  if (copyButton) {
    copyButton.addEventListener('click', () => {
      if (timer !== null) {
        realm.window.clearTimeout(timer)
        timer = null
      }
      const lines = Array.from(root.querySelectorAll('.y2-code-block-line'))
      const source = lines.length > 0
        ? lines.map((line) => line.textContent ?? '').join('\n')
        : (code.textContent ?? '')

      const clipboard = (realm.window as unknown as { navigator?: { clipboard?: { writeText?: (text: string) => unknown } } }).navigator?.clipboard
      const writeText = clipboard?.writeText
      if (typeof writeText !== 'function') {
        if (status) status.textContent = 'Copy failed'
        timer = realm.window.setTimeout(() => {
          if (destroyedFlag) return
          if (status) status.textContent = originalStatusText
        }, 2000)
        return
      }

      let result: unknown
      try {
        result = writeText.call(clipboard, source)
      } catch {
        result = Promise.reject()
      }
      Promise.resolve(result)
        .then(() => {
          if (destroyedFlag) return
          if (status) status.textContent = 'Copied'
          timer = realm.window.setTimeout(() => {
            if (destroyedFlag) return
            if (status) status.textContent = originalStatusText
          }, 2000)
        })
        .catch(() => {
          if (destroyedFlag) return
          if (status) status.textContent = 'Copy failed'
          timer = realm.window.setTimeout(() => {
            if (destroyedFlag) return
            if (status) status.textContent = originalStatusText
          }, 2000)
        })
    }, { signal: lifecycle.signal })
  }

  if (wrapButton) {
    wrapButton.addEventListener('click', () => {
      const next = wrapButton.getAttribute('aria-pressed') !== 'true'
      wrapButton.setAttribute('aria-pressed', String(next))
      if (next) root.setAttribute('data-y2-wrap', '')
      else root.removeAttribute('data-y2-wrap')
    }, { signal: lifecycle.signal })
  }

  const isWrapped = () => {
    if (wrapButton) return wrapButton.getAttribute('aria-pressed') === 'true'
    return root.hasAttribute('data-y2-wrap')
  }

  return {
    get wrapped() {
      lifecycle.assertLive()
      return isWrapped()
    },
    setWrapped(wrapped) {
      lifecycle.assertLive()
      if (typeof wrapped !== 'boolean') {
        throw new YesteryearError('invalid-argument', 'code-block/not-a-boolean', 'not a boolean.')
      }
      if (wrapButton) wrapButton.setAttribute('aria-pressed', String(wrapped))
      if (wrapped) root.setAttribute('data-y2-wrap', '')
      else root.removeAttribute('data-y2-wrap')
    },
    destroy: lifecycle.destroy,
  }
}
