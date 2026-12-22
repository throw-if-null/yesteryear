// Cross-engine listener evidence for the browser suites (UI-073): an in-page wrapper around
// EventTarget's addEventListener and removeEventListener, installed before any package import, so
// a controller's listener adds and removals are observed in every engine rather than through
// Chromium's DevTools Protocol alone.
//
// Each suite's openPage calls installListeners(context) before it creates the page. A snapshot
// then reads, per expression, the event types of the listeners still active on that target. A
// listener removed through its AbortSignal counts as removed: the browser removes it without
// calling removeEventListener.

/** The init script. Runs in every frame of the page before any page script. */
export function listenerRegistry() {
  const ids = new WeakMap()
  let next = 0
  const entries = []
  const add = EventTarget.prototype.addEventListener
  const remove = EventTarget.prototype.removeEventListener
  const idOf = target => {
    if (!ids.has(target)) ids.set(target, next++)
    return ids.get(target)
  }
  EventTarget.prototype.addEventListener = function (type, listener, options) {
    const entry = { target: idOf(this), type, listener, active: true }
    entries.push(entry)
    const signal = typeof options === 'object' && options !== null ? options.signal : undefined
    if (signal instanceof AbortSignal) {
      if (signal.aborted) entry.active = false
      // The original add: the registry must not record its own bookkeeping listener.
      else add.call(signal, 'abort', () => { entry.active = false }, { once: true })
    }
    return add.call(this, type, listener, options)
  }
  EventTarget.prototype.removeEventListener = function (type, listener, ...rest) {
    const target = idOf(this)
    for (let index = entries.length - 1; index >= 0; index -= 1) {
      const entry = entries[index]
      if (entry.active && entry.target === target && entry.type === type && entry.listener === listener) {
        entry.active = false
        break
      }
    }
    return remove.call(this, type, listener, ...rest)
  }
  window.__listenerRegistry = {
    /** The sorted event types of the listeners still active on `target`. */
    of(target) {
      const id = ids.get(target)
      if (id === undefined) return []
      return entries.filter(entry => entry.active && entry.target === id).map(entry => entry.type).sort()
    },
  }
}

/** Installs the registry on a context before its page opens, as addInitScript does. */
export const installListeners = context => context.addInitScript(listenerRegistry)

/**
 * The sorted event types of the listeners still active on each target expression, as an object
 * keyed by the expression. Throws when the registry is not installed: a suite that cannot observe
 * listeners fails or skips explicitly, never passes on a null comparison.
 */
export async function listenerSnapshot(page, expressions) {
  const installed = await page.evaluate(() => typeof window.__listenerRegistry === 'object')
  if (!installed) throw new Error('the listener registry is not installed: call installListeners(context) in openPage')
  return page.evaluate(expressions => Object.fromEntries(expressions.map(expression => {
    const target = new Function(`return (${expression})`)()
    return [expression, window.__listenerRegistry.of(target)]
  })), expressions)
}
