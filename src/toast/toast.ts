import { createControllerLifecycle } from '../controller-lifecycle/controller-lifecycle.js'
import { controllerRealm } from '../realm/realm.js'
import { YesteryearError } from '../yesteryear-error/yesteryear-error.js'

export interface ToastManagerOptions {
  /**
   * The element that holds the toasts. Default: the manager creates a region named
   * "Notifications" with the `y2-toast-viewport` class and appends it to the document body.
   */
  viewport?: Element
  /** How many toasts show at once; toasts beyond it wait hidden until one closes. `0` holds every
   * toast. Default 3. */
  limit?: number
  /**
   * The timeout in milliseconds of a toast that `add` gets no `timeout` of its own; `0` keeps a
   * toast until it is closed. Default 5000.
   */
  timeout?: number
}

export interface ToastOptions {
  /** The title in the toast's title bar. It is written with `textContent`, never as markup. */
  title: string
  /** The text below the title bar, written with `textContent`. */
  description?: string
  /**
   * `'error'` marks the toast, its title, its description and its Close button with
   * `data-y2-type="error"`, which gives the title bar the danger colors.
   */
  type?: 'error'
  /**
   * `'high'` announces the toast through the manager's assertive alert region; a toast without
   * `priority` is announced politely through the status region (D-05). Each announcement carries
   * the title and, when `add` gets one, the description, written with `textContent`.
   */
  priority?: 'high'
  /**
   * The milliseconds until the toast closes by itself; `0` keeps it until Close. The timer pauses
   * while the pointer is over the toast or the toast holds focus, and resumes with the remaining
   * time. A toast held over the limit starts its timer when it is shown. Default: the manager's
   * `timeout`.
   */
  timeout?: number
}

export interface ToastRef {
  /** Identifies the toast for `close()`. */
  readonly id: number
  /** Closes the toast. Closing a toast that has closed already does nothing. */
  close(): void
}

export interface ToastManagerHandle {
  /** The viewport: the element the caller supplied, or the one the manager created. */
  readonly viewport: Element
  /** Shows a toast newest and nearest the corner, and returns the handle that closes it. */
  add(options: ToastOptions): ToastRef
  /**
   * Closes the toast with the id. Raises `invalid-argument` `toast/unknown-id` when no live toast
   * of this manager has the id.
   */
  close(id: number): void
  /**
   * Stops every timer, removes every toast, the announcement regions and the viewport the manager
   * created, and removes the mark. A second call does nothing. Afterwards `add`, `close` and
   * `viewport` raise `invalid-state` `toast/destroyed`.
   */
  destroy(): void
}

/** One live toast of a manager: its node, its timer state and whether it is shown or held. */
interface ToastRecord {
  id: number
  element: HTMLElement
  /** The effective timeout: `0` keeps the toast until Close. */
  timeout: number
  /** The time left when the timer is paused; the full timeout while it runs. */
  remaining: number
  /** The id of the running timeout, or `undefined` while the timer is paused. */
  timer: number | undefined
  /** When the running timeout would close the toast. */
  deadline: number
  /** Whether the pointer is over the toast. */
  hovered: boolean
  /** Whether the toast holds focus. */
  focused: boolean
  /** Whether the toast is shown; a toast over the limit waits until it is. */
  shown: boolean
  /** Whether the toast has closed; a closed toast ignores its pause and resume listeners. */
  closed: boolean
}

const DEFAULT_LIMIT = 3
const DEFAULT_TIMEOUT = 5000

const isElement = (value: unknown): value is Element =>
  Object.prototype.toString.call(value).endsWith('Element]')

const isTimeout = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0

/** The close glyph of every window-like surface, documented in .storybook-native/Window.mdx. */
function closeGlyph(document: Document): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 16 16')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-linecap', 'square')
  svg.setAttribute('stroke-width', '2.5')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', 'M4 4l8 8M12 4l-8 8')
  svg.append(path)
  return svg
}

/** The viewport the manager creates when the caller supplies none (D-05: a named region). */
function createViewport(document: Document): HTMLElement {
  const viewport = document.createElement('div')
  viewport.className = 'y2-toast-viewport'
  viewport.setAttribute('role', 'region')
  viewport.setAttribute('aria-label', 'Notifications')
  viewport.setAttribute('tabindex', '0')
  document.body.append(viewport)
  return viewport
}

/**
 * The milliseconds the exit transition of a toast runs, read from its computed style. Zero means
 * no transition runs, for example under `prefers-reduced-motion` or with `--y2-duration: 0s`, and
 * the toast is removed at once.
 */
function exitMs(window: Window, element: HTMLElement): number {
  const style = window.getComputedStyle(element)
  const max = (value: string) => Math.max(0, ...value.split(',').map(part => Number.parseFloat(part) || 0))
  return Math.round((max(style.transitionDuration) + max(style.transitionDelay)) * 1000)
}

/**
 * The announcement presentation of a manager (UI-039.2): two visually hidden live regions beside
 * the toasts. Announcing replaces the content of the region the priority chooses, so the region
 * holds the newest message and never an older one, and the manager never moves focus. D-05: polite
 * by default, assertive for a high-priority toast.
 */
function createAnnouncement(viewport: Element) {
  const document = viewport.ownerDocument
  const alert = document.createElement('div')
  alert.className = 'y2-toast-announce'
  alert.setAttribute('role', 'alert')
  alert.setAttribute('aria-live', 'assertive')
  alert.setAttribute('aria-atomic', 'true')
  const status = document.createElement('div')
  status.className = 'y2-toast-announce'
  status.setAttribute('role', 'status')
  status.setAttribute('aria-live', 'polite')
  status.setAttribute('aria-atomic', 'true')
  viewport.append(alert, status)
  const write = (region: HTMLElement, title: string, description?: string) => {
    const titleNode = document.createElement('div')
    titleNode.textContent = title
    const nodes = [titleNode]
    if (description !== undefined) {
      const descriptionNode = document.createElement('div')
      descriptionNode.textContent = description
      nodes.push(descriptionNode)
    }
    // The region persists and its content is replaced: a screen reader announces the new message
    // and never re-reads the previous one. `textContent`, never markup.
    region.replaceChildren(...nodes)
  }
  return {
    alert(title: string, description?: string) {
      write(alert, title, description)
    },
    status(title: string, description?: string) {
      write(status, title, description)
    },
    remove() {
      alert.remove()
      status.remove()
    },
  }
}

/**
 * Creates a toast manager that shows toasts in a viewport: the newest nearest the corner, up to
 * `limit` at once, each with a title bar (its title and a Close button) and its description below.
 * `type: 'error'` gives the title bar the danger colors, and `timeout: 0` keeps a toast until the
 * user activates Close. A toast closes by itself after its timeout, which pauses while the pointer
 * is over it or it holds focus.
 *
 * Every toast is announced through a live region the manager also creates with the viewport: a
 * polite `status` region, an assertive `alert` region for a `priority: 'high'` toast (D-05). A
 * region persists and its content is replaced, so a screen reader announces the newest message and
 * never re-reads an older one, and the manager never moves focus.
 *
 * The manager owns the viewport, the announcement regions and the toast nodes: it creates them
 * when it must (the viewport, when no `viewport` option is given, the two regions, and every
 * toast) and removes them in `destroy()`. Message texts are written with `textContent`, never as
 * markup. It installs no listener outside its own
 * nodes, no global handler and no timer that outlives it, and nothing runs when the module is
 * imported.
 *
 * The viewport may be in any same-origin document or shadow root: every node the manager creates
 * belongs to that document and its timers run in that window. Another realm raises
 * `invalid-markup` `yesteryear/unsupported-realm` (D-42). The manager owns the toasts it added:
 * add and close them through the handle, and change the viewport itself only after `destroy()`.
 *
 * Raises a `YesteryearError` and leaves the DOM as it was:
 *
 * - `invalid-argument` `toast/invalid-option`: `options` is not an object, `limit` is not a
 *   non-negative integer, or `timeout` is not a non-negative number.
 * - `invalid-markup` `toast/not-an-element`: the `viewport` option is not an element.
 * - `invalid-state` `toast/already-enhanced`: the viewport already has a toast manager.
 */
export function createToastManager(options: ToastManagerOptions = {}): ToastManagerHandle {
  if (typeof options !== 'object' || options === null) {
    throw new YesteryearError('invalid-argument', 'toast/invalid-option', 'The options of createToastManager must be an object.')
  }
  const { viewport, limit = DEFAULT_LIMIT, timeout: defaultTimeout = DEFAULT_TIMEOUT } = options
  if (!(Number.isInteger(limit) && limit >= 0)) {
    throw new YesteryearError('invalid-argument', 'toast/invalid-option', 'limit must be a non-negative integer.')
  }
  if (!isTimeout(defaultTimeout)) {
    throw new YesteryearError('invalid-argument', 'toast/invalid-option', 'timeout must be a non-negative number of milliseconds.')
  }
  if (viewport !== undefined && !isElement(viewport)) {
    throw new YesteryearError('invalid-markup', 'toast/not-an-element', 'createToastManager needs an element as its viewport.')
  }

  const { document, window } = controllerRealm(viewport ?? globalThis.document.documentElement)
  const ownsViewport = viewport === undefined
  const viewportElement = viewport ?? createViewport(document)

  const records = new Map<number, ToastRecord>()
  const exitTimers = new Set<number>()
  let nextId = 1

  const stopTimer = (record: ToastRecord) => {
    if (record.timer !== undefined) {
      window.clearTimeout(record.timer)
      record.timer = undefined
    }
  }

  const startTimer = (record: ToastRecord, ms: number) => {
    record.remaining = ms
    record.deadline = Date.now() + ms
    record.timer = window.setTimeout(() => {
      record.timer = undefined
      closeToast(record)
    }, ms)
  }

  const pauseTimer = (record: ToastRecord) => {
    if (record.timer === undefined) return
    record.remaining = Math.max(0, record.deadline - Date.now())
    stopTimer(record)
  }

  const resumeTimer = (record: ToastRecord) => {
    if (record.closed || record.timer !== undefined || !record.shown || record.hovered || record.focused) return
    startTimer(record, record.remaining)
  }

  /** Shows the oldest toast that the limit holds, whose timer starts when it appears. */
  const releaseHeld = () => {
    for (const record of records.values()) {
      if (record.shown) continue
      record.shown = true
      record.element.hidden = false
      if (record.timeout > 0) startTimer(record, record.timeout)
      return
    }
  }

  const closeToast = (record: ToastRecord) => {
    if (record.closed) return
    record.closed = true
    stopTimer(record)
    records.delete(record.id)
    if (record.shown) {
      // D-13: a closing toast gets hidden. Where the browser keeps it rendered while `display`
      // transitions to none (the `allow-discrete` floor behavior), the node goes when the exit
      // transition ends; where none runs (Firefox, reduced motion, a zero `--y2-duration`), it
      // goes at once (D-05: the close works without the transition). A toast that the limit holds
      // was never rendered, so there is nothing to fade out.
      record.element.hidden = true
      const ms = record.element.getAnimations().length > 0 ? exitMs(window, record.element) : 0
      if (ms === 0) record.element.remove()
      else {
        const timer = window.setTimeout(() => record.element.remove(), ms)
        exitTimers.add(timer)
      }
      releaseHeld()
    } else {
      record.element.remove()
    }
  }

  const lifecycle = createControllerLifecycle(viewportElement, 'toast', () => {
    for (const record of records.values()) {
      stopTimer(record)
      record.element.remove()
    }
    records.clear()
    for (const timer of exitTimers) window.clearTimeout(timer)
    exitTimers.clear()
    announcement.remove()
  })

  // The lifecycle check raises before the manager changes the DOM (docs/controller-lifecycle.md),
  // so the announcement regions are created after it.
  const announcement = createAnnouncement(viewportElement)

  return {
    get viewport() {
      lifecycle.assertLive()
      return viewportElement
    },
    add(options) {
      lifecycle.assertLive()
      if (typeof options !== 'object' || options === null) {
        throw new YesteryearError('invalid-argument', 'toast/invalid-toast', 'The options of add must be an object.')
      }
      const { title: titleText, description, type, priority, timeout } = options
      if (typeof titleText !== 'string') {
        throw new YesteryearError('invalid-argument', 'toast/invalid-toast', 'add needs a string title.')
      }
      if (description !== undefined && typeof description !== 'string') {
        throw new YesteryearError('invalid-argument', 'toast/invalid-toast', 'The description of add must be a string.')
      }
      if (type !== undefined && type !== 'error') {
        throw new YesteryearError('invalid-argument', 'toast/invalid-toast', 'The type of add must be "error".')
      }
      if (priority !== undefined && priority !== 'high') {
        throw new YesteryearError('invalid-argument', 'toast/invalid-toast', 'The priority of add must be "high".')
      }
      if (timeout !== undefined && !isTimeout(timeout)) {
        throw new YesteryearError('invalid-argument', 'toast/invalid-toast', 'The timeout of add must be a non-negative number of milliseconds.')
      }
      const toastTimeout = timeout ?? defaultTimeout

      const element = document.createElement('div')
      element.className = 'y2-chrome y2-toast'
      const titlebar = document.createElement('div')
      titlebar.className = 'y2-chrome-titlebar'
      const title = document.createElement('h2')
      title.className = 'y2-chrome-title'
      title.textContent = titleText
      const close = document.createElement('button')
      close.type = 'button'
      close.className = 'y2-button'
      close.setAttribute('data-y2-variant', 'ghost')
      close.setAttribute('data-y2-size', 'icon-sm')
      close.setAttribute('aria-label', 'Close')
      close.append(closeGlyph(document))
      if (type !== undefined) {
        element.setAttribute('data-y2-type', type)
        title.setAttribute('data-y2-type', type)
        close.setAttribute('data-y2-type', type)
      }
      titlebar.append(title, close)
      element.append(titlebar)
      if (description !== undefined) {
        const text = document.createElement('p')
        text.className = 'y2-toast-description'
        text.textContent = description
        if (type !== undefined) text.setAttribute('data-y2-type', type)
        element.append(text)
      }

      const record: ToastRecord = {
        id: nextId,
        element,
        timeout: toastTimeout,
        remaining: toastTimeout,
        timer: undefined,
        deadline: 0,
        hovered: false,
        focused: false,
        shown: true,
        closed: false,
      }
      close.addEventListener('click', () => closeToast(record))
      element.addEventListener('pointerenter', () => {
        record.hovered = true
        pauseTimer(record)
      })
      element.addEventListener('pointerleave', () => {
        record.hovered = false
        resumeTimer(record)
      })
      element.addEventListener('focusin', () => {
        record.focused = true
        pauseTimer(record)
      })
      element.addEventListener('focusout', event => {
        if (record.element.contains(event.relatedTarget as Node | null)) return
        record.focused = false
        resumeTimer(record)
      })
      element.hidden = false
      viewportElement.prepend(element)
      records.set(record.id, record)
      // D-05: polite by default, assertive for a high-priority toast. The region's content is
      // replaced, so an older message is never announced again (UI-039.2).
      if (priority === 'high') announcement.alert(titleText, description)
      else announcement.status(titleText, description)
      // The new toast is shown; if the stack grows past the limit, the oldest shown toast — with
      // `limit: 0` the new toast itself — waits hidden until one closes (D-05: older toasts beyond
      // the limit wait). A held toast's timer starts when it is shown, not when it is added.
      const shown = [...records.values()].filter(live => live.shown)
      if (shown.length > limit) {
        const held = shown[0]
        held.shown = false
        held.element.hidden = true
        stopTimer(held)
      }
      if (record.shown && toastTimeout > 0) startTimer(record, toastTimeout)
      nextId += 1
      return {
        id: record.id,
        close() {
          lifecycle.assertLive()
          closeToast(record)
        },
      }
    },
    close(id) {
      lifecycle.assertLive()
      const record = records.get(id)
      if (!record) {
        throw new YesteryearError('invalid-argument', 'toast/unknown-id', `No live toast of this manager has the id ${id}.`)
      }
      closeToast(record)
    },
    destroy() {
      lifecycle.destroy()
      // The viewport the manager created goes after the crosscut's cleanup and mark removal.
      if (ownsViewport) viewportElement.remove()
    },
  }
}
