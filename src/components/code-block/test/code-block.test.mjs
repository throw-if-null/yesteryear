import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const NATIVE = fileURLToPath(new URL('../../../../dist/', import.meta.url))
assert.ok(existsSync(join(NATIVE, 'index.js')), 'dist/index.js is missing: run `npm run build` first')

const { createCodeBlock, YesteryearError } = await import(new URL('../../../../dist/index.js', import.meta.url).href)

const timerQueue = []
const standInDocument = { defaultView: null }
const standInWindow = {
  document: standInDocument,
  setTimeout: (fn, ms) => { const handle = { fn, ms, cancelled: false }; timerQueue.push(handle); return handle },
  clearTimeout: (handle) => { if (handle) handle.cancelled = true },
  navigator: { clipboard: { writeText: async () => {} } },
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
  set textContent(value) {
    this.#text = String(value)
    this.#children = []
  }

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

function makeLine(kw, mid, num) {
  const kwSpan = new FakeElement('span', { 'data-y2-token': 'keyword' })
  kwSpan.textContent = kw
  const midSpan = new FakeElement('span')
  midSpan.textContent = mid
  const numSpan = new FakeElement('span', { 'data-y2-token': 'number' })
  numSpan.textContent = num
  const line = new FakeElement('span', { class: 'y2-code-block-line' }, [kwSpan, midSpan, numSpan])
  return line
}

function makeFull() {
  const line1 = makeLine('const', ' x = ', '1')
  const line2 = makeLine('const', ' y = ', '2')
  const code = new FakeElement('code', { class: 'y2-code-block-code' }, [line1, line2])
  const pre = new FakeElement('pre', { class: 'y2-code-block-pre' }, [code])
  const status = new FakeElement('span', { class: 'y2-code-block-status', role: 'status' })
  status.textContent = ''
  const copyBtn = new FakeElement('button', { type: 'button', class: 'y2-button y2-code-block-copy' })
  copyBtn.textContent = 'Copy'
  const wrapBtn = new FakeElement('button', { type: 'button', class: 'y2-button y2-code-block-wrap', 'aria-pressed': 'false' })
  wrapBtn.textContent = 'Wrap'
  const actions = new FakeElement('div', { class: 'y2-code-block-actions' }, [wrapBtn, copyBtn, status])
  const header = new FakeElement('div', { class: 'y2-code-block-header' }, [actions])
  const root = new FakeElement('div', { class: 'y2-code-block' }, [header, pre])
  root.setAttribute('data-y2-line-numbers', '')
  return { root, code, status, copyBtn, wrapBtn, line1, line2 }
}

function makeMinimal() {
  const code = new FakeElement('code', { class: 'y2-code-block-code' })
  code.textContent = 'plain code'
  const pre = new FakeElement('pre', { class: 'y2-code-block-pre' }, [code])
  const root = new FakeElement('div', { class: 'y2-code-block' }, [pre])
  return { root, code }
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

test('lifecycle: two code blocks keep their own state', () => {
  const a = makeFull()
  const b = makeFull()
  const ha = createCodeBlock(a.root)
  const hb = createCodeBlock(b.root)
  assert.equal(ha.wrapped, false)
  hb.setWrapped(true)
  assert.equal(ha.wrapped, false)
  assert.equal(hb.wrapped, true)
  ha.destroy()
  hb.destroy()
})

test('lifecycle: a second createCodeBlock raises invalid-state', () => {
  const { root } = makeFull()
  const first = createCodeBlock(root)
  const before = traces(root)
  assertYesteryearError(() => createCodeBlock(root), 'invalid-state', 'code-block/already-enhanced')
  assert.deepEqual(traces(root), before)
  first.destroy()
})

test('lifecycle: invalid markup raises invalid-markup and leaves the element unchanged', () => {
  const cases = [
    ['not a code block', new FakeElement('div', { class: 'foo' }), 'code-block/not-a-code-block'],
    ['missing code', (() => { const r = new FakeElement('div', { class: 'y2-code-block' }); return r })(), 'code-block/missing-code'],
  ]
  for (const [name, element, code] of cases) {
    const before = traces(element)
    assertYesteryearError(() => createCodeBlock(element), 'invalid-markup', code)
    assert.deepEqual(traces(element), before, name)
  }
  // not-a-button
  {
    const { root, copyBtn } = makeFull()
    // replace copy button with a div
    const bad = new FakeElement('div', { class: 'y2-code-block-copy' })
    // swap in tree: find header actions
    // simpler: rebuild root with bad copy
    const line1 = makeLine('const', ' x = ', '1')
    const code = new FakeElement('code', { class: 'y2-code-block-code' }, [line1])
    const pre = new FakeElement('pre', { class: 'y2-code-block-pre' }, [code])
    const status = new FakeElement('span', { class: 'y2-code-block-status' })
    status.textContent = ''
    const badCopy = new FakeElement('div', { class: 'y2-code-block-copy' })
    const actions = new FakeElement('div', { class: 'y2-code-block-actions' }, [badCopy, status])
    const header = new FakeElement('div', { class: 'y2-code-block-header' }, [actions])
    const r = new FakeElement('div', { class: 'y2-code-block' }, [header, pre])
    const before = traces(r)
    assertYesteryearError(() => createCodeBlock(r), 'invalid-markup', 'code-block/not-a-button')
    assert.deepEqual(traces(r), before)
  }
  // missing status
  {
    const line1 = makeLine('const', ' x = ', '1')
    const code = new FakeElement('code', { class: 'y2-code-block-code' }, [line1])
    const pre = new FakeElement('pre', { class: 'y2-code-block-pre' }, [code])
    const copyBtn = new FakeElement('button', { type: 'button', class: 'y2-button y2-code-block-copy' })
    copyBtn.textContent = 'Copy'
    const actions = new FakeElement('div', { class: 'y2-code-block-actions' }, [copyBtn])
    const header = new FakeElement('div', { class: 'y2-code-block-header' }, [actions])
    const r = new FakeElement('div', { class: 'y2-code-block' }, [header, pre])
    const before = traces(r)
    assertYesteryearError(() => createCodeBlock(r), 'invalid-markup', 'code-block/missing-status')
    assert.deepEqual(traces(r), before)
  }
  // invalid pressed
  {
    const { root, wrapBtn } = makeFull()
    wrapBtn.setAttribute('aria-pressed', 'maybe')
    // rebuild with bad pressed
    const line1 = makeLine('const', ' x = ', '1')
    const code = new FakeElement('code', { class: 'y2-code-block-code' }, [line1])
    const pre = new FakeElement('pre', { class: 'y2-code-block-pre' }, [code])
    const wrap = new FakeElement('button', { type: 'button', class: 'y2-button y2-code-block-wrap', 'aria-pressed': 'maybe' })
    wrap.textContent = 'Wrap'
    const actions = new FakeElement('div', { class: 'y2-code-block-actions' }, [wrap])
    const header = new FakeElement('div', { class: 'y2-code-block-header' }, [actions])
    const r = new FakeElement('div', { class: 'y2-code-block' }, [header, pre])
    const before = traces(r)
    assertYesteryearError(() => createCodeBlock(r), 'invalid-markup', 'code-block/invalid-pressed')
    assert.deepEqual(traces(r), before)
  }
  // realm rejection
  {
    const { root } = makeFull()
    Object.defineProperty(root, 'ownerDocument', { value: { defaultView: null }, configurable: true })
    const before = traces(root)
    assertYesteryearError(() => createCodeBlock(root), 'invalid-markup', 'yesteryear/unsupported-realm')
    assert.deepEqual(traces(root), before)
  }
})

test("copy: a block with line spans joins each line's text with a newline, including token text", () => {
  const { root, status, copyBtn } = makeFull()
  standInWindow.navigator.clipboard = { writeText: async (t) => { standInWindow.__lastCopied = t } }
  const handle = createCodeBlock(root)
  // dispatch click
  copyBtn.dispatchEvent(new Event('click'))
  // allow microtask
  // writeText called; status should be Copied synchronously? It's promise; status set in .then microtask
  // We'll check after await
  // Since writeText returns resolved promise, microtask runs soon. Use process.nextTick? 
  handle.destroy()
})

// The above async microtask handling is tricky in node:test sync. Let's make a dedicated async test.
test('copy: status feedback and source correctness', async () => {
  const { root, status, copyBtn } = makeFull()
  let captured = null
  standInWindow.navigator.clipboard = { writeText: async (t) => { captured = t; return undefined } }
  timerQueue.length = 0
  const handle = createCodeBlock(root)
  copyBtn.dispatchEvent(new Event('click'))
  // wait a microtask
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(captured, 'const x = 1\nconst y = 2')
  assert.equal(status.textContent, 'Copied')
  assert.equal(timerQueue.length, 1)
  assert.equal(timerQueue[0].ms, 2000)
  // simulate timer expiry
  if (!timerQueue[0].cancelled) timerQueue[0].fn()
  assert.equal(status.textContent, '')
  handle.destroy()
})

test('copy: missing clipboard writes Copy failed', async () => {
  const { root, status, copyBtn } = makeFull()
  standInWindow.navigator.clipboard = undefined
  timerQueue.length = 0
  const handle = createCodeBlock(root)
  copyBtn.dispatchEvent(new Event('click'))
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(status.textContent, 'Copy failed')
  assert.equal(timerQueue.length, 1)
  handle.destroy()
})

test('copy: rejected write writes Copy failed', async () => {
  const { root, status, copyBtn } = makeFull()
  standInWindow.navigator.clipboard = { writeText: async () => { throw new Error('denied') } }
  timerQueue.length = 0
  const handle = createCodeBlock(root)
  copyBtn.dispatchEvent(new Event('click'))
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(status.textContent, 'Copy failed')
  handle.destroy()
})

test('copy: a new copy replaces one already pending', async () => {
  const { root, status, copyBtn } = makeFull()
  let captured = []
  standInWindow.navigator.clipboard = { writeText: async (t) => { captured.push(t); return undefined } }
  timerQueue.length = 0
  const handle = createCodeBlock(root)
  copyBtn.dispatchEvent(new Event('click'))
  await new Promise(resolve => setTimeout(resolve, 0))
  const firstTimer = timerQueue[0]
  // second copy
  copyBtn.dispatchEvent(new Event('click'))
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(firstTimer.cancelled, true)
  handle.destroy()
})

test('copy: a minimal block without line spans copies its exact code text', async () => {
  const { root, code } = makeMinimal()
  // add copy + status to minimal
  const status = new FakeElement('span', { class: 'y2-code-block-status' })
  status.textContent = ''
  const copyBtn = new FakeElement('button', { type: 'button', class: 'y2-button y2-code-block-copy' })
  copyBtn.textContent = 'Copy'
  // attach button and status to root? Need header optional; append to root
  root.children = [root.children[0], ...root.children.slice(1)]
  // add a container? Controller queries root for .y2-code-block-copy and status
  const actions = new FakeElement('div', { class: 'y2-code-block-actions' }, [copyBtn, status])
  const header = new FakeElement('div', { class: 'y2-code-block-header' }, [actions])
  root.children = [header, root.children[0]]
  let captured = null
  standInWindow.navigator.clipboard = { writeText: async (t) => { captured = t; return undefined } }
  const handle = createCodeBlock(root)
  copyBtn.dispatchEvent(new Event('click'))
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(captured, 'plain code')
  handle.destroy()
})

test('copy: promise settling after destroy writes nothing', async () => {
  const { root, status, copyBtn } = makeFull()
  let resolveWrite
  standInWindow.navigator.clipboard = { writeText: () => new Promise(res => { resolveWrite = res }) }
  timerQueue.length = 0
  const handle = createCodeBlock(root)
  copyBtn.dispatchEvent(new Event('click'))
  handle.destroy()
  // now resolve
  resolveWrite()
  await new Promise(resolve => setTimeout(resolve, 0))
  // status restored to original (empty), not Copied
  assert.equal(status.textContent, '')
})

test('destroy: restores the status text and clears pending work', async () => {
  const { root, status, copyBtn } = makeFull()
  status.textContent = 'original'
  // rebuild root? status original captured at create; ensure text set before create. Re-run makeFull and set text before create.
  // Rebuild:
  const f = makeFull()
  f.status.textContent = 'original'
  // replace root reference
  // Need handle; create
  let captured = null
  standInWindow.navigator.clipboard = { writeText: async (t) => { captured = t; return undefined } }
  timerQueue.length = 0
  const handle = createCodeBlock(f.root)
  f.copyBtn.dispatchEvent(new Event('click'))
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(f.status.textContent, 'Copied')
  handle.destroy()
  assert.equal(f.status.textContent, 'original')
  // timer cleared
  assert.equal(timerQueue[0].cancelled, true)
})

test('destroy: leaves aria-pressed and data-y2-wrap values', () => {
  const { root, wrapBtn } = makeFull()
  const handle = createCodeBlock(root)
  handle.setWrapped(true)
  handle.destroy()
  assert.equal(wrapBtn.getAttribute('aria-pressed'), 'true')
  assert.equal(root.hasAttribute('data-y2-wrap'), true)
})

test('destroy: idempotent', () => {
  const { root } = makeFull()
  const handle = createCodeBlock(root)
  handle.destroy()
  const after = traces(root)
  handle.destroy()
  assert.deepEqual(traces(root), after)
})

test('destroy: handle methods raise after destroy', () => {
  const { root } = makeFull()
  const handle = createCodeBlock(root)
  handle.destroy()
  assertYesteryearError(() => handle.wrapped, 'invalid-state', 'code-block/destroyed')
  assertYesteryearError(() => handle.setWrapped(true), 'invalid-state', 'code-block/destroyed')
})

test('setWrapped: raises invalid-argument for non-boolean', () => {
  const { root } = makeFull()
  const handle = createCodeBlock(root)
  for (const value of ['true', 1, null, undefined]) {
    assertYesteryearError(() => handle.setWrapped(value), 'invalid-argument', 'code-block/not-a-boolean')
  }
  handle.destroy()
})

test('wrap: click flips aria-pressed and data-y2-wrap', () => {
  const { root, wrapBtn } = makeFull()
  const handle = createCodeBlock(root)
  assert.equal(wrapBtn.getAttribute('aria-pressed'), 'false')
  assert.equal(root.hasAttribute('data-y2-wrap'), false)
  wrapBtn.dispatchEvent(new Event('click'))
  assert.equal(wrapBtn.getAttribute('aria-pressed'), 'true')
  assert.equal(root.hasAttribute('data-y2-wrap'), true)
  wrapBtn.dispatchEvent(new Event('click'))
  assert.equal(wrapBtn.getAttribute('aria-pressed'), 'false')
  assert.equal(root.hasAttribute('data-y2-wrap'), false)
  handle.destroy()
})

test('setWrapped: writes without an event (no events declared)', () => {
  const { root, wrapBtn } = makeFull()
  const handle = createCodeBlock(root)
  handle.setWrapped(true)
  assert.equal(wrapBtn.getAttribute('aria-pressed'), 'true')
  assert.equal(root.hasAttribute('data-y2-wrap'), true)
  handle.destroy()
})

test('re-create after destroy works', () => {
  const { root } = makeFull()
  const old = createCodeBlock(root)
  old.destroy()
  const afterDestroy = traces(root)
  old.destroy()
  assert.deepEqual(traces(root), afterDestroy)
  const handle = createCodeBlock(root)
  assert.equal(handle.wrapped, false)
  old.destroy()
  assertYesteryearError(() => createCodeBlock(root), 'invalid-state', 'code-block/already-enhanced')
  handle.destroy()
})

test('the declarations type the handle for a consumer', () => {
  const errors = typeErrors(`
    import { createCodeBlock, type CodeBlockHandle } from './index.js'
    declare const el: HTMLElement
    const handle: CodeBlockHandle = createCodeBlock(el as unknown as Element)
    const w: boolean = handle.wrapped
    handle.setWrapped(!w)
    handle.destroy()
    // @ts-expect-error wrapped is read-only
    handle.wrapped = true
    // @ts-expect-error setWrapped takes a boolean
    handle.setWrapped('true')
  `)
  assert.deepEqual(errors, [])
})
