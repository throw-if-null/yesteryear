import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const NATIVE = fileURLToPath(new URL('../../../../dist/', import.meta.url))
assert.ok(existsSync(join(NATIVE, 'index.js')), 'dist/index.js is missing: run `npm run build` first')

const { createPasswordInput, YesteryearError } = await import(new URL('../../../../dist/index.js', import.meta.url).href)

const standInDocument = { defaultView: null }
const standInWindow = {
  document: standInDocument,
  setTimeout: (fn, ms) => { const handle = { fn, ms, cancelled: false }; return handle },
  clearTimeout: (handle) => { if (handle) handle.cancelled = true },
  CustomEvent: globalThis.CustomEvent,
}
standInDocument.defaultView = standInWindow

class FakeElement extends EventTarget {
  #localName
  #attributes
  #children
  #text
  #listeners = []
  constructor(localName, attributes = {}, children = []) {
    super()
    this.#localName = localName
    this.#attributes = new Map(Object.entries(attributes))
    this.#children = children
    for (const child of children) child.parentElement = this
    if (localName === 'input') {
      this.type = attributes.type ?? 'password'
      this.selectionStart = 0
      this.selectionEnd = 0
      this.selectionDirection = 'none'
      this.value = attributes.value ?? ''
    }
  }
  get localName() { return this.#localName }
  get ownerDocument() { return standInDocument }
  get parentElement() { return this._parent ?? null }
  set parentElement(value) { this._parent = value }
  get children() { return this.#children }
  set children(value) { this.#children = value; for (const child of value) child.parentElement = this }
  getAttribute(name) { return this.#attributes.get(name) ?? null }
  setAttribute(name, value) { this.#attributes.set(name, String(value)) }
  removeAttribute(name) { this.#attributes.delete(name) }
  hasAttribute(name) { return this.#attributes.has(name) }
  get classList() {
    const self = this
    return { contains: (name) => String(self.getAttribute('class') ?? '').split(/\s+/).includes(name) }
  }
  get textContent() {
    if (this.#text !== undefined) return this.#text
    return this.#children.map(child => child.textContent).join('')
  }
  set textContent(value) { this.#text = String(value); this.#children = [] }
  get attributeEntries() { return [...this.#attributes] }
  querySelector(selector) {
    const result = this.querySelectorAll(selector)
    return result.length > 0 ? result[0] : null
  }
  querySelectorAll(selector) {
    const normalized = selector.replace(/\s*>\s*/g, ' > ').trim()
    const parts = normalized.split(/\s+/)
    let current = [this]
    let i = 0
    while (i < parts.length) {
      if (parts[i] === '>') { i += 1; continue }
      const sel = parts[i]
      const direct = i > 0 && parts[i - 1] === '>'
      const next = []
      for (const el of current) {
        const pool = direct ? (el.children ?? []) : allDescendants(el)
        for (const c of pool) if (matches(c, sel)) next.push(c)
      }
      current = next
      i += 1
    }
    return current
  }
  addEventListener(type, listener, options) {
    super.addEventListener(type, listener, options)
    const signal = typeof options === 'object' ? options?.signal : undefined
    const entry = { type, listener, capture: FakeElement.#capture(options) }
    if (signal?.aborted) return
    this.#listeners.push(entry)
    signal?.addEventListener('abort', () => this.#forget(entry))
  }
  removeEventListener(type, listener, options) {
    super.removeEventListener(type, listener, options)
    this.#forget({ type, listener, capture: FakeElement.#capture(options) })
  }
  get listeners() { return this.#listeners.map(({ type }) => type) }
  focus() { standInDocument.activeElement = this }
  setSelectionRange(start, end, direction) {
    this.selectionStart = start
    this.selectionEnd = end
    this.selectionDirection = direction
  }
  static #capture(options) {
    return typeof options === 'boolean' ? options : Boolean(options?.capture)
  }
  #forget(entry) {
    const index = this.#listeners.findIndex(e => e.type === entry.type && e.listener === entry.listener && e.capture === entry.capture)
    if (index !== -1) this.#listeners.splice(index, 1)
  }
}

function matches(el, selector) {
  if (selector.startsWith('.')) {
    return String(el.getAttribute('class') ?? '').split(/\s+/).includes(selector.slice(1))
  }
  if (selector.startsWith('input')) {
    // input.y2-input
    if (selector.includes('.')) {
      const cls = selector.split('.')[1]
      return el.localName === 'input' && String(el.getAttribute('class') ?? '').split(/\s+/).includes(cls)
    }
    return el.localName === selector
  }
  return el.localName === selector
}

function allDescendants(el) {
  const result = []
  for (const child of el.children ?? []) {
    result.push(child)
    result.push(...allDescendants(child))
  }
  return result
}

function makeField() {
  const input = new FakeElement('input', { type: 'password', class: 'y2-input' })
  input.value = 'secret'
  const toggle = new FakeElement('button', { type: 'button', class: 'y2-password-input-toggle', 'aria-pressed': 'false', 'aria-label': 'Show password' })
  const root = new FakeElement('div', { class: 'y2-input-group y2-password-input' }, [input, toggle])
  return { root, input, toggle }
}

function makeVisible() {
  const input = new FakeElement('input', { type: 'text', class: 'y2-input' })
  input.value = 'shown'
  const toggle = new FakeElement('button', { type: 'button', class: 'y2-password-input-toggle', 'aria-pressed': 'true', 'aria-label': 'Hide password' })
  const root = new FakeElement('div', { class: 'y2-password-input' }, [input, toggle])
  return { root, input, toggle }
}

function traces(element) {
  return {
    attributes: element.attributeEntries,
    properties: Reflect.ownKeys(element).map(String),
    listeners: element.listeners,
  }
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

test('lifecycle: two password inputs keep their own state', () => {
  const a = makeField()
  const b = makeField()
  const ha = createPasswordInput(a.root)
  const hb = createPasswordInput(b.root)
  assert.equal(ha.visible, false)
  hb.setVisible(true)
  assert.equal(ha.visible, false)
  assert.equal(hb.visible, true)
  ha.destroy()
  hb.destroy()
})

test('lifecycle: a second createPasswordInput raises invalid-state', () => {
  const { root } = makeField()
  const first = createPasswordInput(root)
  const before = traces(root)
  assertYesteryearError(() => createPasswordInput(root), 'invalid-state', 'password-input/already-enhanced')
  assert.deepEqual(traces(root), before)
  first.destroy()
})

test('lifecycle: invalid markup raises invalid-markup and leaves the element unchanged', () => {
  // not a password input
  {
    const el = new FakeElement('div', { class: 'foo' })
    const before = traces(el)
    assertYesteryearError(() => createPasswordInput(el), 'invalid-markup', 'password-input/not-a-password-input')
    assert.deepEqual(traces(el), before)
  }
  // missing input
  {
    const root = new FakeElement('div', { class: 'y2-password-input' })
    const before = traces(root)
    assertYesteryearError(() => createPasswordInput(root), 'invalid-markup', 'password-input/missing-input')
    assert.deepEqual(traces(root), before)
  }
  // wrong input type
  {
    const input = new FakeElement('input', { type: 'email', class: 'y2-input' })
    const toggle = new FakeElement('button', { type: 'button', class: 'y2-password-input-toggle', 'aria-pressed': 'false' })
    const root = new FakeElement('div', { class: 'y2-password-input' }, [input, toggle])
    const before = traces(root)
    assertYesteryearError(() => createPasswordInput(root), 'invalid-markup', 'password-input/missing-input')
    assert.deepEqual(traces(root), before)
  }
  // not-a-button (missing toggle)
  {
    const input = new FakeElement('input', { type: 'password', class: 'y2-input' })
    const root = new FakeElement('div', { class: 'y2-password-input' }, [input])
    const before = traces(root)
    assertYesteryearError(() => createPasswordInput(root), 'invalid-markup', 'password-input/not-a-button')
    assert.deepEqual(traces(root), before)
  }
  // not-a-button (div toggle)
  {
    const input = new FakeElement('input', { type: 'password', class: 'y2-input' })
    const bad = new FakeElement('div', { class: 'y2-password-input-toggle' })
    const root = new FakeElement('div', { class: 'y2-password-input' }, [input, bad])
    const before = traces(root)
    assertYesteryearError(() => createPasswordInput(root), 'invalid-markup', 'password-input/not-a-button')
    assert.deepEqual(traces(root), before)
  }
  // invalid pressed
  {
    const input = new FakeElement('input', { type: 'password', class: 'y2-input' })
    const toggle = new FakeElement('button', { type: 'button', class: 'y2-password-input-toggle', 'aria-pressed': 'maybe' })
    const root = new FakeElement('div', { class: 'y2-password-input' }, [input, toggle])
    const before = traces(root)
    assertYesteryearError(() => createPasswordInput(root), 'invalid-markup', 'password-input/invalid-pressed')
    assert.deepEqual(traces(root), before)
  }
  // realm rejection
  {
    const { root } = makeField()
    Object.defineProperty(root, 'ownerDocument', { value: { defaultView: null }, configurable: true })
    const before = traces(root)
    assertYesteryearError(() => createPasswordInput(root), 'invalid-markup', 'yesteryear/unsupported-realm')
    assert.deepEqual(traces(root), before)
  }
})

test('toggle: click flips type, pressed and label', () => {
  const { root, input, toggle } = makeField()
  const handle = createPasswordInput(root)
  assert.equal(input.type, 'password')
  assert.equal(toggle.getAttribute('aria-pressed'), 'false')
  assert.equal(toggle.getAttribute('aria-label'), 'Show password')
  toggle.dispatchEvent(new Event('click'))
  assert.equal(input.type, 'text')
  assert.equal(toggle.getAttribute('aria-pressed'), 'true')
  assert.equal(toggle.getAttribute('aria-label'), 'Hide password')
  toggle.dispatchEvent(new Event('click'))
  assert.equal(input.type, 'password')
  assert.equal(toggle.getAttribute('aria-pressed'), 'false')
  assert.equal(toggle.getAttribute('aria-label'), 'Show password')
  handle.destroy()
})

test('preserves value, selection and focus across the flip', () => {
  const { root, input, toggle } = makeField()
  input.value = 'abcde'
  input.selectionStart = 1
  input.selectionEnd = 4
  input.selectionDirection = 'forward'
  standInDocument.activeElement = input
  const handle = createPasswordInput(root)
  toggle.dispatchEvent(new Event('click'))
  assert.equal(input.value, 'abcde')
  assert.equal(input.selectionStart, 1)
  assert.equal(input.selectionEnd, 4)
  assert.equal(input.selectionDirection, 'forward')
  assert.equal(standInDocument.activeElement, input)
  handle.destroy()
})

test('setVisible and toggle write without an event', () => {
  const { root, input, toggle } = makeField()
  const handle = createPasswordInput(root)
  let events = 0
  root.addEventListener('y2:password-input-change', () => { events += 1 })
  toggle.addEventListener('y2:password-input-change', () => { events += 1 })
  handle.setVisible(true)
  assert.equal(input.type, 'text')
  assert.equal(toggle.getAttribute('aria-pressed'), 'true')
  assert.equal(toggle.getAttribute('aria-label'), 'Hide password')
  handle.toggle()
  assert.equal(input.type, 'password')
  handle.toggle()
  assert.equal(input.type, 'text')
  assert.equal(events, 0)
  handle.destroy()
})

test('setVisible raises invalid-argument for non-boolean', () => {
  const { root } = makeField()
  const handle = createPasswordInput(root)
  for (const value of ['true', 1, null, undefined]) {
    assertYesteryearError(() => handle.setVisible(value), 'invalid-argument', 'password-input/not-a-boolean')
  }
  handle.destroy()
})

test('visible getter reflects input type', () => {
  const { root, input } = makeField()
  const handle = createPasswordInput(root)
  assert.equal(handle.visible, false)
  input.type = 'text'
  // handle reads input.type; but programmatic change without controller? visible reflects
  assert.equal(handle.visible, true)
  // reset
  input.type = 'password'
  handle.destroy()
})

test('destroy restores original aria-label, is idempotent, guards methods', () => {
  const { root, toggle } = makeField()
  toggle.setAttribute('aria-label', 'Custom label')
  const handle = createPasswordInput(root)
  // after create, toggle label is reset by apply? No, create does not apply. Label stays Custom? 
  // Actually create doesn't change label. The controller's originalLabel = 'Custom label'.
  // Toggle once to change label.
  toggle.dispatchEvent(new Event('click'))
  assert.equal(toggle.getAttribute('aria-label'), 'Hide password')
  handle.destroy()
  assert.equal(toggle.getAttribute('aria-label'), 'Custom label')
  const after = traces(root)
  handle.destroy()
  assert.deepEqual(traces(root), after)
  assertYesteryearError(() => handle.visible, 'invalid-state', 'password-input/destroyed')
  assertYesteryearError(() => handle.setVisible(true), 'invalid-state', 'password-input/destroyed')
  assertYesteryearError(() => handle.toggle(), 'invalid-state', 'password-input/destroyed')
})

test('destroy leaves type and aria-pressed at current values', () => {
  const { root, input, toggle } = makeField()
  const handle = createPasswordInput(root)
  handle.setVisible(true)
  handle.destroy()
  assert.equal(input.type, 'text')
  assert.equal(toggle.getAttribute('aria-pressed'), 'true')
})

test('re-create after destroy works', () => {
  const { root } = makeField()
  const old = createPasswordInput(root)
  old.destroy()
  const handle = createPasswordInput(root)
  assert.equal(handle.visible, false)
  old.destroy()
  assertYesteryearError(() => createPasswordInput(root), 'invalid-state', 'password-input/already-enhanced')
  handle.destroy()
})

test('the declarations type the handle for a consumer', () => {
  const errors = typeErrors(`
    import { createPasswordInput, type PasswordInputHandle } from './index.js'
    declare const el: HTMLElement
    const handle: PasswordInputHandle = createPasswordInput(el as unknown as Element)
    const v: boolean = handle.visible
    handle.setVisible(!v)
    handle.toggle()
    handle.destroy()
    // @ts-expect-error visible is read-only
    handle.visible = true
    // @ts-expect-error setVisible takes a boolean
    handle.setVisible('true')
  `)
  assert.deepEqual(errors, [])
})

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
  return ts.getPreEmitDiagnostics(ts.createProgram([file], options, host))
    .map(diagnostic => ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'))
}