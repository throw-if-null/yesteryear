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
            <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="icon-sm" data-y2-command="bold" aria-label="Bold"><svg class="y2-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M7.5 5H13A3.5 3.5 0 0 1 13 12H7.5ZM7.5 12H14A3.5 3.5 0 0 1 14 19H7.5Z"></path></svg></button>
            <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="icon-sm" data-y2-command="italic" aria-label="Italic"><svg class="y2-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M10 5H16M8 19H14M14.5 5L9.5 19"></path></svg></button>
            <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="icon-sm" data-y2-command="link" aria-label="Link"><svg class="y2-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M7 8.5H11A3.5 3.5 0 0 1 14.5 12A3.5 3.5 0 0 1 11 15.5H7A3.5 3.5 0 0 1 3.5 12A3.5 3.5 0 0 1 7 8.5ZM13.5 8.5H17.5A3.5 3.5 0 0 1 21 12A3.5 3.5 0 0 1 17.5 15.5H13.5A3.5 3.5 0 0 1 10 12A3.5 3.5 0 0 1 13.5 8.5Z"></path></svg></button>
            <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="icon-sm" data-y2-command="heading" aria-label="Heading"><svg class="y2-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6 5V19M18 5V19M6 12H18"></path></svg></button>
            <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="icon-sm" data-y2-command="quote" aria-label="Quote"><svg class="y2-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 11A4 4 0 0 1 9 7H10.5V11.5A4.5 4.5 0 0 0 6 16M13.5 11A4 4 0 0 1 17.5 7H19V11.5A4.5 4.5 0 0 0 14.5 16"></path></svg></button>
            <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="icon-sm" data-y2-command="code" aria-label="Inline code"><svg class="y2-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M8.5 8L4.5 12 8.5 16M15.5 8L19.5 12 15.5 16M13.5 6L10.5 18"></path></svg></button>
            <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="icon-sm" data-y2-command="code-block" aria-label="Code block"><svg class="y2-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M8.5 8L4.5 12 8.5 16M15.5 8L19.5 12 15.5 16M13.5 6L10.5 18"></path></svg></button>
            <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="icon-sm" data-y2-command="image" aria-label="Image"><svg class="y2-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6 5H18A2 2 0 0 1 20 7V17A2 2 0 0 1 18 19H6A2 2 0 0 1 4 17V7A2 2 0 0 1 6 5ZM10.6 9.6A1.6 1.6 0 1 1 7.4 9.6A1.6 1.6 0 1 1 10.6 9.6M5 17.5L9.5 12.5 13 16 15.5 13.5 19 17.5"></path></svg></button>
          </div>
          <div class="y2-toggle-group" role="group" aria-label="Editor mode" style="margin-inline-start: auto">
            <button type="button" class="y2-button y2-toggle" data-y2-variant="ghost" data-y2-size="sm" data-y2-mode-button="write" value="write" aria-pressed="true">Write</button>
            <button type="button" class="y2-button y2-toggle" data-y2-variant="ghost" data-y2-size="sm" data-y2-mode-button="split" value="split" aria-pressed="false">Split</button>
            <button type="button" class="y2-button y2-toggle" data-y2-variant="ghost" data-y2-size="sm" data-y2-mode-button="preview" value="preview" aria-pressed="false">Preview</button>
          </div>
        </div>
        <label class="y2-label" for="body">Body</label>
        <textarea class="y2-textarea" id="body" name="body">Hello important world</textarea>
        <div class="y2-markdown-editor-preview y2-article" hidden></div>
      </div>
    </div>`
}

// The handle of each rendered editor, keyed by its root: the render owns the controller, so the
// stories work by hand, and a play that needs the handle (AppPreview's command) retrieves it.
const handles = new WeakMap<Element, ReturnType<typeof createMarkdownEditor>>()

// Every story's render: the markup, the controller owned by the mount, and the app-owned demo
// renderer the MDX documents - so Preview and Split show rendered content by hand and not only
// inside AppPreview's play. The seeded text gives the panes real content at rest.
function renderEditor(mount: Element, width = ''): HTMLElement {
  const root = document.createElement('div')
  root.innerHTML = width ? `<div style="width: ${width}">${baseMarkup()}</div>` : baseMarkup()
  const editorRoot = root.querySelector('.y2-markdown-editor')!
  handles.set(editorRoot, own(mount, createMarkdownEditor(editorRoot)))
  const textarea = editorRoot.querySelector('textarea') as HTMLTextAreaElement
  const preview = editorRoot.querySelector('.y2-markdown-editor-preview')!
  // The app-owned renderer (demo only): the package ships no Markdown parser (D-52).
  textarea.addEventListener('input', () => { preview.innerHTML = textarea.value.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>') })
  textarea.value = 'Hello **important** world'
  preview.innerHTML = 'Hello <strong>important</strong> world'
  return root
}

const meta = {
  title: 'Components/MarkdownEditor',
  beforeEach: ({ canvasElement }) => () => destroyOwned(canvasElement),
} satisfies Meta

export default meta
type Story = StoryObj

export const Default: Story = {
  render: (_args, context) => renderEditor(context.canvasElement),
  play: async ({ canvas, canvasElement, step }) => {
    await step('every command button renders its glyph', async () => {
      const buttons = Array.from(canvasElement.querySelectorAll('[data-y2-command]')) as HTMLElement[]
      for (const button of buttons) {
        await expect(button.querySelector('.y2-icon')).toBeTruthy()
      }
      await expect(buttons.length).toBe(8)
    })
    const textarea = canvas.getByRole('textbox')
    let fired = 0
    textarea.addEventListener('input', () => { fired += 1 })
    await userEvent.type(textarea, '!')
    expect(fired).toBeGreaterThan(0)
  },
}

export const Formatting: Story = {
  render: (_args, context) => renderEditor(context.canvasElement),
  play: async ({ canvas, step }) => {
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
  render: (_args, context) => renderEditor(context.canvasElement),
  play: async ({ canvas }) => {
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
  render: (_args, context) => renderEditor(context.canvasElement),
  play: async ({ canvas }) => {
    const split = canvas.getByRole('button', { name: 'Split' })
    await userEvent.click(split)
    const root = document.querySelector('.y2-markdown-editor')!
    expect(root.getAttribute('data-y2-mode')).toBe('split')
    await expect(split).toHaveAttribute('aria-pressed', 'true')
  },
}

export const ToggleGroupComposition: Story = {
  render: (_args, context) => {
    const root = renderEditor(context.canvasElement)
    own(context.canvasElement, createToggleGroup(root.querySelector('[role="group"]')!))
    return root
  },
  play: async ({ canvas }) => {
    const split = canvas.getByRole('button', { name: 'Split' })
    await userEvent.click(split)
    const root = document.querySelector('.y2-markdown-editor')!
    expect(root.getAttribute('data-y2-mode')).toBe('split')
  },
}

export const AppPreview: Story = {
  render: (_args, context) => renderEditor(context.canvasElement),
  play: async ({ canvas }) => {
    const handle = handles.get(document.querySelector('.y2-markdown-editor')!)!
    const preview = document.querySelector('.y2-markdown-editor-preview')!
    const ta = canvas.getByRole('textbox') as HTMLTextAreaElement
    ta.value = 'Hello important world'
    ta.selectionStart = 6
    ta.selectionEnd = 15
    handle.command('bold')
    expect(preview.innerHTML).toContain('<strong>important</strong>')
  },
}

export const Disabled: Story = {
  render: (_args, context) => renderEditor(context.canvasElement),
  play: async ({ canvas }) => {
    const ta = document.querySelector('.y2-markdown-editor textarea') as HTMLTextAreaElement
    ta.disabled = true
    ta.value = 'hi'
    ta.selectionStart = 0
    ta.selectionEnd = 2
    const bold = canvas.getByRole('button', { name: 'Bold' })
    await userEvent.click(bold)
    expect(ta.value).toBe('hi')
  },
}

export const SplitResponsive: Story = {
  render: (_args, context) => renderEditor(context.canvasElement, '320px'),
  play: async () => {
    document.querySelector('.y2-markdown-editor')!.setAttribute('data-y2-mode', 'split')
    const root = document.querySelector('.y2-markdown-editor')!
    const overflow = root.scrollWidth > root.clientWidth + 1
    expect(overflow).toBe(false)
  },
}