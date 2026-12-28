import { createControllerLifecycle } from '../../controller-lifecycle/controller-lifecycle.js'
import { controllerRealm } from '../../realm/realm.js'
import { YesteryearError } from '../../yesteryear-error/yesteryear-error.js'

export interface TableOfContentsHandle { destroy(): void }
export interface TableOfContentsOptions { target?: Element | string }

export function createTableOfContents(root: Element, options?: TableOfContentsOptions): TableOfContentsHandle {
  if (!root || typeof root.getAttribute !== 'function' || !String(root.getAttribute('class') ?? '').split(/\s+/).includes('y2-table-of-contents')) {
    throw new YesteryearError('invalid-markup', 'table-of-contents/not-a-table-of-contents', 'x')
  }
  const realm = controllerRealm(root)
  const opts = options ?? {}
  if (opts.target !== undefined && !(typeof opts.target === 'object' && opts.target !== null && 'getAttribute' in opts.target) && typeof opts.target !== 'string') {
    throw new YesteryearError('invalid-argument', 'table-of-contents/invalid-target', 'x')
  }
  const dataTarget = root.getAttribute('data-y2-toc-target')
  const targetOption = opts.target ?? (dataTarget || undefined)
  let scope: Element | Document = realm.document
  if (targetOption !== undefined) {
    if (typeof targetOption === 'object' && targetOption !== null && 'getAttribute' in targetOption) scope = targetOption as Element
    else {
      const found = realm.document.querySelector(targetOption as string)
      if (!found) throw new YesteryearError('invalid-argument', 'table-of-contents/invalid-target', 'x')
      scope = found as Element
    }
  }
  const anchors = [...root.querySelectorAll('a[href^="#"]')] as HTMLAnchorElement[]
  const entries: { link: HTMLAnchorElement; id: string; target: Element }[] = []
  for (const link of anchors) {
    const id = (link.getAttribute('href') ?? '').slice(1)
    if (!id) continue
    let target = (scope as { querySelector?: (s: string) => Element | null }).querySelector?.('#' + id) ?? null
    if (!target && scope === realm.document) target = realm.document.getElementById(id)
    if (target) entries.push({ link, id, target })
  }
  if (entries.length === 0) throw new YesteryearError('invalid-markup', 'table-of-contents/no-targets', 'x')

  let destroyedFlag = false
  const clearActive = () => { for (const { link } of entries) link.removeAttribute('aria-current') }
  const setActive = (id: string | null) => {
    clearActive()
    if (id) entries.find(e => e.id === id)?.link.setAttribute('aria-current', 'location')
  }
  const computeActive = () => {
    if (destroyedFlag) return
    let candidate: (typeof entries)[number] | null = null
    for (const entry of entries) { if (entry.target.getBoundingClientRect().top <= 100) candidate = entry; else break }
    if (!candidate && entries.length) candidate = entries[0]
    if (realm.window.innerHeight + realm.window.scrollY >= realm.document.documentElement.scrollHeight - 2 && entries.length) candidate = entries[entries.length - 1]
    setActive(candidate ? candidate.id : null)
  }
  const lifecycle = createControllerLifecycle(root, 'table-of-contents', () => { destroyedFlag = true; clearActive() })
  lifecycle.listen(realm.window, 'scroll', () => { if (!destroyedFlag) computeActive() }, { passive: true })
  try { computeActive() } catch { /* ignore */ }
  return { destroy: lifecycle.destroy }
}
