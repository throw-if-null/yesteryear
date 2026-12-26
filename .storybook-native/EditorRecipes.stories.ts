import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, userEvent } from 'storybook/test'
import {
  createAlertDialog,
  createDialog,
  createFileUpload,
  createMarkdownEditor,
  createTagInput,
  createToggleGroup,
} from '../src/index.js'

const owned = new WeakMap<Element, { destroy(): void }[]>()
function own<T extends { destroy(): void }>(mount: Element, handle: T): T {
  owned.set(mount, [...(owned.get(mount) ?? []), handle])
  return handle
}
function destroyOwned(mount: Element): void {
  for (const handle of owned.get(mount) ?? []) handle.destroy()
  owned.delete(mount)
}

const meta = {
  title: 'Recipes/Editor',
  beforeEach: ({ canvasElement }: { canvasElement: HTMLElement }) => () => destroyOwned(canvasElement),
} satisfies Meta

export default meta
type Story = StoryObj

export const PostMetadata: Story = {
  render: () => `
    <div style="max-width: 560px; display: grid; gap: 12px">
      <p class="y2-overline">Post metadata</p>
      <form method="post" action="/posts/42/metadata" novalidate style="display: grid; gap: 12px">
        <div class="y2-field">
          <label class="y2-label" for="pm-title">Title</label>
          <input class="y2-input" id="pm-title" name="title" type="text" required
                 aria-describedby="pm-title-error" aria-invalid="true">
          <p class="y2-field-error" id="pm-title-error">Title is required.</p>
        </div>
        <div class="y2-field">
          <label class="y2-label" for="pm-slug">Slug</label>
          <p class="y2-field-hint" id="pm-slug-hint">Lowercase letters, numbers and hyphens.</p>
          <input class="y2-input" id="pm-slug" name="slug" type="text" required pattern="[a-z0-9-]+"
                 aria-describedby="pm-slug-hint pm-slug-error" aria-invalid="true">
          <p class="y2-field-error" id="pm-slug-error">Use only lowercase letters, numbers and hyphens.</p>
        </div>
        <div class="y2-field">
          <label class="y2-label" for="pm-excerpt">Excerpt</label>
          <textarea class="y2-textarea" id="pm-excerpt" name="excerpt" rows="3"></textarea>
        </div>
        <div class="y2-field">
          <label class="y2-label" for="pm-date">Publish date</label>
          <input class="y2-input" id="pm-date" name="publishDate" type="date">
        </div>
        <div class="y2-field">
          <label class="y2-label" for="pm-tags-entry">Tags</label>
          <div class="y2-tag-input" id="pm-tags">
            <ul class="y2-tag-input-list"></ul>
            <input class="y2-input y2-tag-input-entry" id="pm-tags-entry" name="tags-entry" aria-label="Add a tag">
            <input type="hidden" name="tags" value="draft,editor">
          </div>
        </div>
        <div class="y2-file-upload" id="pm-cover">
          <label class="y2-file-upload-zone" for="pm-cover-file">
            <input type="file" class="y2-file-upload-input" id="pm-cover-file" name="cover" accept="image/*">
            <span>Drop a cover image here, or click to browse</span>
          </label>
          <img class="y2-file-upload-preview" alt="" hidden>
          <button type="button" class="y2-file-upload-remove" hidden>Remove</button>
          <label class="y2-label" for="pm-cover-alt">Alt text</label>
          <input class="y2-input" id="pm-cover-alt" name="coverAlt" required>
          <label class="y2-label" for="pm-cover-caption">Caption</label>
          <input class="y2-input" id="pm-cover-caption" name="coverCaption">
          <progress class="y2-progress" hidden aria-label="Upload progress"></progress>
          <p class="y2-file-upload-error" role="alert" hidden></p>
        </div>
        <button type="submit" class="y2-button" data-y2-variant="primary">Save metadata</button>
      </form>
    </div>`,
  play: async ({ canvasElement }) => {
    const tagRoot = canvasElement.querySelector('#pm-tags') as HTMLElement
    own(canvasElement, createTagInput(tagRoot))
    const uploadRoot = canvasElement.querySelector('#pm-cover') as HTMLElement
    own(canvasElement, createFileUpload(uploadRoot))

    await expect(canvasElement.querySelector('#pm-title-error')).not.toBeNull()
    const title = canvasElement.querySelector('#pm-title') as HTMLInputElement
    await expect(title.getAttribute('aria-invalid')).toBe('true')
    const form = canvasElement.querySelector('form') as HTMLFormElement
    await expect(form.checkValidity()).toBe(false)

    const entry = canvasElement.querySelector('#pm-tags-entry') as HTMLInputElement
    entry.value = 'newtag'
    await userEvent.type(entry, '{Enter}')
    const tags = tagRoot.querySelectorAll('.y2-tag-input-tag')
    await expect(tags.length).toBeGreaterThan(2)
  },
}

export const SaveStatus: Story = {
  render: () => `
    <div style="max-width: 360px; display: grid; gap: 12px">
      <p class="y2-overline">Save status</p>
      <div role="status" aria-live="polite" style="display: flex; align-items: center; gap: 8px">
        <span class="y2-badge" data-y2-variant="accent">Saved</span>
        <span class="y2-text" data-y2-size="sm" data-y2-tone="muted">All changes saved.</span>
      </div>
      <div role="status" aria-live="polite" style="display: flex; align-items: center; gap: 8px">
        <span class="y2-spinner" aria-hidden="true"></span>
        <span class="y2-text" data-y2-size="sm">Saving…</span>
      </div>
      <div role="status" aria-live="polite" style="display: flex; align-items: center; gap: 8px">
        <span class="y2-badge">Unsaved</span>
        <span class="y2-text" data-y2-size="sm" data-y2-tone="muted">You have unsaved changes.</span>
      </div>
      <div role="status" aria-live="polite" style="display: flex; align-items: center; gap: 8px">
        <span class="y2-badge" data-y2-variant="danger">Error</span>
        <span class="y2-text" data-y2-size="sm">Could not save. Retrying…</span>
      </div>

      <p class="y2-overline" style="margin-top: 8px">Autosave (app-owned)</p>
      <div id="autosave-status" role="status" aria-live="polite" class="y2-text" data-y2-size="sm">Unsaved</div>
      <button type="button" class="y2-button" data-y2-variant="secondary" id="save-now">Save now</button>
    </div>`,
  play: async ({ canvasElement }) => {
    const statuses = canvasElement.querySelectorAll('[role="status"]')
    await expect(statuses.length).toBeGreaterThanOrEqual(4)

    const button = canvasElement.querySelector('#save-now') as HTMLButtonElement
    const status = canvasElement.querySelector('#autosave-status') as HTMLElement
    button.addEventListener('click', () => { status.textContent = 'Saved' })
    await userEvent.click(button)
    await expect(status.textContent).toBe('Saved')
  },
}

export const PublishFlow: Story = {
  render: () => `
    <div style="max-width: 420px; display: grid; gap: 12px">
      <p class="y2-overline">Publish</p>
      <div style="display: flex; align-items: center; gap: 8px">
        <span class="y2-badge">Draft</span>
        <span class="y2-text" data-y2-size="sm" data-y2-tone="muted">Last saved 2 minutes ago</span>
      </div>
      <div style="display: flex; gap: 8px">
        <button type="button" class="y2-button" data-y2-variant="primary">Publish</button>
        <button type="button" class="y2-button" data-y2-variant="danger"
                commandfor="unpublish-confirm" command="show-modal" id="unpublish-trigger">Unpublish</button>
      </div>

      <dialog role="alertdialog" class="y2-chrome y2-alert-dialog" id="unpublish-confirm"
              aria-labelledby="unpublish-title" aria-describedby="unpublish-description">
        <div class="y2-chrome-titlebar y2-alert-dialog-header">
          <h2 class="y2-chrome-title" id="unpublish-title">Unpublish this post?</h2>
        </div>
        <p class="y2-alert-dialog-description" id="unpublish-description">
          It will no longer be visible to readers.
        </p>
        <form method="dialog">
          <div class="y2-alert-dialog-footer">
            <button class="y2-button" data-y2-variant="secondary" value="cancel" autofocus>Cancel</button>
            <button class="y2-button" data-y2-variant="danger" value="confirm">Unpublish</button>
          </div>
        </form>
      </dialog>
    </div>`,
  play: async ({ canvasElement }) => {
    const dialog = canvasElement.querySelector('#unpublish-confirm') as HTMLDialogElement
    own(canvasElement, createAlertDialog(dialog))

    const trigger = canvasElement.querySelector('#unpublish-trigger') as HTMLButtonElement
    await userEvent.click(trigger)
    await expect(dialog.open).toBe(true)

    const cancel = dialog.querySelector('button[value="cancel"]') as HTMLButtonElement
    await userEvent.click(cancel)
    await expect(dialog.open).toBe(false)
    await expect(document.activeElement).toBe(trigger)

    await userEvent.click(trigger)
    await expect(dialog.open).toBe(true)
    const confirm = dialog.querySelector('button[value="confirm"]') as HTMLButtonElement
    await userEvent.click(confirm)
    await expect(dialog.open).toBe(false)
    await expect(dialog.returnValue).toBe('confirm')
  },
}

export const UnsavedGuard: Story = {
  render: () => `
    <div style="max-width: 420px; display: grid; gap: 12px">
      <p class="y2-overline">Unsaved changes</p>
      <button type="button" class="y2-button" commandfor="leave-confirm" command="show-modal" id="leave-trigger">
        Leave editor
      </button>

      <dialog class="y2-chrome y2-dialog" id="leave-confirm"
              aria-labelledby="leave-title" aria-describedby="leave-description">
        <div class="y2-chrome-titlebar y2-dialog-header">
          <h2 class="y2-chrome-title" id="leave-title">Leave without saving?</h2>
        </div>
        <p class="y2-dialog-description" id="leave-description">
          Your unsaved changes will be lost.
        </p>
        <form method="dialog">
          <div class="y2-dialog-footer">
            <button class="y2-button" data-y2-variant="secondary" value="cancel" autofocus>Stay</button>
            <button class="y2-button" data-y2-variant="primary" value="confirm">Leave</button>
          </div>
        </form>
      </dialog>

      <p class="y2-text" data-y2-size="sm" data-y2-tone="muted">
        beforeunload caveat: browsers only allow a generic prompt.
      </p>
    </div>`,
  play: async ({ canvasElement }) => {
    const dialog = canvasElement.querySelector('#leave-confirm') as HTMLDialogElement
    own(canvasElement, createDialog(dialog))

    const trigger = canvasElement.querySelector('#leave-trigger') as HTMLButtonElement
    await userEvent.click(trigger)
    await expect(dialog.open).toBe(true)

    const stay = dialog.querySelector('button[value="cancel"]') as HTMLButtonElement
    await userEvent.click(stay)
    await expect(dialog.open).toBe(false)
    await expect(document.activeElement).toBe(trigger)

    await userEvent.click(trigger)
    await expect(dialog.open).toBe(true)
    const leave = dialog.querySelector('button[value="confirm"]') as HTMLButtonElement
    await userEvent.click(leave)
    await expect(dialog.open).toBe(false)
    await expect(dialog.returnValue).toBe('confirm')
  },
}

export const PreviewMode: Story = {
  render: () => `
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
          <div class="y2-toggle-group" role="group" aria-label="Editor mode" style="margin-inline-start: auto">
            <button type="button" class="y2-button y2-toggle" data-y2-variant="ghost" data-y2-size="sm" data-y2-mode-button="write" value="write" aria-pressed="true">Write</button>
            <button type="button" class="y2-button y2-toggle" data-y2-variant="ghost" data-y2-size="sm" data-y2-mode-button="split" value="split" aria-pressed="false">Split</button>
            <button type="button" class="y2-button y2-toggle" data-y2-variant="ghost" data-y2-size="sm" data-y2-mode-button="preview" value="preview" aria-pressed="false">Preview</button>
          </div>
        </div>
        <label class="y2-label" for="pm-body">Body</label>
        <textarea class="y2-textarea" id="pm-body" name="body">Hello important world</textarea>
        <div class="y2-markdown-editor-preview y2-article" hidden></div>
      </div>
    </div>`,
  play: async ({ canvas, canvasElement }) => {
    const editorRoot = canvasElement.querySelector('.y2-markdown-editor') as HTMLElement
    const handle = own(canvasElement, createMarkdownEditor(editorRoot))
    const group = editorRoot.querySelector('[role="group"]') as HTMLElement
    own(canvasElement, createToggleGroup(group))

    const textarea = canvasElement.querySelector('#pm-body') as HTMLTextAreaElement
    const preview = canvasElement.querySelector('.y2-markdown-editor-preview') as HTMLElement
    textarea.addEventListener('input', () => {
      preview.innerHTML = textarea.value.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    })

    const ta = textarea
    ta.value = 'Hello important world'
    ta.selectionStart = 6
    ta.selectionEnd = 15
    handle.command('bold')
    await expect(preview.innerHTML).toContain('<strong>important</strong>')

    const split = canvas.getByRole('button', { name: 'Split' })
    await userEvent.click(split)
    await expect(editorRoot.getAttribute('data-y2-mode')).toBe('split')
    await expect(split).toHaveAttribute('aria-pressed', 'true')
  },
}
