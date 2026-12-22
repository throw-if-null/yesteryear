// Feature: the Toggle controller's lifecycle, event and errors. Boundary: createToggle and YesteryearError,
// imported from the native entry in dist/ as a consumer imports them, controlling a stand-in
// for a <button>, because Node has no DOM. Run `npm run build` first.
//
// The criteria that need a browser are play functions in Toggle.stories.ts: toggle-press,
// toggle-keyboard, toggle-programmatic, toggle-disabled, toggle-pressed-look and
// toggle-not-a-button. That importing the entry runs nothing is tested in src/index.test.mjs.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const NATIVE = fileURLToPath(new URL('../../../../dist/', import.meta.url))

assert.ok(existsSync(join(NATIVE, 'index.js')), 'dist/index.js is missing: run `npm run build` first')

const { createToggle, YesteryearError } = await import(new URL('../../../../dist/index.js', import.meta.url).href)

// The parts of an element that a controller can change: its attributes, its own properties and its
// listeners. `listeners` lists the types of the listeners added and not removed yet, either by
// removeEventListener or by the AbortSignal they were added with. A controller that uses any other
// part of an element fails on this stand-in.
//
// Node has no document, so the stand-in reports one: a minimal realm whose window is this
// process's global object, which holds the `CustomEvent` the controller dispatches. A controller
// accepts it because its document has an accessible window (D-42).
const standInDocument = { defaultView: null }
const standInWindow = { document: standInDocument, CustomEvent: globalThis.CustomEvent }
standInDocument.defaultView = standInWindow

class FakeElement extends EventTarget {
  #localName
  #attributes
  #listeners = []

  constructor(localName, attributes = {}) {
    super()
    this.#localName = localName
    this.#attributes = new Map(Object.entries(attributes))
  }

  get localName() {
    return this.#localName
  }

  get ownerDocument() {
    return standInDocument
  }

  getAttribute(name) {
    return this.#attributes.get(name) ?? null
  }

  setAttribute(name, value) {
    this.#attributes.set(name, String(value))
  }

  removeAttribute(name) {
    this.#attributes.delete(name)
  }

  get attributeEntries() {
    return [...this.#attributes]
  }

  addEventListener(type, listener, options) {
    super.addEventListener(type, listener, options)
    const signal = typeof options === 'object' ? options.signal : undefined
    const entry = { type, listener, capture: FakeElement.#capture(options) }
    if (signal?.aborted || this.#indexOf(entry) !== -1) return
    this.#listeners.push(entry)
    signal?.addEventListener('abort', () => this.#forget(entry))
  }

  removeEventListener(type, listener, options) {
    super.removeEventListener(type, listener, options)
    this.#forget({ type, listener, capture: FakeElement.#capture(options) })
  }

  get listeners() {
    return this.#listeners.map(({ type }) => type)
  }

  static #capture(options) {
    return typeof options === 'boolean' ? options : Boolean(options?.capture)
  }

  #indexOf({ type, listener, capture }) {
    return this.#listeners.findIndex(entry => entry.type === type && entry.listener === listener && entry.capture === capture)
  }

  #forget(entry) {
    const index = this.#indexOf(entry)
    if (index !== -1) this.#listeners.splice(index, 1)
  }
}

const toggleButton = (pressed, attributes = {}) =>
  new FakeElement('button', { type: 'button', class: 'y2-button y2-toggle', 'aria-pressed': pressed, ...attributes })

// What a controller can leave on an element. The mark is an own property.
const traces = element => ({
  attributes: element.attributeEntries,
  properties: Reflect.ownKeys(element).map(String),
  listeners: element.listeners,
})

const click = element => element.dispatchEvent(new Event('click'))

// The `detail` of each y2:toggle-change on `element`, from a listener that `listeners` does not
// list, so that `listeners` lists only the controller's.
function changes(element) {
  const details = []
  EventTarget.prototype.addEventListener.call(element, 'y2:toggle-change', event => details.push(event.detail))
  return details
}

function assertYesteryearError(run, category, code) {
  assert.throws(run, error => {
    assert.ok(error instanceof YesteryearError, `expected a YesteryearError, got ${error}`)
    assert.equal(error.category, category)
    assert.equal(error.code, code)
    assert.match(error.message, /\S/)
    return true
  })
}

// Runs `run` with the timer functions of a browser replaced by recorders, and returns the names of
// those it called.
function timersCalledBy(run) {
  const names = ['setTimeout', 'setInterval', 'requestAnimationFrame', 'requestIdleCallback']
  const saved = names.map(name => Object.getOwnPropertyDescriptor(globalThis, name))
  const called = []
  for (const name of names) globalThis[name] = () => called.push(name)
  try {
    run()
  } finally {
    names.forEach((name, index) => {
      if (saved[index]) Object.defineProperty(globalThis, name, saved[index])
      else delete globalThis[name]
    })
  }
  return called
}

// The type errors TypeScript reports in `source`, compiled as a consumer's module beside the native
// entry, with the strictest module resolution.
function typeErrors(source) {
  const file = join(NATIVE, 'consumer.ts')
  const options = {
    strict: true,
    noEmit: true,
    target: ts.ScriptTarget.ES2023,
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    lib: ['lib.es2023.d.ts', 'lib.dom.d.ts'],
    types: [],
    skipDefaultLibCheck: true,
  }
  const host = ts.createCompilerHost(options)
  const { getSourceFile, fileExists, readFile } = host
  host.getSourceFile = (name, languageVersion, ...rest) =>
    name === file ? ts.createSourceFile(name, source, languageVersion) : getSourceFile.call(host, name, languageVersion, ...rest)
  host.fileExists = name => name === file || fileExists.call(host, name)
  host.readFile = name => (name === file ? source : readFile.call(host, name))
  return ts
    .getPreEmitDiagnostics(ts.createProgram([file], options, host))
    .map(diagnostic => ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'))
}

test('lifecycle: two toggles with different markup keep their own state and events [LIB-13]', () => {
  const favorites = toggleButton('false', { 'data-y2-variant': 'ghost', 'data-y2-size': 'icon' })
  const sold = toggleButton('true')
  const favoritesToggle = createToggle(favorites)
  const soldToggle = createToggle(sold)
  const favoritesChanges = changes(favorites)
  const soldChanges = changes(sold)

  assert.deepEqual([favoritesToggle.pressed, soldToggle.pressed], [false, true])

  click(favorites)
  soldToggle.setPressed(false)
  assert.deepEqual([favorites.getAttribute('aria-pressed'), sold.getAttribute('aria-pressed')], ['true', 'false'])
  assert.deepEqual(favoritesChanges, [{ pressed: true }])
  assert.deepEqual(soldChanges, [])

  favoritesToggle.destroy()
  click(sold)
  click(favorites)
  assert.equal(soldToggle.pressed, true)
  assert.equal(favorites.getAttribute('aria-pressed'), 'true')
  assert.deepEqual(soldChanges, [{ pressed: true }])
  assert.deepEqual(favoritesChanges, [{ pressed: true }])
})

test('event: a click writes aria-pressed, then dispatches one y2:toggle-change as D-01 defines it', () => {
  const element = toggleButton('false')
  createToggle(element)
  const seen = []
  EventTarget.prototype.addEventListener.call(element, 'y2:toggle-change', event => seen.push({
    ariaPressed: element.getAttribute('aria-pressed'),
    customEvent: event instanceof CustomEvent,
    target: event.target === element,
    detail: event.detail,
    bubbles: event.bubbles,
    cancelable: event.cancelable,
    composed: event.composed,
  }))

  click(element)

  assert.deepEqual(seen, [{
    ariaPressed: 'true',
    customEvent: true,
    target: true,
    detail: { pressed: true },
    bubbles: true,
    cancelable: false,
    composed: false,
  }])
})

test('lifecycle: a second createToggle raises invalid-state, and the first controller keeps control', () => {
  const element = toggleButton('false')
  const first = createToggle(element)
  const before = traces(element)

  assertYesteryearError(() => createToggle(element), 'invalid-state', 'toggle/already-enhanced')

  assert.deepEqual(traces(element), before)
  const details = changes(element)
  click(element)
  assert.equal(first.pressed, true)
  assert.deepEqual(details, [{ pressed: true }])
})

test('lifecycle: invalid markup raises invalid-markup and leaves the element unchanged', () => {
  const cases = [
    ['no element', null, 'toggle/not-a-button'],
    ['a <div> with aria-pressed', new FakeElement('div', { class: 'y2-toggle', 'aria-pressed': 'false' }), 'toggle/not-a-button'],
    ['a <button> without aria-pressed', new FakeElement('button', { type: 'button' }), 'toggle/invalid-pressed'],
    ['a <button> with aria-pressed="mixed"', toggleButton('mixed'), 'toggle/invalid-pressed'],
    ['a <button> with an empty aria-pressed', toggleButton(''), 'toggle/invalid-pressed'],
  ]
  for (const [name, element, code] of cases) {
    const before = element && traces(element)
    assertYesteryearError(() => createToggle(element), 'invalid-markup', code)
    if (element) assert.deepEqual(traces(element), before, name)
  }
})

test('lifecycle: destroy() leaves no listener, timer, mark or added attribute, and aria-pressed as it is', () => {
  const element = toggleButton('false')
  const before = traces(element)
  let live
  const timers = timersCalledBy(() => {
    const toggle = createToggle(element)
    live = traces(element)
    click(element)
    toggle.setPressed(false)
    click(element)
    toggle.destroy()
  })

  // While the controller lives, the element has its listener and the mark of D-08.
  assert.notDeepEqual(live.listeners, [])
  assert.deepEqual(live.properties.filter(key => !before.properties.includes(key)), ['Symbol(@throw-if-null/yesteryear:toggle)'])
  assert.deepEqual(timers, [])
  assert.deepEqual(traces(element), {
    ...before,
    attributes: before.attributes.map(([name, value]) => [name, name === 'aria-pressed' ? 'true' : value]),
  })
  const details = changes(element)
  click(element)
  assert.equal(element.getAttribute('aria-pressed'), 'true')
  assert.deepEqual(details, [])
})

test('lifecycle: a destroyed handle raises invalid-state, and a second destroy() does nothing', () => {
  const element = toggleButton('true')
  const toggle = createToggle(element)
  toggle.destroy()
  const after = traces(element)

  assertYesteryearError(() => toggle.pressed, 'invalid-state', 'toggle/destroyed')
  assertYesteryearError(() => toggle.setPressed(false), 'invalid-state', 'toggle/destroyed')
  toggle.destroy()

  assert.deepEqual(traces(element), after)
  assert.equal(element.getAttribute('aria-pressed'), 'true')
})

test('lifecycle: after destroy(), createToggle on the same button returns a new handle, and the old one stays destroyed', () => {
  const element = toggleButton('false')
  const old = createToggle(element)
  old.destroy()

  const toggle = createToggle(element)
  const details = changes(element)
  click(element)
  old.destroy()
  click(element)

  assert.equal(toggle.pressed, false)
  assert.deepEqual(details, [{ pressed: true }, { pressed: false }])
  assertYesteryearError(() => old.pressed, 'invalid-state', 'toggle/destroyed')
  assertYesteryearError(() => createToggle(element), 'invalid-state', 'toggle/already-enhanced')
})

test('setPressed raises invalid-argument for a value that is not a boolean, and changes nothing', () => {
  const element = toggleButton('false')
  const toggle = createToggle(element)
  const before = traces(element)

  for (const value of ['true', 1, null, undefined]) {
    assertYesteryearError(() => toggle.setPressed(value), 'invalid-argument', 'toggle/not-a-boolean')
  }

  assert.deepEqual(traces(element), before)
})

test('the declarations type the handle, the event and its detail for a consumer', () => {
  const errors = typeErrors(`
    import { createToggle, type ToggleChangeDetail, type ToggleHandle } from './index.js'

    declare const button: HTMLButtonElement
    const toggle: ToggleHandle = createToggle(button)
    const pressed: boolean = toggle.pressed
    toggle.setPressed(!pressed)
    toggle.destroy()
    createToggle(document.querySelector('.y2-toggle')!)

    button.addEventListener('y2:toggle-change', event => {
      const detail: ToggleChangeDetail = event.detail
      const now: boolean = event.detail.pressed
      void [detail, now]
    })
    document.addEventListener('y2:toggle-change', event => {
      const now: boolean = event.detail.pressed
      void now
    })

    // @ts-expect-error pressed is read-only: setPressed changes it.
    toggle.pressed = true
    // @ts-expect-error setPressed takes a boolean.
    toggle.setPressed('true')
  `)
  assert.deepEqual(errors, [])
})
