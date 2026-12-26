import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, fn } from 'storybook/test'
import { createFileUpload, type FileUploadChangeDetail, type FileUploadHandle } from '../../../index.js'

const owned = new WeakMap<Element, { destroy(): void }[]>()
function own<T extends { destroy(): void }>(mount: Element, handle: T): T {
  owned.set(mount, [...(owned.get(mount) ?? []), handle])
  return handle
}
function destroyOwned(mount: Element): void {
  for (const handle of owned.get(mount) ?? []) handle.destroy()
  owned.delete(mount)
}

function enhance(mount: Element, root: HTMLElement, options?: { accept?: string; maxSize?: number }): FileUploadHandle {
  return own(mount, createFileUpload(root, options))
}

function changes(root: HTMLElement) {
  const listener = fn<(event: CustomEvent<FileUploadChangeDetail>) => void>()
  root.addEventListener('y2:file-upload-change', listener)
  return {
    details: () => listener.mock.calls.map(([event]) => event.detail),
    clear: () => listener.mockClear(),
  }
}

function makePng(name = 'cover.png') {
  const bytes = new Uint8Array([137, 80, 78, 71])
  return new File([bytes], name, { type: 'image/png' })
}

function field() {
  return `<div class="y2-file-upload" style="width:360px">
    <label class="y2-file-upload-zone" for="cover-file">
      <input type="file" class="y2-file-upload-input" id="cover-file" name="cover" accept="image/*">
      <svg class="y2-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true" focusable="false"><path d="M12 15.5V5M8 8.5L12 4.5 16 8.5M4.5 16V18.5A1.5 1.5 0 0 0 6 20H18A1.5 1.5 0 0 0 19.5 18.5V16"></path></svg>
      <span class="y2-file-upload-zone-text">Drop an image here, or click to browse</span>
    </label>
    <img class="y2-file-upload-preview" alt="" hidden>
    <button type="button" class="y2-file-upload-remove" hidden>Remove</button>
    <label class="y2-label" for="cover-alt">Alt text</label>
    <input class="y2-input y2-file-upload-alt" id="cover-alt" name="cover-alt" required>
    <label class="y2-label" for="cover-caption">Caption</label>
    <input class="y2-input y2-file-upload-caption" id="cover-caption" name="cover-caption">
    <progress class="y2-progress y2-file-upload-progress" hidden aria-label="Upload progress"></progress>
    <p class="y2-file-upload-error" role="alert" hidden></p>
  </div>`
}

const meta = {
  title: 'Components/FileUpload',
  beforeEach: ({ canvasElement }) => () => destroyOwned(canvasElement),
} satisfies Meta

export default meta
type Story = StoryObj

export const Default: Story = {
  render: () => field(),
  play: async ({ context }) => {
    const container = context.canvasElement.querySelector('.y2-file-upload') as HTMLElement
    enhance(context.canvasElement, container)
    await expect(container.querySelector('.y2-file-upload-preview')!.hasAttribute('hidden')).toBe(true)
    await expect(container.querySelector('.y2-file-upload-remove')!.hasAttribute('hidden')).toBe(true)
  },
}

export const Selected: Story = {
  render: () => field(),
  play: async ({ context }) => {
    const container = context.canvasElement.querySelector('.y2-file-upload') as HTMLElement
    enhance(context.canvasElement, container)
    const events = changes(container)
    const file = makePng()
    const input = container.querySelector('.y2-file-upload-input') as HTMLInputElement
    const dt = new DataTransfer()
    dt.items.add(file)
    input.files = dt.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
    await expect(container.querySelector('.y2-file-upload-preview')!.hasAttribute('hidden')).toBe(false)
    await expect(container.querySelector('.y2-file-upload-remove')!.hasAttribute('hidden')).toBe(false)
    await expect(events.details()[0]).toMatchObject({ file: expect.any(File) })
    await expect(events.details()[0].file.name).toBe('cover.png')
  },
}

export const Dropped: Story = {
  render: () => field(),
  play: async ({ context }) => {
    const container = context.canvasElement.querySelector('.y2-file-upload') as HTMLElement
    enhance(context.canvasElement, container)
    const file = makePng('dropped.png')
    const zone = container.querySelector('.y2-file-upload-zone') as HTMLElement
    const dt = new DataTransfer()
    dt.items.add(file)
    zone.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: dt }))
    await expect(container.hasAttribute('data-y2-dragover')).toBe(true)
    zone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }))
    await expect(container.hasAttribute('data-y2-dragover')).toBe(false)
    await expect(container.querySelector('.y2-file-upload-preview')!.hasAttribute('hidden')).toBe(false)
  },
}

export const Replaced: Story = {
  render: () => field(),
  play: async ({ context }) => {
    const container = context.canvasElement.querySelector('.y2-file-upload') as HTMLElement
    enhance(context.canvasElement, container)
    const input = container.querySelector('.y2-file-upload-input') as HTMLInputElement
    // first
    const f1 = makePng('a.png')
    const dt1 = new DataTransfer(); dt1.items.add(f1); input.files = dt1.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
    // second
    const f2 = makePng('b.png')
    const dt2 = new DataTransfer(); dt2.items.add(f2); input.files = dt2.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
    await expect(container.querySelector('.y2-file-upload-preview')!.hasAttribute('hidden')).toBe(false)
  },
}

export const Validation: Story = {
  render: () => field(),
  play: async ({ context }) => {
    const container = context.canvasElement.querySelector('.y2-file-upload') as HTMLElement
    enhance(context.canvasElement, container)
    const input = container.querySelector('.y2-file-upload-input') as HTMLInputElement
    // txt file
    const txt = new File(['hi'], 'note.txt', { type: 'text/plain' })
    const dt = new DataTransfer(); dt.items.add(txt); input.files = dt.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
    await expect(container.querySelector('.y2-file-upload-error')!.textContent).toBeTruthy()
    await expect(input.getAttribute('aria-invalid')).toBe('true')
    // oversized
  },
}

export const ValidationSize: Story = {
  name: 'ValidationSize',
  render: () => `<div class="y2-file-upload" style="width:360px">
    <label class="y2-file-upload-zone" for="cover-file2">
      <input type="file" class="y2-file-upload-input" id="cover-file2" name="cover" accept="image/*">
      <span class="y2-file-upload-zone-text">Drop</span>
    </label>
    <img class="y2-file-upload-preview" alt="" hidden>
    <button type="button" class="y2-file-upload-remove" hidden>Remove</button>
    <progress class="y2-progress y2-file-upload-progress" hidden aria-label="Upload progress"></progress>
    <p class="y2-file-upload-error" role="alert" hidden></p>
  </div>`,
  play: async ({ context }) => {
    const container = context.canvasElement.querySelector('.y2-file-upload') as HTMLElement
    enhance(context.canvasElement, container, { maxSize: 1 })
    const input = container.querySelector('.y2-file-upload-input') as HTMLInputElement
    const big = new File([new Uint8Array(10)], 'big.png', { type: 'image/png' })
    const dt = new DataTransfer(); dt.items.add(big); input.files = dt.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
    await expect(container.querySelector('.y2-file-upload-error')!.textContent).toBeTruthy()
  },
}

export const Progress: Story = {
  render: () => field(),
  play: async ({ context }) => {
    const container = context.canvasElement.querySelector('.y2-file-upload') as HTMLElement
    const handle = enhance(context.canvasElement, container)
    handle.setProgress(45)
    await expect(container.querySelector('.y2-file-upload-progress')!.hasAttribute('hidden')).toBe(false)
    handle.setProgress(100)
    await expect(container.querySelector('.y2-file-upload-progress')!.hasAttribute('hidden')).toBe(true)
    let threw = false
    try { handle.setProgress('x' as unknown as number) } catch { threw = true }
    await expect(threw).toBe(true)
  },
}

export const Reset: Story = {
  render: () => field(),
  play: async ({ context }) => {
    const container = context.canvasElement.querySelector('.y2-file-upload') as HTMLElement
    const handle = enhance(context.canvasElement, container)
    const input = container.querySelector('.y2-file-upload-input') as HTMLInputElement
    const file = makePng()
    const dt = new DataTransfer(); dt.items.add(file); input.files = dt.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
    const alt = container.querySelector('.y2-file-upload-alt') as HTMLInputElement
    alt.value = 'my alt'
    handle.reset()
    await expect(container.querySelector('.y2-file-upload-preview')!.hasAttribute('hidden')).toBe(true)
    await expect(container.querySelector('.y2-file-upload-remove')!.hasAttribute('hidden')).toBe(true)
    await expect(alt.value).toBe('my alt')
  },
}

export const Disabled: Story = {
  render: () => `<div class="y2-file-upload" style="width:360px">
    <label class="y2-file-upload-zone" for="dfile" aria-disabled="true">
      <input type="file" class="y2-file-upload-input" id="dfile" name="cover" accept="image/*" disabled>
      <span class="y2-file-upload-zone-text">Drop</span>
    </label>
    <img class="y2-file-upload-preview" alt="" hidden>
    <p class="y2-file-upload-error" role="alert" hidden></p>
  </div>`,
  play: async ({ context }) => {
    const container = context.canvasElement.querySelector('.y2-file-upload') as HTMLElement
    enhance(context.canvasElement, container)
    await expect(container.querySelector('.y2-file-upload-input')!.hasAttribute('disabled')).toBe(true)
  },
}

export const InField: Story = {
  render: () => `<div class="y2-field" style="width:360px">
    <label class="y2-label" for="ifile">Cover image</label>
    <div class="y2-file-upload">
      <label class="y2-file-upload-zone" for="ifile">
        <input type="file" class="y2-file-upload-input" id="ifile" name="cover" accept="image/*">
        <span class="y2-file-upload-zone-text">Drop</span>
      </label>
      <img class="y2-file-upload-preview" alt="" hidden>
      <button type="button" class="y2-file-upload-remove" hidden>Remove</button>
      <label class="y2-label" for="ialt">Alt text</label>
      <input class="y2-input y2-file-upload-alt" id="ialt" name="cover-alt" required>
      <p class="y2-file-upload-error" role="alert" hidden></p>
    </div>
  </div>`,
  play: async ({ context }) => {
    const container = context.canvasElement.querySelector('.y2-file-upload') as HTMLElement
    enhance(context.canvasElement, container)
    await expect(container).toBeTruthy()
  },
}
