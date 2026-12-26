import { YesteryearError } from '../yesteryear-error/yesteryear-error.js'

/**
 * The lifecycle parts that every native controller shares, as `docs/controller-lifecycle.md` states
 * them for every controller: the mark of one controller per element, the `AbortController` listener
 * group, the destroyed guard and the idempotent `destroy()`. A controller validates its element, its
 * markup and its options first and calls this last, before it adds listeners or writes state, so a
 * call that raises leaves the element as it was (D-08).
 */
export interface ControllerLifecycle {
  /** The signal that every listener the controller adds is registered with. */
  readonly signal: AbortSignal
  /** Raises `invalid-state` `<component>/destroyed` after `destroy()`. */
  assertLive(): void
  /**
   * The one door a controller registers event listeners through. It forwards `capture`, `passive`
   * and `once`, and always binds the lifecycle's signal, so `destroy()` removes every listener the
   * controller added. A raw `addEventListener` in a component family fails architecture-check (D-57).
   */
  listen(target: EventTarget, type: string, handler: EventListenerOrEventListenerObject, options?: AddEventListenerOptions): void
  /**
   * Runs the cleanup the controller passed, aborts the listeners and removes the mark. A second
   * call does nothing.
   */
  destroy(): void
}

export function createControllerLifecycle(
  root: Element,
  component: string,
  onDestroy?: () => void,
): ControllerLifecycle {
  const mark = Symbol.for(`@throw-if-null/yesteryear:${component}`)
  if (Object.hasOwn(root, mark)) {
    throw new YesteryearError('invalid-state', `${component}/already-enhanced`, `This element already has a ${component} controller.`)
  }
  const listeners = new AbortController()
  let destroyed = false
  Object.defineProperty(root, mark, { value: true, configurable: true })
  return {
    signal: listeners.signal,
    assertLive() {
      if (destroyed) {
        throw new YesteryearError('invalid-state', `${component}/destroyed`, `This ${component} controller is destroyed.`)
      }
    },
    listen(target, type, handler, options) {
      target.addEventListener(type, handler, { ...options, signal: listeners.signal })
    },
    destroy() {
      if (destroyed) return
      destroyed = true
      onDestroy?.()
      listeners.abort()
      Reflect.deleteProperty(root, mark)
    },
  }
}
