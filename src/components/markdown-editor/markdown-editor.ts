import { createControllerLifecycle } from '../../controller-lifecycle/controller-lifecycle.js'
import { controllerRealm } from '../../realm/realm.js'
import { YesteryearError } from '../../yesteryear-error/yesteryear-error.js'

export interface MarkdownEditorOptions {
  // Reserved for future growth. The index signature keeps this an object type rather than an
  // empty one, matching the other families' option shapes.
  [key: string]: unknown
}

export interface MarkdownEditorHandle {
  /** The current mode (`write`, `preview` or `split`). */
  readonly mode: string
  /** Sets the mode. Raises `markdown-editor/invalid-mode` for an unknown mode. */
  setMode(mode: string): void
  /** Runs a formatting command programmatically. Dispatches the native `input` event. */
  command(name: string): void
  /** Inserts text at the caret and dispatches the native `input` event. */
  insert(text: string): void
  /** Removes the listeners and the mark, leaves the value and the mode attribute. Idempotent. */
  destroy(): void
}

const KNOWN_COMMANDS = new Set([
  'bold',
  'italic',
  'link',
  'heading',
  'quote',
  'code',
  'code-block',
  'image',
])
const KNOWN_MODES = new Set(['write', 'preview', 'split'])

const MODE_BUTTON_ATTR = 'data-y2-mode-button'
const COMMAND_ATTR = 'data-y2-command'

function isButton(element: Element): boolean {
  return element.localName === 'button' && element.getAttribute('type') === 'button'
}

/**
 * Makes an element with `y2-markdown-editor` a Markdown editor. It wires the toolbar's
 * `data-y2-command` buttons to edit the root's `<textarea>` with sensible Markdown syntax,
 * dispatches the native `input` event on every value change, and drives `data-y2-mode`
 * (write / preview / split) from the `data-y2-mode-button` buttons, optionally composed with a
 * `createToggleGroup` on their group through the published `y2:toggle-group-change` event.
 *
 * The element may be in any same-origin document or shadow root. Another realm raises
 * `invalid-markup` `yesteryear/unsupported-realm` (D-42). The controller reads the markup once:
 * after creation, change the parts by `destroy()` and a new `createMarkdownEditor` call.
 *
 * The controller never parses Markdown and never renders into the preview pane: the app owns
 * preview content and mode persistence.
 *
 * Raises a `YesteryearError` and leaves the element as it was:
 *
 * - `invalid-markup` `markdown-editor/not-a-markdown-editor`: `root` is not an element carrying `y2-markdown-editor`.
 * - `invalid-markup` `yesteryear/unsupported-realm`: the element belongs to an unsupported realm.
 * - `invalid-markup` `markdown-editor/missing-textarea`: the root holds no `<textarea>`.
 * - `invalid-markup` `markdown-editor/not-a-button`: a `[data-y2-command]` or `[data-y2-mode-button]` button is not a `<button type="button">`.
 * - `invalid-markup` `markdown-editor/invalid-command`: a `[data-y2-command]` button carries an unknown command.
 * - `invalid-markup` `markdown-editor/invalid-mode-button`: a `[data-y2-mode-button]` button carries an unknown mode.
 * - `invalid-argument` `markdown-editor/invalid-option`: `options` is not an object.
 * - `invalid-state` `markdown-editor/already-enhanced`: `root` already has a markdown-editor controller.
 * - `invalid-argument` `markdown-editor/invalid-mode`: `setMode()` gets an unknown mode.
 * - `invalid-argument` `markdown-editor/invalid-command`: `command()` gets an unknown command.
 * - `invalid-argument` `markdown-editor/not-a-string`: `insert()` gets a non-string.
 *
 * After `destroy()`, every handle member raises `invalid-state` `markdown-editor/destroyed`.
 */
export function createMarkdownEditor(root: Element, options?: MarkdownEditorOptions): MarkdownEditorHandle {
  if (!root || typeof root.getAttribute !== 'function' || !String(root.getAttribute('class') ?? '').split(/\s+/).includes('y2-markdown-editor')) {
    throw new YesteryearError('invalid-markup', 'markdown-editor/not-a-markdown-editor', 'needs y2-markdown-editor.')
  }
  controllerRealm(root)

  const textarea = root.querySelector('textarea') as HTMLTextAreaElement | null
  if (!textarea) {
    throw new YesteryearError('invalid-markup', 'markdown-editor/missing-textarea', 'needs a <textarea>.')
  }

  const commandButtons = [...root.querySelectorAll(`[${COMMAND_ATTR}]`)]
  for (const button of commandButtons) {
    if (!isButton(button)) {
      throw new YesteryearError('invalid-markup', 'markdown-editor/not-a-button', 'a command control must be a <button type="button">.')
    }
    const command = button.getAttribute(COMMAND_ATTR)
    if (!command || !KNOWN_COMMANDS.has(command)) {
      throw new YesteryearError('invalid-markup', 'markdown-editor/invalid-command', 'unknown command.')
    }
  }

  const modeButtons = [...root.querySelectorAll(`[${MODE_BUTTON_ATTR}]`)]
  for (const button of modeButtons) {
    if (!isButton(button)) {
      throw new YesteryearError('invalid-markup', 'markdown-editor/not-a-button', 'a mode control must be a <button type="button">.')
    }
    const mode = button.getAttribute(MODE_BUTTON_ATTR)
    if (!mode || !KNOWN_MODES.has(mode)) {
      throw new YesteryearError('invalid-markup', 'markdown-editor/invalid-mode-button', 'unknown mode button.')
    }
  }

  if (options !== undefined) {
    if (typeof options !== 'object' || options === null) {
      throw new YesteryearError('invalid-argument', 'markdown-editor/invalid-option', 'options must be an object.')
    }
  }

  const lifecycle = createControllerLifecycle(root, 'markdown-editor', () => {
    // listeners are removed by the AbortController; nothing else to undo.
  })

  const knownModes = KNOWN_MODES

  const currentMode = () => root.getAttribute('data-y2-mode') || 'write'

  // Ensure a default attribute so the CSS pane rules apply even when the markup omitted it.
  if (!root.getAttribute('data-y2-mode')) {
    root.setAttribute('data-y2-mode', 'write')
  }

  const syncModeButtons = (mode: string) => {
    for (const button of modeButtons) {
      button.setAttribute('aria-pressed', String(button.getAttribute(MODE_BUTTON_ATTR) === mode))
    }
  }

  const applyMode = (mode: string) => {
    root.setAttribute('data-y2-mode', mode)
    syncModeButtons(mode)
  }

  syncModeButtons(currentMode())

  const dispatchInput = () => {
    textarea.dispatchEvent(new Event('input', { bubbles: true }))
  }

  const lineRange = (value: string, start: number, end: number) => {
    let lineStart = value.lastIndexOf('\n', start - 1) + 1
    let lineEnd = value.indexOf('\n', end)
    if (lineEnd === -1) lineEnd = value.length
    if (start === end) {
      // keep the current line even for an empty selection
      lineStart = value.lastIndexOf('\n', start - 1) + 1
      lineEnd = value.indexOf('\n', start)
      if (lineEnd === -1) lineEnd = value.length
    }
    return { lineStart, lineEnd }
  }

  const runCommand = (name: string) => {
    if (textarea.disabled) return

    const value = textarea.value
    const start = textarea.selectionStart ?? 0
    const end = textarea.selectionEnd ?? 0
    const selected = value.slice(start, end)

    if (name === 'bold' || name === 'italic' || name === 'code') {
      const marker = name === 'bold' ? '**' : name === 'italic' ? '*' : '`'
      if (start === end) {
        const replacement = marker + marker
        textarea.setRangeText(replacement, start, end, 'end')
        textarea.selectionStart = start + marker.length
        textarea.selectionEnd = start + marker.length
      } else if (selected.startsWith(marker) && selected.endsWith(marker) && selected.length >= marker.length * 2) {
        const inner = selected.slice(marker.length, selected.length - marker.length)
        textarea.setRangeText(inner, start, end, 'end')
        textarea.selectionStart = start
        textarea.selectionEnd = start + inner.length
      } else if (start >= marker.length && end + marker.length <= value.length &&
        value.slice(start - marker.length, start) === marker &&
        value.slice(end, end + marker.length) === marker) {
        // The selection is the inner text of an already-wrapped span.
        textarea.setRangeText(selected, start - marker.length, end + marker.length, 'end')
        textarea.selectionStart = start - marker.length
        textarea.selectionEnd = end - marker.length
      } else {
        const replacement = marker + selected + marker
        textarea.setRangeText(replacement, start, end, 'end')
        textarea.selectionStart = start + marker.length
        textarea.selectionEnd = end + marker.length
      }
    } else if (name === 'link') {
      const label = selected === '' ? 'link text' : selected
      const replacement = `[${label}](url)`
      textarea.setRangeText(replacement, start, end, 'end')
      const urlStart = replacement.indexOf('(url)') + 1
      textarea.selectionStart = start + urlStart
      textarea.selectionEnd = start + urlStart + 3
    } else if (name === 'heading') {
      const { lineStart, lineEnd } = lineRange(value, start, end)
      const block = value.slice(lineStart, lineEnd)
      const lines = block.split('\n')
      const prefix = '## '
      const all = lines.every(line => line.startsWith(prefix))
      const newLines = all ? lines.map(line => line.slice(prefix.length)) : lines.map(line => prefix + line)
      const replacement = newLines.join('\n')
      const added = !all
      textarea.setRangeText(replacement, lineStart, lineEnd, 'end')
      textarea.selectionStart = lineStart
      textarea.selectionEnd = lineStart + replacement.length
      // shift the caret is not needed; selection covers the block
      void added
    } else if (name === 'quote') {
      const { lineStart, lineEnd } = lineRange(value, start, end)
      const block = value.slice(lineStart, lineEnd)
      const lines = block.split('\n')
      const prefix = '> '
      const all = lines.every(line => line.startsWith(prefix))
      const newLines = all ? lines.map(line => line.slice(prefix.length)) : lines.map(line => prefix + line)
      const replacement = newLines.join('\n')
      textarea.setRangeText(replacement, lineStart, lineEnd, 'end')
      textarea.selectionStart = lineStart
      textarea.selectionEnd = lineStart + replacement.length
    } else if (name === 'code-block') {
      const { lineStart, lineEnd } = lineRange(value, start, end)
      const block = value.slice(lineStart, lineEnd)
      if (start === end) {
        const replacement = '```\n\n```'
        textarea.setRangeText(replacement, lineStart, lineEnd, 'end')
        textarea.selectionStart = lineStart + 4
        textarea.selectionEnd = lineStart + 4
      } else {
        const replacement = '```\n' + block + '\n```'
        textarea.setRangeText(replacement, lineStart, lineEnd, 'end')
        textarea.selectionStart = lineStart + 4
        textarea.selectionEnd = lineStart + 4 + block.length
      }
    } else if (name === 'image') {
      const alt = selected === '' ? 'alt text' : selected
      const replacement = `![${alt}](url)`
      textarea.setRangeText(replacement, start, end, 'end')
      const altStart = 2 // '!['
      textarea.selectionStart = start + altStart
      textarea.selectionEnd = start + altStart + alt.length
    }

    dispatchInput()
  }

  // Command buttons.
  for (const button of commandButtons) {
    const command = button.getAttribute(COMMAND_ATTR) as string
    button.addEventListener('click', () => {
      runCommand(command)
    }, { signal: lifecycle.signal })
  }

  // Mode buttons.
  for (const button of modeButtons) {
    button.addEventListener('click', () => {
      const group = button.parentElement ? button.parentElement.closest('[role="group"]') : null
      const enhanced = !!group && Object.prototype.hasOwnProperty.call(group, Symbol.for('@throw-if-null/yesteryear:toggle-group'))
      if (enhanced) return
      const mode = button.getAttribute(MODE_BUTTON_ATTR)
      if (mode) applyMode(mode)
    }, { signal: lifecycle.signal })
  }

  // Composition with a ToggleGroup created on the mode buttons' group: apply the mode from its event.
  root.addEventListener('y2:toggle-group-change', (event) => {
    const target = (event as Event).target as Element | null
    if (!target || !modeButtons.some(button => target.contains(button))) return
    const detail = (event as CustomEvent<{ value?: string[] }>).detail
    const value = detail && Array.isArray(detail.value) ? detail.value : []
    const mode = value.length > 0 ? value[0] : null
    if (mode && knownModes.has(mode)) {
      applyMode(mode)
    }
  }, { signal: lifecycle.signal })

  // Keyboard shortcuts while the textarea has focus.
  textarea.addEventListener('keydown', (event) => {
    const ke = event as KeyboardEvent
    if (!(ke.ctrlKey || ke.metaKey)) return
    if (ke.altKey) return
    const key = ke.key.toLowerCase()
    let command: string | null = null
    if (key === 'b') command = 'bold'
    else if (key === 'i') command = 'italic'
    else if (key === 'k') command = 'link'
    if (!command) return
    ke.preventDefault()
    runCommand(command)
  }, { signal: lifecycle.signal })

  const handle: MarkdownEditorHandle = {
    get mode() {
      lifecycle.assertLive()
      return currentMode()
    },
    setMode(mode: string) {
      lifecycle.assertLive()
      if (typeof mode !== 'string' || !knownModes.has(mode)) {
        throw new YesteryearError('invalid-argument', 'markdown-editor/invalid-mode', 'unknown mode.')
      }
      applyMode(mode)
    },
    command(name: string) {
      lifecycle.assertLive()
      if (typeof name !== 'string' || !KNOWN_COMMANDS.has(name)) {
        throw new YesteryearError('invalid-argument', 'markdown-editor/invalid-command', 'unknown command.')
      }
      runCommand(name)
    },
    insert(text: string) {
      lifecycle.assertLive()
      if (typeof text !== 'string') {
        throw new YesteryearError('invalid-argument', 'markdown-editor/not-a-string', 'insert needs a string.')
      }
      const start = textarea.selectionStart ?? 0
      const end = textarea.selectionEnd ?? 0
      textarea.setRangeText(text, start, end, 'end')
      textarea.selectionStart = start + text.length
      textarea.selectionEnd = start + text.length
      dispatchInput()
    },
    destroy: lifecycle.destroy,
  }

  return handle
}
