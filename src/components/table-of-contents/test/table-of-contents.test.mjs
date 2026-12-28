import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const NATIVE = fileURLToPath(new URL('../../../../dist/', import.meta.url))
assert.ok(existsSync(join(NATIVE, 'index.js')), 'dist/index.js is missing: run `npm run build` first')

const { createTableOfContents, YesteryearError } = await import(new URL('../../../../dist/index.js', import.meta.url).href)

const standInDocument = { defaultView: null, activeElement: null }
const rafQueue = []
const standInWindow = {
  document: standInDocument,
  innerHeight: 800,
  scrollY: 0,
  scrollHeight: 1000,
  addEventListener() {},
  removeEventListener() {},
  setTimeout: (fn, ms) => { const h = { fn, ms, cancelled: false }; rafQueue.push(h); return h },
  clearTimeout: (h) => { if (h) h.cancelled = true },
  requestAnimationFrame: (cb) => { const h = { cb, cancelled: false }; rafQueue.push({ fn: () => cb(0), ms: 0, cancelled: false, _raf: true, cb }); return h },
  IntersectionObserver: undefined,
  CustomEvent: globalThis.CustomEvent,
}
standInDocument.defaultView = standInWindow

// documentElement
standInDocument.documentElement = { scrollHeight: 1000 }

function makeRect(top) { return { top, left: 0, right: 0, bottom: top + 10, width: 0, height: 10 } }

class FakeElement extends EventTarget {
  constructor(localName, attrs = {}, children = []) {
    super()
    this.localName = localName
    this._attrs = new Map(Object.entries(attrs))
    this._children = children
    for (const c of children) c.parentElement = this
    this._id = attrs.id ?? null
    if (attrs.href) this._href = attrs.href
  }
  get ownerDocument() { return standInDocument }
  getAttribute(n) { return this._attrs.get(n) ?? (n === 'href' ? (this._href ?? null) : null) ?? null }
  setAttribute(n, v) { this._attrs.set(n, String(v)) }
  removeAttribute(n) { this._attrs.delete(n) }
  hasAttribute(n) { return this._attrs.has(n) || (n === 'href' && this._href != null) }
  get classList() {
    const self = this
    return { contains: (name) => String(self.getAttribute('class') ?? '').split(/\s+/).includes(name) }
  }
  get children() { return this._children }
  set children(v) { this._children = v; for (const c of v) c.parentElement = this }
  get textContent() { return this._children.map(c => c.textContent).join('') }
  get id() { return this._id }
  set id(v) { this._id = v; this._attrs.set('id', v) }
  querySelector(sel) {
    const all = this.querySelectorAll(sel)
    return all.length ? all[0] : null
  }
  querySelectorAll(sel) {
    const res = []
    const walk = (node) => {
      for (const c of (node.children || node._children || [])) {
        if (matches(c, sel)) res.push(c)
        walk(c)
      }
    }
    // direct handling for id selector
    if (sel.startsWith('#')) {
      const id = sel.slice(1)
      const found = findById(this, id)
      return found ? [found] : []
    }
    if (sel.includes('a[href^=')) {
      const walk2 = (node) => {
        for (const c of (node.children || node._children || [])) {
          if (c.localName === 'a') {
            const h = c.getAttribute('href')
            if (typeof h === 'string' && h.startsWith('#')) res.push(c)
          }
          walk2(c)
        }
      }
      walk2(this)
      return res
    }
    walk(this)
    return res.filter(el => matches(el, sel))
  }
  getBoundingClientRect() { return makeRect(this._top ?? 0) }
  focus() { standInDocument.activeElement = this }
  addEventListener() {}
  removeEventListener() {}
  _top = 0
}

function findById(root, id) {
  if (root.id === id) return root
  for (const c of (root.children || root._children || [])) {
    const r = findById(c, id)
    if (r) return r
  }
  return null
}

function matches(el, sel) {
  if (sel.startsWith('.')) {
    return String(el.getAttribute('class') ?? '').split(/\s+/).includes(sel.slice(1))
  }
  return false
}

function makeToc({ validTargets = true } = {}) {
  const intro = new FakeElement('h2', { id: 'intro' })
  intro._top = 0
  const install = new FakeElement('h2', { id: 'install' })
  install._top = 200
  const article = new FakeElement('article', { id: 'article', class: 'y2-article' }, [intro, install])
  // links
  const a1 = new FakeElement('a', { href: '#intro', class: '' })
  const a2 = new FakeElement('a', { href: '#install' })
  const aMissing = new FakeElement('a', { href: '#missing' })
  const ol = new FakeElement('ol', {}, [new FakeElement('li', {}, [a1]), new FakeElement('li', {}, [a2]), new FakeElement('li', {}, [aMissing])])
  const nav = new FakeElement('nav', { class: 'y2-table-of-contents', 'aria-label': 'Table of contents', 'data-y2-toc-target': '#article' }, [ol])
  // scope querySelector for #article
  // article must be findable via document.querySelector('#article') -> we handle in scope resolution: scope = found article
  // But scope resolution uses realm.document.querySelector(targetOption). Need document.querySelector.
  standInDocument.querySelector = (sel) => {
    if (sel === '#article') return article
    return null
  }
  standInDocument.getElementById = (id) => findById(article, id) || (id === 'article' ? article : null)
  // For headings query within scope: scope.querySelector('#intro') -> need scope has querySelector. FakeElement has querySelector. Good.
  // ensure article's querySelectorAll for # works via FakeElement. yes.
  if (!validTargets) {
    intro._id = 'nope-intro'
    install._id = 'nope-install'
  }
  return { nav, article, a1, a2, aMissing }
}

function traces(el) {
  return [...el._attrs.entries()].sort()
}



test('createTableOfContents: basic create/destroy', () => {
  const { nav } = makeToc()
  const handle = createTableOfContents(nav)
  handle.destroy()
  // idempotent
  handle.destroy()
})

test('createTableOfContents: invalid-markup not-a-table-of-contents', () => {
  const el = new FakeElement('div', { class: 'foo' })
  assert.throws(() => createTableOfContents(el), (e) => e instanceof YesteryearError && e.category === 'invalid-markup' && e.code === 'table-of-contents/not-a-table-of-contents')
})

test('createTableOfContents: unsupported realm', () => {
  const { nav } = makeToc()
  Object.defineProperty(nav, 'ownerDocument', { value: { defaultView: null }, configurable: true })
  assert.throws(() => createTableOfContents(nav), (e) => e instanceof YesteryearError && e.category === 'invalid-markup' && e.code === 'yesteryear/unsupported-realm')
})

test('createTableOfContents: invalid-argument invalid target option', () => {
  const { nav } = makeToc()
  assert.throws(() => createTableOfContents(nav, { target: null }), (e) => e instanceof YesteryearError && e.category === 'invalid-argument' && e.code === 'table-of-contents/invalid-target')
})

test('createTableOfContents: invalid-target selector no match', () => {
  const { nav } = makeToc()
  assert.throws(() => createTableOfContents(nav, { target: '#nope' }), (e) => e instanceof YesteryearError && e.category === 'invalid-argument' && e.code === 'table-of-contents/invalid-target')
})

test('createTableOfContents: no-targets when no link resolves', () => {
  const { nav } = makeToc({ validTargets: false })
  assert.throws(() => createTableOfContents(nav), (e) => e instanceof YesteryearError && e.category === 'invalid-markup' && e.code === 'table-of-contents/no-targets')
})

test('createTableOfContents: already-enhanced double create', () => {
  const { nav } = makeToc()
  const h = createTableOfContents(nav)
  assert.throws(() => createTableOfContents(nav), (e) => e instanceof YesteryearError && e.category === 'invalid-state' && e.code === 'table-of-contents/already-enhanced')
  h.destroy()
})

test('createTableOfContents: failed create changes nothing', () => {
  const { nav } = makeToc({ validTargets: false })
  const before = traces(nav)
  assert.throws(() => createTableOfContents(nav))
  assert.deepEqual(traces(nav), before)
})


