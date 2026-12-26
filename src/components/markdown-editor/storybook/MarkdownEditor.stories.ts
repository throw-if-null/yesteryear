import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, userEvent } from 'storybook/test'
import { createMarkdownEditor, createToggleGroup } from '../../../index.js'

const owned = new WeakMap<Element, { destroy(): void }[]>()
function own<T extends { destroy(): void }>(mount: Element, handle: T): T {
  owned.set(mount, [...(owned.get(mount) ?? []), handle])
  return handle
}
function destroyOwned(mount: Element): void {
  for (const handle of owned.get(mount) ?? []) handle.destroy()
  owned.delete(mount)
}

function baseMarkup(): string {
  return `
    <div style="padding: 16px; max-width: 720px">
      <div class="y2-markdown-editor" data-y2-mode="write">
        <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px">
          <div role="toolbar" class="y2-chrome y2-toolbar" aria-label="Formatting">
            <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="icon-sm" data-y2-command="bold" aria-label="Bold"></button>
            <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="icon-sm" data-y2-command="italic" aria-label="Italic"></button>
            <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="icon-sm" data-y2-command="link" aria-label="Link"></button>
            <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="icon-sm" data-y2-command="heading" aria-label="Heading"></button>
            <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="icon-sm" data-y2-command="quote" aria-label="Quote"></button>
            <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="icon-sm" data-y2-command="code" aria-label="Inline code"></button>
            <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="icon-sm" data-y2-command="code-block" aria-label="Code block"></button>
            <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="icon-sm" data-y2-command="image" aria-label="Image"></button>
          </div>
          <div class="y2-toggle-group y2-markdown-editor-modes" role="group" aria-label="Editor mode" style="margin-inline-start: auto">
            <button type="button" class="y2-button y2-toggle" data-y2-variant="ghost" data-y2-size="sm" data-y2-mode-button="write" value="write" aria-pressed="true">Write</button>
            <button type="button" class="y2-button y2-toggle" data-y2-variant="ghost" data-y2-size="sm" data-y2-mode-button="split" value="split" aria-pressed="false">Split</button>
            <button type="button" class="y2-button y2-toggle" data-y2-variant="ghost" data-y2-size="sm" data-y2-mode-button="preview" value="preview" aria-pressed="false">Preview</button>
          </div>
        </div>
        <label class="y2-label" for="body">Body</label>
        <textarea class="y2-textarea y2-markdown-editor-input" id="body" name="body">Hello important world</textarea>
        <div class="y2-markdown-editor-preview y2-article" hidden></div>
      </div>
    </div>`
}

const meta = {
  title: 'Components/MarkdownEditor',
  beforeEach: ({ canvasElement }) => () => destroyOwned(canvasElement),
} satisfies Meta

export default meta
type Story = StoryObj

export const Default: Story = {
  render: () => baseMarkup(),
  play: async ({ canvas, context }) => {
    const editorRoot = document.querySelector('.y2-markdown-editor')!
    own(context.canvasElement, createMarkdownEditor(editorRoot))
    const textarea = canvas.getByRole('textbox')
    let fired = 0
    textarea.addEventListener('input', () => { fired += 1 })
    await userEvent.type(textarea, '!')
    expect(fired).toBeGreaterThan(0)
  },
}

export const Formatting: Story = {
  render: () => baseMarkup(),
  play: async ({ canvas, context, step }) => {
    const editorRoot = document.querySelector('.y2-markdown-editor')!
    own(context.canvasElement, createMarkdownEditor(editorRoot))
    const textarea = canvas.getByRole('textbox')
    const bold = canvas.getByRole('button', { name: 'Bold' })
    await step('bold wraps selected text and re-selects it', async () => {
      const ta = textarea as HTMLTextAreaElement
      ta.value = 'Hello important world'
      ta.selectionStart = 6
      ta.selectionEnd = 15
      await userEvent.click(bold)
      expect(ta.value).toBe('Hello **important** world')
      expect(ta.selectionStart).toBe(8)
      expect(ta.selectionEnd).toBe(17)
    })
    await step('bold toggles off when already wrapped', async () => {
      const ta = textarea as HTMLTextAreaElement
      ta.selectionStart = 8
      ta.selectionEnd = 17
      await userEvent.click(bold)
      expect(ta.value).toBe('Hello important world')
    })
    await step('empty selection inserts marker pair', async () => {
      const ta = textarea as HTMLTextAreaElement
      ta.value = 'hi'
      ta.selectionStart = 2
      ta.selectionEnd = 2
      await userEvent.click(bold)
      expect(ta.value).toBe('hi****')
      expect(ta.selectionStart).toBe(4)
      expect(ta.selectionEnd).toBe(4)
    })
    await step('heading prefixes lines', async () => {
      const ta = textarea as HTMLTextAreaElement
      ta.value = 'a\nb'
      ta.selectionStart = 0
      ta.selectionEnd = 3
      const heading = canvas.getByRole('button', { name: 'Heading' })
      await userEvent.click(heading)
      expect(ta.value).toBe('## a\n## b')
    })
    await step('link selects url part', async () => {
      const ta = textarea as HTMLTextAreaElement
      ta.value = 'text'
      ta.selectionStart = 0
      ta.selectionEnd = 4
      const link = canvas.getByRole('button', { name: 'Link' })
      await userEvent.click(link)
      expect(ta.value).toBe('[text](url)')
      expect(ta.selectionStart).toBe(7)
      expect(ta.selectionEnd).toBe(10)
    })
    await step('code-block fences', async () => {
      const ta = textarea as HTMLTextAreaElement
      ta.value = 'a\nb'
      ta.selectionStart = 0
      ta.selectionEnd = 3
      const cb = canvas.getByRole('button', { name: 'Code block' })
      await userEvent.click(cb)
      expect(ta.value).toBe('```\na\nb\n```')
    })
  },
}

export const Shortcuts: Story = {
  render: () => baseMarkup(),
  play: async ({ canvas, context }) => {
    const editorRoot = document.querySelector('.y2-markdown-editor')!
    own(context.canvasElement, createMarkdownEditor(editorRoot))
    const textarea = canvas.getByRole('textbox')
    const ta = textarea as HTMLTextAreaElement
    ta.value = 'hi'
    ta.selectionStart = 0
    ta.selectionEnd = 2
    textarea.focus()
    await userEvent.keyboard('{Control>}b{/Control}')
    expect(ta.value).toBe('**hi**')
  },
}

export const Modes: Story = {
  render: () => baseMarkup(),
  play: async ({ canvas, context }) => {
    const editorRoot = document.querySelector('.y2-markdown-editor')!
    own(context.canvasElement, createMarkdownEditor(editorRoot))
    const split = canvas.getByRole('button', { name: 'Split' })
    await userEvent.click(split)
    const root = document.querySelector('.y2-markdown-editor')!
    expect(root.getAttribute('data-y2-mode')).toBe('split')
    await expect(split).toHaveAttribute('aria-pressed', 'true')
  },
}

export const ToggleGroupComposition: Story = {
  render: () => baseMarkup(),
  play: async ({ canvas, context }) => {
    const editorRoot = document.querySelector('.y2-markdown-editor')!
    own(context.canvasElement, createMarkdownEditor(editorRoot))
    const group = editorRoot.querySelector('[role="group"]')!
    own(context.canvasElement, createToggleGroup(group))
    const split = canvas.getByRole('button', { name: 'Split' })
    await userEvent.click(split)
    const root = document.querySelector('.y2-markdown-editor')!
    expect(root.getAttribute('data-y2-mode')).toBe('split')
  },
}

export const AppPreview: Story = {
  render: () => baseMarkup(),
  play: async ({ canvas, context }) => {
    const editorRoot = document.querySelector('.y2-markdown-editor')!
    const handle = own(context.canvasElement, createMarkdownEditor(editorRoot))
    const textarea = canvas.getByRole('textbox')
    const preview = document.querySelector('.y2-markdown-editor-preview')!
    textarea.addEventListener('input', () => { preview.innerHTML = (textarea as HTMLTextAreaElement).value.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>') })
    const ta = textarea as HTMLTextAreaElement
    ta.value = 'Hello important world'
    ta.selectionStart = 6
    ta.selectionEnd = 15
    handle.command('bold')
    expect(preview.innerHTML).toContain('<strong>important</strong>')
  },
}

export const Disabled: Story = {
  render: () => baseMarkup(),
  play: async ({ canvas, context }) => {
    const editorRoot = document.querySelector('.y2-markdown-editor')!
    const ta = editorRoot.querySelector('textarea') as HTMLTextAreaElement
    ta.disabled = true
    own(context.canvasElement, createMarkdownEditor(editorRoot))
    ta.value = 'hi'
    ta.selectionStart = 0
    ta.selectionEnd = 2
    const bold = canvas.getByRole('button', { name: 'Bold' })
    await userEvent.click(bold)
    expect(ta.value).toBe('hi')
  },
}

export const SplitResponsive: Story = {
  render: () => `<div style="width: 320px">${baseMarkup()}</div>`,
  play: async ({ context }) => {
    const editorRoot = document.querySelector('.y2-markdown-editor')!
    editorRoot.setAttribute('data-y2-mode', 'split')
    own(context.canvasElement, createMarkdownEditor(editorRoot))
    const root = document.querySelector('.y2-markdown-editor')!
    const overflow = root.scrollWidth > root.clientWidth + 1
    expect(overflow).toBe(false)
  },
}