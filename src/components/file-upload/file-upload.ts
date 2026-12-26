import { createControllerLifecycle } from '../../controller-lifecycle/controller-lifecycle.js'
import { controllerRealm } from '../../realm/realm.js'
import { YesteryearError } from '../../yesteryear-error/yesteryear-error.js'

/** The `detail` of the `y2:file-upload-change` event. */
export interface FileUploadChangeDetail {
  /** The selected file, or `null` after a removal. */
  readonly file: File | null
}

declare global {
  interface GlobalEventHandlersEventMap {
    'y2:file-upload-change': CustomEvent<FileUploadChangeDetail>
  }
}

export interface FileUploadOptions {
  /** Accepted MIME types or extensions, comma-separated (e.g. `image/*`, `.png`). Defaults to the input's `accept`, or `image/*`. */
  accept?: string
  /** Maximum file size in bytes. */
  maxSize?: number
}

export interface FileUploadHandle {
  /** The currently selected file, or `null`. */
  readonly file: File | null
  /** Drives the progress bar: clamps 0–100, shows it while 0 < percent < 100, hides it at 0 and 100. Raises `file-upload/not-a-number` for a non-number. */
  setProgress(percent: number): void
  /** Writes a message into the error region and unhides it. Raises `file-upload/not-a-string` for a non-string. */
  setError(message: string): void
  /** Clears the selection, the preview, the input's files, the error and the progress; leaves alt/caption text untouched. Dispatches no event. */
  reset(): void
  /** `reset()`'s cleanup plus listeners and the mark. Idempotent. */
  destroy(): void
}

function acceptMatches(file: File, accept: string): boolean {
  const tokens = accept.split(',').map(token => token.trim()).filter(token => token !== '')
  if (tokens.length === 0) return true
  const name = file.name.toLowerCase()
  const type = (file.type || '').toLowerCase()
  return tokens.some(token => {
    const t = token.toLowerCase()
    if (t.startsWith('.')) {
      return name.endsWith(t)
    }
    if (t.includes('/')) {
      if (t.endsWith('/*')) {
        return type.startsWith(t.slice(0, -1))
      }
      return type === t
    }
    if (name.endsWith('.' + t)) return true
    return type === t
  })
}

export function createFileUpload(root: Element, options?: FileUploadOptions): FileUploadHandle {
  if (!root || typeof root.getAttribute !== 'function' || !String(root.getAttribute('class') ?? '').split(/\s+/).includes('y2-file-upload')) {
    throw new YesteryearError('invalid-markup', 'file-upload/not-a-file-upload', 'needs y2-file-upload.')
  }
  controllerRealm(root)

  const input = root.querySelector('.y2-file-upload-input') as (HTMLInputElement | null)
  if (!input || !(input.localName === 'input' && input.getAttribute('type') === 'file')) {
    throw new YesteryearError('invalid-markup', 'file-upload/missing-input', 'needs a file input.')
  }

  const zone = root.querySelector('.y2-file-upload-zone') as (HTMLElement | null)
  if (!zone || zone.localName !== 'label') {
    throw new YesteryearError('invalid-markup', 'file-upload/missing-zone', 'needs a label zone.')
  }
  const bound = zone.contains(input) || (input.id !== '' && zone.getAttribute('for') === input.id)
  if (!bound) {
    throw new YesteryearError('invalid-markup', 'file-upload/missing-zone', 'the zone must be bound to the input.')
  }

  const removeBtn = root.querySelector('.y2-file-upload-remove') as (HTMLElement | null)
  if (removeBtn && !(removeBtn.localName === 'button' && removeBtn.getAttribute('type') === 'button')) {
    throw new YesteryearError('invalid-markup', 'file-upload/not-a-button', 'the remove control must be a <button type="button">.')
  }

  const errorRegion = root.querySelector('.y2-file-upload-error') as (HTMLElement | null)
  if (!errorRegion || !(errorRegion.localName === 'p' || errorRegion.localName === 'span') || errorRegion.getAttribute('role') !== 'alert') {
    throw new YesteryearError('invalid-markup', 'file-upload/missing-error', 'needs an alert region.')
  }

  const progressEl = root.querySelector('.y2-file-upload-progress') as (HTMLProgressElement | null)
  if (progressEl && progressEl.localName !== 'progress') {
    throw new YesteryearError('invalid-markup', 'file-upload/invalid-progress', 'the progress part must be a <progress>.')
  }

  if (options !== undefined) {
    if (typeof options !== 'object' || options === null) {
      throw new YesteryearError('invalid-argument', 'file-upload/invalid-option', 'options must be an object.')
    }
    if (options.accept !== undefined && typeof options.accept !== 'string') {
      throw new YesteryearError('invalid-argument', 'file-upload/invalid-option', 'accept must be a string.')
    }
    if (options.maxSize !== undefined) {
      if (typeof options.maxSize !== 'number' || options.maxSize <= 0) {
        throw new YesteryearError('invalid-argument', 'file-upload/invalid-option', 'maxSize must be a positive number.')
      }
    }
  }

  const accept = options?.accept ?? (input.getAttribute('accept') || 'image/*')
  const maxSize = options?.maxSize

  const preview = root.querySelector('.y2-file-upload-preview') as (HTMLImageElement | null)

  let currentFile: File | null = null
  let objectUrl: string | null = null
  let dragCounter = 0

  const clearDom = () => {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl)
      objectUrl = null
    }
    currentFile = null
    if (preview) {
      preview.hidden = true
      try { preview.removeAttribute('src') } catch { /* ignore */ }
      preview.src = ''
    }
    if (removeBtn) removeBtn.hidden = true
    try {
      const dt = new DataTransfer()
      input.files = dt.files
    } catch { /* ignore */ }
    errorRegion.textContent = ''
    errorRegion.hidden = true
    input.removeAttribute('aria-invalid')
    if (progressEl) {
      progressEl.hidden = true
      try { progressEl.value = 0 } catch { /* ignore */ }
    }
  }

  const cleanup = () => {
    clearDom()
  }

  const lifecycle = createControllerLifecycle(root, 'file-upload', cleanup)

  const dispatchChange = (file: File | null) => {
    root.dispatchEvent(new CustomEvent<FileUploadChangeDetail>('y2:file-upload-change', {
      bubbles: true,
      cancelable: false,
      composed: false,
      detail: { file },
    }))
  }

  const selectFile = (file: File) => {
    const typeOk = acceptMatches(file, accept)
    const sizeOk = maxSize === undefined || file.size <= maxSize
    if (!typeOk || !sizeOk) {
      const reason = !typeOk ? 'File type not accepted.' : 'File is too large.'
      errorRegion.textContent = reason
      errorRegion.hidden = false
      input.setAttribute('aria-invalid', 'true')
      try { input.focus() } catch { /* ignore */ }
      return
    }
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl)
      objectUrl = null
    }
    if (file.type.startsWith('image/')) {
      objectUrl = URL.createObjectURL(file)
      if (preview) {
        preview.src = objectUrl
        preview.hidden = false
      }
    } else if (preview) {
      preview.hidden = true
      try { preview.removeAttribute('src') } catch { /* ignore */ }
      preview.src = ''
    }
    currentFile = file
    if (removeBtn) removeBtn.hidden = false
    errorRegion.textContent = ''
    errorRegion.hidden = true
    input.removeAttribute('aria-invalid')
    if (progressEl) {
      progressEl.hidden = true
      try { progressEl.value = 0 } catch { /* ignore */ }
    }
    dispatchChange(file)
  }

  const onPick = () => {
    const files = input.files
    if (!files || files.length === 0) return
    selectFile(files[0])
  }

  const onRemove = () => {
    clearDom()
    dispatchChange(null)
  }

  const onDragEnter = (event: Event) => {
    event.preventDefault()
    dragCounter += 1
    root.setAttribute('data-y2-dragover', '')
  }
  const onDragOver = (event: Event) => {
    event.preventDefault()
    if (event instanceof DragEvent && event.dataTransfer) {
      event.dataTransfer.dropEffect = 'copy'
    }
    if (!root.hasAttribute('data-y2-dragover')) root.setAttribute('data-y2-dragover', '')
  }
  const onDragLeave = (event: Event) => {
    event.preventDefault()
    if (dragCounter > 0) dragCounter -= 1
    if (dragCounter === 0) root.removeAttribute('data-y2-dragover')
  }
  const onDrop = (event: Event) => {
    event.preventDefault()
    dragCounter = 0
    root.removeAttribute('data-y2-dragover')
    const de = event as DragEvent
    const files = de.dataTransfer?.files
    if (!files || files.length === 0) return
    const file = files[0]
    try {
      const dt = new DataTransfer()
      dt.items.add(file)
      input.files = dt.files
    } catch { /* ignore */ }
    selectFile(file)
  }

  input.addEventListener('change', onPick, { signal: lifecycle.signal })
  if (removeBtn) removeBtn.addEventListener('click', onRemove, { signal: lifecycle.signal })
  zone.addEventListener('dragenter', onDragEnter, { signal: lifecycle.signal })
  zone.addEventListener('dragover', onDragOver, { signal: lifecycle.signal })
  zone.addEventListener('dragleave', onDragLeave, { signal: lifecycle.signal })
  zone.addEventListener('drop', onDrop, { signal: lifecycle.signal })

  const handle: FileUploadHandle = {
    get file() {
      lifecycle.assertLive()
      return currentFile
    },
    setProgress(percent: number) {
      lifecycle.assertLive()
      if (typeof percent !== 'number') {
        throw new YesteryearError('invalid-argument', 'file-upload/not-a-number', 'setProgress needs a number.')
      }
      if (!progressEl) return
      const clamped = Math.min(100, Math.max(0, percent))
      try { progressEl.max = 100 } catch { /* ignore */ }
      try { progressEl.value = clamped } catch { /* ignore */ }
      progressEl.hidden = !(clamped > 0 && clamped < 100)
    },
    setError(message: string) {
      lifecycle.assertLive()
      if (typeof message !== 'string') {
        throw new YesteryearError('invalid-argument', 'file-upload/not-a-string', 'setError needs a string.')
      }
      errorRegion.textContent = message
      errorRegion.hidden = false
    },
    reset() {
      lifecycle.assertLive()
      clearDom()
    },
    destroy: lifecycle.destroy,
  }

  return handle
}
