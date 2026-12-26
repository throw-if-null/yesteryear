import { createControllerLifecycle } from '../../controller-lifecycle/controller-lifecycle.js'
import { controllerRealm } from '../../realm/realm.js'
import { YesteryearError } from '../../yesteryear-error/yesteryear-error.js'

/** The `detail` of the `y2:tag-input-change` event. */
export interface TagInputChangeDetail {
  /** The tags after the change, a copy. */
  readonly tags: string[]
}

declare global {
  interface GlobalEventHandlersEventMap {
    'y2:tag-input-change': CustomEvent<TagInputChangeDetail>
  }
}

export interface TagInputOptions {
  /** A positive integer cap on the number of tags. Default: no cap. */
  maxTags?: number
}

export interface TagInputHandle {
  /** A copy of the current tags. */
  readonly tags: string[]
  /** Adds one tag (trimmed). Strict: raises on a non-string, an empty value, a duplicate or a cap breach. */
  addTag(tag: string): void
  /** Removes one tag by its exact value. Strict: raises on a non-string or an unknown tag. */
  removeTag(tag: string): void
  /** Removes the listeners and the mark, leaves the chips and the hidden input as they are. Idempotent. */
  destroy(): void
}

const CLOSE_PATH = 'M6 6L18 18M18 6L6 18'

function parseTags(value: string): string[] {
  const result: string[] = []
  const seen = new Set<string>()
  for (const part of value.split(',')) {
    const trimmed = part.trim()
    if (trimmed === '') continue
    if (seen.has(trimmed)) continue
    seen.add(trimmed)
    result.push(trimmed)
  }
  return result
}

/**
 * Makes an element with `y2-tag-input` a tag input. It renders chips from the hidden input's
 * comma-separated value, wires Enter/comma to add, Backspace on an empty entry to remove the last
 * tag, and remove buttons to delete their chip. The entry input keeps focus when adding; after a
 * removal focus moves to the previous remove button, else the next, else the entry input.
 *
 * The element may be in any same-origin document or shadow root. Another realm raises
 * `invalid-markup` `yesteryear/unsupported-realm` (D-42). The controller reads the markup once:
 * after creation, change the parts by `destroy()` and a new `createTagInput` call.
 *
 * Raises a `YesteryearError` and leaves the element as it was:
 *
 * - `invalid-markup` `tag-input/not-a-tag-input`: `root` is not an element carrying `y2-tag-input`.
 * - `invalid-markup` `yesteryear/unsupported-realm`: the element belongs to an unsupported realm.
 * - `invalid-markup` `tag-input/missing-entry`: the `.y2-tag-input-entry` input is missing.
 * - `invalid-markup` `tag-input/missing-list`: the `.y2-tag-input-list` list is missing.
 * - `invalid-markup` `tag-input/invalid-hidden`: the hidden input, when present, is not an `<input type="hidden">`.
 * - `invalid-argument` `tag-input/invalid-option`: `options` is not an object, or `maxTags` is not a positive integer.
 * - `invalid-state` `tag-input/already-enhanced`: `root` already has a tag-input controller.
 * - `invalid-argument` `tag-input/not-a-string`: `addTag()` or `removeTag()` gets a non-string.
 * - `invalid-argument` `tag-input/empty-tag`: `addTag()` gets an empty (after trim) tag.
 * - `invalid-argument` `tag-input/duplicate-tag`: `addTag()` gets a tag already present.
 * - `invalid-argument` `tag-input/too-many-tags`: `addTag()` would exceed `maxTags`.
 * - `invalid-argument` `tag-input/unknown-tag`: `removeTag()` gets a tag not present.
 *
 * After `destroy()`, every handle member raises `invalid-state` `tag-input/destroyed`.
 */
export function createTagInput(root: Element, options?: TagInputOptions): TagInputHandle {
  if (!root || typeof root.getAttribute !== 'function' || !String(root.getAttribute('class') ?? '').split(/\s+/).includes('y2-tag-input')) {
    throw new YesteryearError('invalid-markup', 'tag-input/not-a-tag-input', 'needs y2-tag-input.')
  }
  const realm = controllerRealm(root)
  const { document } = realm

  const entry = root.querySelector('.y2-tag-input-entry')
  if (!entry) {
    throw new YesteryearError('invalid-markup', 'tag-input/missing-entry', 'needs an entry input.')
  }
  const list = root.querySelector('.y2-tag-input-list')
  if (!list) {
    throw new YesteryearError('invalid-markup', 'tag-input/missing-list', 'needs a list.')
  }
  const hidden = root.querySelector('.y2-tag-input-hidden')
  if (hidden) {
    if (!(hidden.localName === 'input' && hidden.getAttribute('type') === 'hidden')) {
      throw new YesteryearError('invalid-markup', 'tag-input/invalid-hidden', 'the hidden part must be an <input type="hidden">.')
    }
  }

  if (options !== undefined) {
    if (typeof options !== 'object' || options === null) {
      throw new YesteryearError('invalid-argument', 'tag-input/invalid-option', 'options must be an object.')
    }
    if (options.maxTags !== undefined) {
      if (typeof options.maxTags !== 'number' || !Number.isInteger(options.maxTags) || options.maxTags <= 0) {
        throw new YesteryearError('invalid-argument', 'tag-input/invalid-option', 'maxTags must be a positive integer.')
      }
    }
  }

  const maxTags = options?.maxTags

  let tags: string[] = []
  if (hidden) {
    tags = parseTags((hidden as HTMLInputElement).value ?? '')
  }

  const lifecycle = createControllerLifecycle(root, 'tag-input', () => {})

  const writeHidden = () => {
    if (hidden) (hidden as HTMLInputElement).value = tags.join(',')
  }

  const dispatch = () => {
    root.dispatchEvent(new CustomEvent<TagInputChangeDetail>('y2:tag-input-change', {
      bubbles: true,
      cancelable: false,
      composed: false,
      detail: { tags: [...tags] },
    }))
  }

  const render = () => {
    list.textContent = ''
    for (const tag of tags) {
      const li = document.createElement('li')
      li.className = 'y2-tag-input-tag'

      const span = document.createElement('span')
      span.className = 'y2-tag-input-label'
      span.textContent = tag
      li.append(span)

      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'y2-tag-input-remove'
      button.setAttribute('aria-label', `Remove tag ${tag}`)

      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      svg.setAttribute('class', 'y2-icon')
      svg.setAttribute('viewBox', '0 0 24 24')
      svg.setAttribute('fill', 'none')
      svg.setAttribute('stroke', 'currentColor')
      svg.setAttribute('stroke-width', '2')
      svg.setAttribute('stroke-linecap', 'round')
      svg.setAttribute('stroke-linejoin', 'round')
      svg.setAttribute('aria-hidden', 'true')
      svg.setAttribute('focusable', 'false')
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      path.setAttribute('d', CLOSE_PATH)
      svg.append(path)
      button.append(svg)

      const tagValue = tag
      button.addEventListener('click', () => {
        const index = tags.indexOf(tagValue)
        if (index === -1) return
        removeAtIndex(index, true)
      }, { signal: lifecycle.signal })

      li.append(button)
      list.append(li)
    }
  }

  const removeAtIndex = (index: number, userInitiated: boolean) => {
    if (index < 0 || index >= tags.length) return
    tags.splice(index, 1)
    render()
    writeHidden()
    if (userInitiated) {
      const buttons = Array.from(list.querySelectorAll('.y2-tag-input-remove'))
      let target: Element
      if (index > 0 && buttons[index - 1]) target = buttons[index - 1] as Element
      else if (index < buttons.length) target = buttons[index] as Element
      else target = entry as Element
      try { (target as HTMLElement).focus() } catch { /* ignore */ }
      dispatch()
    }
  }

  const commit = () => {
    const value = (entry as HTMLInputElement).value
    const parts = parseTags(value)
    const toAdd: string[] = []
    const seen = new Set(tags)
    for (const part of parts) {
      if (seen.has(part)) continue
      if (maxTags !== undefined && tags.length + toAdd.length >= maxTags) {
        // stop: cannot add more
        break
      }
      seen.add(part)
      toAdd.push(part)
    }
    if (toAdd.length === 0) {
      // nothing added: keep the text, no event
      return
    }
    for (const t of toAdd) tags.push(t)
    render()
    writeHidden()
    // clear entry
    ;(entry as HTMLInputElement).value = ''
    dispatch()
  }

  // initial render
  render()
  writeHidden()

  // listeners
  entry.addEventListener('keydown', (event) => {
    const ke = event as KeyboardEvent
    if (ke.key === 'Enter') {
      ke.preventDefault()
      commit()
    } else if (ke.key === ',') {
      ke.preventDefault()
      commit()
    } else if (ke.key === 'Backspace' && (entry as HTMLInputElement).value === '') {
      if (tags.length > 0) {
        removeAtIndex(tags.length - 1, true)
      }
    }
  }, { signal: lifecycle.signal })

  entry.addEventListener('input', () => {
    if ((entry as HTMLInputElement).value.includes(',')) {
      commit()
    }
  }, { signal: lifecycle.signal })

  const handle: TagInputHandle = {
    get tags() {
      lifecycle.assertLive()
      return [...tags]
    },
    addTag(tag: string) {
      lifecycle.assertLive()
      if (typeof tag !== 'string') {
        throw new YesteryearError('invalid-argument', 'tag-input/not-a-string', 'addTag needs a string.')
      }
      const trimmed = tag.trim()
      if (trimmed === '') {
        throw new YesteryearError('invalid-argument', 'tag-input/empty-tag', 'addTag needs a non-empty tag.')
      }
      if (tags.includes(trimmed)) {
        throw new YesteryearError('invalid-argument', 'tag-input/duplicate-tag', 'that tag is already present.')
      }
      if (maxTags !== undefined && tags.length >= maxTags) {
        throw new YesteryearError('invalid-argument', 'tag-input/too-many-tags', 'too many tags.')
      }
      tags.push(trimmed)
      render()
      writeHidden()
    },
    removeTag(tag: string) {
      lifecycle.assertLive()
      if (typeof tag !== 'string') {
        throw new YesteryearError('invalid-argument', 'tag-input/not-a-string', 'removeTag needs a string.')
      }
      const index = tags.indexOf(tag)
      if (index === -1) {
        throw new YesteryearError('invalid-argument', 'tag-input/unknown-tag', 'that tag is not present.')
      }
      removeAtIndex(index, false)
    },
    destroy: lifecycle.destroy,
  }

  return handle
}
