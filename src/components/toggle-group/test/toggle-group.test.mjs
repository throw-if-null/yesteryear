// Feature: the native ToggleGroup controller. Boundary: createToggleGroup and YesteryearError, imported
// from the native entry in dist/ as a consumer imports them, controlling stand-ins for a
// group and its toggles, because Node has no DOM. Run `npm run build` first.
//
// The criteria that need a browser — the disabled toggles receiving no click, the real focus of the
// arrow keys and Tab, and the looks — are play functions in ToggleGroup.stories.ts:
// single-selection, deselect-to-empty, multiple, group-disabled and arrow-focus. That importing the
// entry runs nothing is tested in src/index.test.mjs.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const NATIVE = fileURLToPath(new URL('../../../../dist/', import.meta.url))

assert.ok(existsSync(join(NATIVE, 'index.js')), 'dist/index.js is missing: run `npm run build` first')

const { createToggleGroup, YesteryearError } = await import(new URL('../../../../dist/index.js', import.meta.url).href)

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

  hasAttribute(name) {
    return this.#attributes.has(name)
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

class FakeGroup extends FakeElement {
  #children

  constructor(children, attributes = {}) {
    super('div', attributes)
    this.#children = children
  }

  // The controller queries the group's buttons; the stand-in answers with its children.
  querySelectorAll(selector) {
    return selector === 'button' ? [...this.#children] : []
  }

  get children() {
    return [...this.#children]
  }
}

class FakeButton extends FakeElement {
  // A focus() call counts, so that a test can see where the controller moves focus. The count is a
  // prototype getter, so that it is no own property a trace would list.
  #focusCount = 0

  focus() {
    this.#focusCount += 1
  }

  get focusCount() {
    return this.#focusCount
  }
}

const toggleButton = (text, { pressed, value = text.toLowerCase(), ...attributes } = {}) =>
  new FakeButton('button', {
    type: 'button',
    class: 'y2-button y2-toggle',
    'aria-pressed': pressed ? 'true' : 'false',
    value,
    ...attributes,
  })

const statusGroup = (toggles, attributes = {}) => new FakeGroup(toggles, { role: 'group', 'aria-label': 'Status', ...attributes })

// What a controller can leave on an element. The mark is an own property.
const traces = element => ({
  attributes: element.attributeEntries,
  properties: Reflect.ownKeys(element).map(String),
  listeners: element.listeners,
})

const click = element => element.dispatchEvent(new Event('click'))
const press = (element, key) => {
  const event = new Event('keydown', { cancelable: true })
  event.key = key
  element.dispatchEvent(event)
  return event
}
const focusEvent = element => element.dispatchEvent(new Event('focus'))

// The `detail` of each y2:toggle-group-change on `group`, from a listener that `listeners` does not
// list, so that `listeners` lists only the controller's.
function changes(group) {
  const details = []
  EventTarget.prototype.addEventListener.call(group, 'y2:toggle-group-change', event => details.push(event.detail))
  return details
}

// Every observable part of one change event, so that the D-01 event shape is asserted in full.
function observed(group) {
  const seen = []
  EventTarget.prototype.addEventListener.call(group, 'y2:toggle-group-change', event => seen.push({
    customEvent: event instanceof CustomEvent,
    target: event.target,
    detail: event.detail,
    bubbles: event.bubbles,
    cancelable: event.cancelable,
    composed: event.composed,
  }))
  return seen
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

const pressedOf = group => group.children.map(toggle => `${toggle.getAttribute('value')}:${toggle.getAttribute('aria-pressed')}`)
const tabStopsOf = group => group.children.map(toggle => toggle.getAttribute('tabindex'))

test('lifecycle: two groups with different configuration keep their own state and events [LIB-13]', () => {
  const status = statusGroup([
    toggleButton('New', { pressed: true }),
    toggleButton('Contacted'),
  ])
  const layers = statusGroup([
    toggleButton('Pins'),
    toggleButton('Areas', { pressed: true }),
  ], { 'aria-label': 'Layers' })
  const statusHandle = createToggleGroup(status)
  const layersHandle = createToggleGroup(layers, { multiple: true })
  const statusChanges = changes(status)
  const layersChanges = changes(layers)

  assert.deepEqual([statusHandle.value, layersHandle.value], [['new'], ['areas']])

  click(status.children[1])
  click(layers.children[0])
  assert.deepEqual(pressedOf(status), ['new:false', 'contacted:true'])
  assert.deepEqual(pressedOf(layers), ['pins:true', 'areas:true'])
  assert.deepEqual(statusChanges, [{ value: ['contacted'] }])
  assert.deepEqual(layersChanges, [{ value: ['pins', 'areas'] }])

  statusHandle.destroy()
  click(layers.children[1])
  click(status.children[0])
  assert.deepEqual(layersHandle.value, ['pins'])
  assert.deepEqual(layersChanges, [{ value: ['pins', 'areas'] }, { value: ['pins'] }])
  assert.equal(status.children[0].getAttribute('aria-pressed'), 'false')
  assert.deepEqual(statusChanges, [{ value: ['contacted'] }])
})

test('single-selection: a click presses the clicked toggle, releases the others, and one event reports the value on the group (D-01, D-24)', () => {
  const group = statusGroup([
    toggleButton('New', { pressed: true }),
    toggleButton('Contacted'),
    toggleButton('Bid placed'),
  ])
  createToggleGroup(group)
  const seen = observed(group)

  click(group.children[1])

  assert.deepEqual(pressedOf(group), ['new:false', 'contacted:true', 'bid placed:false'])
  assert.deepEqual(seen, [{
    customEvent: true,
    target: group,
    detail: { value: ['contacted'] },
    bubbles: true,
    cancelable: false,
    composed: false,
  }])
})

test('deselect-to-empty: a click on the pressed toggle releases it, and the event reports []', () => {
  const group = statusGroup([toggleButton('New', { pressed: true })])
  const handle = createToggleGroup(group)
  const details = changes(group)

  click(group.children[0])

  assert.deepEqual(pressedOf(group), ['new:false'])
  assert.deepEqual(details, [{ value: [] }])
  assert.deepEqual(handle.value, [])
})

test('multiple: with multiple, pressing a second toggle keeps the first pressed', () => {
  const group = statusGroup([
    toggleButton('Pins'),
    toggleButton('Areas', { pressed: true }),
  ])
  createToggleGroup(group, { multiple: true })
  const details = changes(group)

  click(group.children[0])

  assert.deepEqual(pressedOf(group), ['pins:true', 'areas:true'])
  assert.deepEqual(details, [{ value: ['pins', 'areas'] }])
})

test('group-disabled: on a group with aria-disabled="true", the controller disables every toggle, and destroy() undoes it', () => {
  const group = statusGroup([
    toggleButton('Pins'),
    toggleButton('Areas', { pressed: true }),
  ], { 'aria-disabled': 'true' })
  createToggleGroup(group)
  assert.deepEqual(group.children.map(toggle => toggle.hasAttribute('disabled')), [true, true])

  // Destroy removes the disabled the controller added, and no more: a disabled the markup already
  // had stays.
  const kept = toggleButton('Sold', { disabled: '' })
  const groupWithKept = statusGroup([kept], { 'aria-disabled': 'true' })
  const handle = createToggleGroup(groupWithKept)
  handle.destroy()
  assert.deepEqual(groupWithKept.children.map(toggle => toggle.hasAttribute('disabled')), [true])
})

test('arrow-focus: arrows move focus among the non-disabled toggles, the tab stop follows focus, and Home and End reach the ends', () => {
  const group = statusGroup([
    toggleButton('New', { pressed: true }),
    toggleButton('Contacted'),
    toggleButton('Sold'),
  ])
  createToggleGroup(group)
  const [first, second, third] = group.children

  // One roving tab stop, on the first toggle even when another one is pressed.
  assert.deepEqual(tabStopsOf(group), ['0', '-1', '-1'])

  // A focus event moves the tab stop, so a click that focuses a toggle moves it too.
  focusEvent(second)
  assert.deepEqual(tabStopsOf(group), ['-1', '0', '-1'])

  // ArrowRight moves focus to the next toggle and wraps around; ArrowLeft moves back. The tab stop
  // follows through the focus event the browser dispatches for the move, and an arrow that moves
  // focus prevents the scroll the browser would perform.
  const right = press(first, 'ArrowRight')
  assert.equal(right.defaultPrevented, true)
  assert.equal(second.focusCount, 1)
  press(second, 'ArrowRight')
  assert.equal(third.focusCount, 1)
  focusEvent(third)
  assert.deepEqual(tabStopsOf(group), ['-1', '-1', '0'])
  press(third, 'ArrowRight')
  assert.equal(first.focusCount, 1)
  press(first, 'ArrowLeft')
  assert.equal(third.focusCount, 2)
  press(third, 'Home')
  assert.equal(first.focusCount, 2)
  press(first, 'End')
  assert.equal(third.focusCount, 3)

  // A disabled toggle is not focused, and is passed over in both directions.
  const withDisabled = statusGroup([
    toggleButton('New', { pressed: true }),
    toggleButton('Sold', { disabled: '' }),
    toggleButton('Contacted'),
  ])
  createToggleGroup(withDisabled)
  press(withDisabled.children[0], 'ArrowRight')
  assert.equal(withDisabled.children[2].focusCount, 1)
  press(withDisabled.children[2], 'ArrowLeft')
  assert.equal(withDisabled.children[0].focusCount, 1)

  // The group's orientation decides which arrows move, as Base UI moves in its orientation.
  const vertical = statusGroup([toggleButton('Top'), toggleButton('Bottom')], { 'aria-orientation': 'vertical' })
  createToggleGroup(vertical)
  press(vertical.children[0], 'ArrowRight')
  assert.equal(vertical.children[1].focusCount, 0)
  press(vertical.children[0], 'ArrowDown')
  assert.equal(vertical.children[1].focusCount, 1)
  press(vertical.children[1], 'ArrowUp')
  assert.equal(vertical.children[0].focusCount, 1)

  // An arrow that would leave the group at rest changes nothing and keeps the browser's default.
  const alone = statusGroup([toggleButton('New')])
  createToggleGroup(alone)
  const event = press(alone.children[0], 'ArrowRight')
  assert.equal(event.defaultPrevented, false)
})

test('lifecycle: a second createToggleGroup raises invalid-state, and the first controller keeps control', () => {
  const group = statusGroup([toggleButton('New', { pressed: true })])
  const first = createToggleGroup(group)
  const before = traces(group)

  assertYesteryearError(() => createToggleGroup(group), 'invalid-state', 'toggle-group/already-enhanced')

  assert.deepEqual(traces(group), before)
  const details = changes(group)
  click(group.children[0])
  assert.deepEqual(first.value, [])
  assert.deepEqual(details, [{ value: [] }])
})

test('lifecycle: invalid markup or options raise invalid-markup or invalid-argument and leave the group unchanged', () => {
  const cases = [
    ['no element', null, 'toggle-group/not-a-group'],
    ['a group without role', new FakeGroup([toggleButton('New')]), 'toggle-group/not-a-group'],
    ['a group without toggles', new FakeGroup([], { role: 'group' }), 'toggle-group/without-toggle'],
    ['a group of plain buttons', statusGroup([new FakeElement('button', { type: 'button' })]), 'toggle-group/without-toggle'],
    ['a toggle without aria-pressed', statusGroup([new FakeElement('button', { type: 'button', class: 'y2-button y2-toggle', value: 'new' })]), 'toggle-group/invalid-pressed'],
    ['a toggle with aria-pressed="mixed"', statusGroup([toggleButton('New', { pressed: true }), toggleButton('Sold', { 'aria-pressed': 'mixed' })]), 'toggle-group/invalid-pressed'],
    ['a toggle without value', statusGroup([new FakeElement('button', { type: 'button', class: 'y2-button y2-toggle', 'aria-pressed': 'false' })]), 'toggle-group/invalid-value'],
    ['a toggle with an empty value', statusGroup([toggleButton('New', { value: '' })]), 'toggle-group/invalid-value'],
  ]
  for (const [name, group, code] of cases) {
    const before = group && traces(group)
    assertYesteryearError(() => createToggleGroup(group), 'invalid-markup', code)
    if (group) assert.deepEqual(traces(group), before, name)
  }

  const group = statusGroup([toggleButton('New')])
  const before = traces(group)
  const category = 'invalid-argument'
  assertYesteryearError(() => createToggleGroup(group, null), category, 'toggle-group/invalid-option')
  assertYesteryearError(() => createToggleGroup(group, 'yes'), category, 'toggle-group/invalid-option')
  assertYesteryearError(() => createToggleGroup(group, { multiple: 'yes' }), category, 'toggle-group/invalid-option')
  assert.deepEqual(traces(group), before)

  // None of the failed calls marked the group as enhanced.
  assert.doesNotThrow(() => createToggleGroup(group))
})

test('lifecycle: destroy() leaves no listener, timer, mark or added attribute, and re-enhancement works', () => {
  const group = statusGroup([toggleButton('New', { pressed: true }), toggleButton('Contacted')], { 'aria-disabled': 'true' })
  const before = { group: traces(group), toggles: group.children.map(toggle => traces(toggle)) }
  let live
  const timers = timersCalledBy(() => {
    const handle = createToggleGroup(group)
    live = { group: traces(group), toggles: group.children.map(toggle => traces(toggle)) }
    click(group.children[1])
    handle.destroy()
  })

  // While the controller lives, each toggle has its listeners, the toggles carry the roving
  // tabindex and the disabled of the disabled group, and the group carries the mark of D-08.
  assert.notDeepEqual(live.toggles[0].listeners, [])
  assert.deepEqual(live.group.properties.filter(key => !before.group.properties.includes(key)), ['Symbol(@throw-if-null/yesteryear:toggle-group)'])
  assert.deepEqual(live.toggles.map(toggle => toggle.attributes.map(([name]) => name)), [
    [...before.toggles[0].attributes.map(([name]) => name), 'tabindex', 'disabled'],
    [...before.toggles[1].attributes.map(([name]) => name), 'tabindex', 'disabled'],
  ])
  assert.deepEqual(timers, [])
  assert.deepEqual(traces(group), before.group)
  // `aria-pressed` keeps its last value, as D-08 requires of the state the controller owns: the
  // click pressed "Contacted" and released "New".
  const pressedAfterClick = ['false', 'true']
  assert.deepEqual(group.children.map(toggle => traces(toggle)), before.toggles.map((trace, index) => ({
    ...trace,
    attributes: trace.attributes.map(([name, value]) => [name, name === 'aria-pressed' ? pressedAfterClick[index] : value]),
  })))
  const details = changes(group)
  click(group.children[1])
  assert.deepEqual(details, [])
  // The click after destroy() changed nothing, so "Contacted" keeps the pressed value it had.
  assert.equal(group.children[1].getAttribute('aria-pressed'), 'true')

  const handle = createToggleGroup(group)
  click(group.children[0])
  assert.deepEqual(handle.value, ['new'])
})

test('lifecycle: a destroyed handle raises invalid-state, and a second destroy() does nothing', () => {
  const group = statusGroup([toggleButton('New', { pressed: true })])
  const handle = createToggleGroup(group)
  handle.destroy()
  const after = { group: traces(group), toggles: group.children.map(toggle => traces(toggle)) }

  assertYesteryearError(() => handle.value, 'invalid-state', 'toggle-group/destroyed')
  handle.destroy()

  assert.deepEqual({ group: traces(group), toggles: group.children.map(toggle => traces(toggle)) }, after)
  assert.equal(group.children[0].getAttribute('aria-pressed'), 'true')
})

test('lifecycle: after destroy(), createToggleGroup on the same group returns a new handle, and the old one stays destroyed', () => {
  const group = statusGroup([toggleButton('New', { pressed: true }), toggleButton('Contacted')])
  const old = createToggleGroup(group)
  old.destroy()

  const handle = createToggleGroup(group)
  const details = changes(group)
  click(group.children[1])
  old.destroy()
  click(group.children[1])

  assert.deepEqual(handle.value, [])
  assert.deepEqual(details, [{ value: ['contacted'] }, { value: [] }])
  assertYesteryearError(() => old.value, 'invalid-state', 'toggle-group/destroyed')
  assertYesteryearError(() => createToggleGroup(group), 'invalid-state', 'toggle-group/already-enhanced')
})

test('the declarations type the handle, the event and its detail for a consumer', () => {
  const errors = typeErrors(`
    import { createToggleGroup, type ToggleGroupChangeDetail, type ToggleGroupHandle, type ToggleGroupOptions } from './index.js'

    declare const group: HTMLElement
    const options: ToggleGroupOptions = { multiple: true }
    const handle: ToggleGroupHandle = createToggleGroup(group, options)
    const value: string[] = handle.value
    handle.destroy()
    createToggleGroup(group)
    createToggleGroup(group, { multiple: false })

    group.addEventListener('y2:toggle-group-change', event => {
      const detail: ToggleGroupChangeDetail = event.detail
      const now: string[] = event.detail.value
      void [detail, now]
    })
    document.addEventListener('y2:toggle-group-change', event => {
      const now: string[] = event.detail.value
      void now
    })

    // @ts-expect-error value is read-only: the clicks change it.
    handle.value = []
    // @ts-expect-error multiple takes a boolean.
    createToggleGroup(group, { multiple: 'yes' })
  `)
  assert.deepEqual(errors, [])
})
