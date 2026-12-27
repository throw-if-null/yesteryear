import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, fn, userEvent } from 'storybook/test'
import { createTagInput, type TagInputChangeDetail, type TagInputHandle } from '../../../index.js'

const owned = new WeakMap<Element, { destroy(): void }[]>()
function own<T extends { destroy(): void }>(mount: Element, handle: T): T {
  owned.set(mount, [...(owned.get(mount) ?? []), handle])
  return handle
}
function destroyOwned(mount: Element): void {
  for (const handle of owned.get(mount) ?? []) handle.destroy()
  owned.delete(mount)
}

function enhance(mount: Element, root: HTMLElement, options?: { maxTags?: number }): TagInputHandle {
  return own(mount, createTagInput(root, options))
}

function changes(root: HTMLElement) {
  const listener = fn<(event: CustomEvent<TagInputChangeDetail>) => void>()
  root.addEventListener('y2:tag-input-change', listener)
  return {
    details: () => listener.mock.calls.map(([event]) => event.detail),
    clear: () => listener.mockClear(),
  }
}

function field(initial = 'retro, design-system') {
  return `<div class="y2-tag-input" style="width:320px">
    <ul class="y2-tag-input-list"></ul>
    <input class="y2-input y2-tag-input-entry" name="tags-entry" aria-label="Add a tag">
    <input type="hidden" name="tags" value="${initial}">
  </div>`
}

const meta = {
  title: 'Components/TagInput',
  beforeEach: ({ canvasElement }) => () => destroyOwned(canvasElement),
} satisfies Meta

export default meta
type Story = StoryObj

export const Default: Story = {
  render: () => field(),
  play: async ({ context }) => {
    const container = context.canvasElement.querySelector('.y2-tag-input') as HTMLElement
    enhance(context.canvasElement, container)
    await expect(container.querySelectorAll('.y2-tag-input-tag').length).toBe(2)
    const labels = Array.from(container.querySelectorAll('.y2-tag-input-tag')).map(e => e.textContent?.trim())
    await expect(labels).toEqual(['retro', 'design-system'])
    await expect(container.querySelectorAll('.y2-tag-input-remove').length).toBe(2)
  },
}

export const AddAndRemove: Story = {
  render: () => field(''),
  play: async ({ context, step }) => {
    const container = context.canvasElement.querySelector('.y2-tag-input') as HTMLElement
    const handle = enhance(context.canvasElement, container)
    const events = changes(container)
    // seed one tag
    handle.addTag('retro')
    await expect(container.querySelectorAll('.y2-tag-input-tag').length).toBe(1)

    await step('constrained wrap keeps entry on chip row', async () => {
      const wrap = document.createElement('div')
      wrap.innerHTML = `<div class="y2-tag-input" style="width:320px; align-items: flex-start">
        <ul class="y2-tag-input-list"></ul>
        <input class="y2-input y2-tag-input-entry" name="tags-entry" aria-label="Add a tag">
        <input type="hidden" name="tags" value="retro,design-system,components">
      </div>`
      context.canvasElement.appendChild(wrap)
      const c = wrap.querySelector('.y2-tag-input') as HTMLElement
      enhance(context.canvasElement, c)
      const input = c.querySelector('.y2-tag-input-entry') as HTMLElement
      const chips = Array.from(c.querySelectorAll('.y2-tag-input-tag')) as HTMLElement[]
      const lastChip = chips[chips.length - 1]
      const inputBox = input.getBoundingClientRect()
      const lastChipBox = lastChip.getBoundingClientRect()

      await expect(Math.abs(inputBox.top - lastChipBox.top)).toBeLessThan(3)
      wrap.remove()
    })

    await step('add', async () => {
      const entry = container.querySelector('.y2-tag-input-entry') as HTMLInputElement
      await userEvent.type(entry, 'publishing')
      await userEvent.keyboard('{Enter}')
      await expect(container.querySelectorAll('.y2-tag-input-tag').length).toBe(2)
      await expect(entry.value).toBe('')
    })
    // check event detail
    await expect(events.details()[events.details().length - 1]).toEqual({ tags: ['retro', 'publishing'] })

    await step('remove with focus', async () => {
      events.clear()
      const removeButtons = container.querySelectorAll('.y2-tag-input-remove')
      await userEvent.click(removeButtons[1] as HTMLElement)
      await expect(container.querySelectorAll('.y2-tag-input-tag').length).toBe(1)
      const ev = events.details()
      await expect(ev[ev.length - 1]).toEqual({ tags: ['retro'] })
      const focused = document.activeElement as HTMLElement
      await expect(focused.getAttribute('aria-label')).toBe('Remove tag retro')
    })
  },
}

export const Keyboard: Story = {
  render: () => field(''),
  play: async ({ context }) => {
    const container = context.canvasElement.querySelector('.y2-tag-input') as HTMLElement
    enhance(context.canvasElement, container)
    const entry = container.querySelector('.y2-tag-input-entry') as HTMLInputElement
    // comma split
    await userEvent.type(entry, 'a,')
    await expect(container.querySelectorAll('.y2-tag-input-tag').length).toBe(1)
    await userEvent.type(entry, 'b')
    await userEvent.keyboard('{Enter}')
    await expect(container.querySelectorAll('.y2-tag-input-tag').length).toBe(2)
    // backspace on empty removes last
    await userEvent.click(entry)
    await userEvent.keyboard('{Backspace}')
    await expect(container.querySelectorAll('.y2-tag-input-tag').length).toBe(1)
    // enter adds
    await userEvent.type(entry, 'z')
    await userEvent.keyboard('{Enter}')
    await expect(container.querySelectorAll('.y2-tag-input-tag').length).toBe(2)
    // tab to remove button and activate
    await userEvent.tab()
    // focus a remove button
  },
}

export const DuplicatesAndMax: Story = {
  render: () => `<div class="y2-tag-input" style="width:320px">
    <ul class="y2-tag-input-list"></ul>
    <input class="y2-input y2-tag-input-entry" name="tags-entry" aria-label="Add a tag">
    <input type="hidden" name="tags" value="">
  </div>`,
  play: async ({ context }) => {
    const container = context.canvasElement.querySelector('.y2-tag-input') as HTMLElement
    enhance(context.canvasElement, container, { maxTags: 3 })
    const entry = container.querySelector('.y2-tag-input-entry') as HTMLInputElement
    await userEvent.type(entry, 'a')
    await userEvent.keyboard('{Enter}')
    await userEvent.type(entry, 'a')
    await userEvent.keyboard('{Enter}')
    // duplicate: still one chip
    await expect(container.querySelectorAll('.y2-tag-input-tag').length).toBe(1)
    await expect(entry.value).toBe('a')
    // fill to max
    await entry.select()
    await userEvent.type(entry, 'b')
    await userEvent.keyboard('{Enter}')
    await userEvent.type(entry, 'c')
    await userEvent.keyboard('{Enter}')
    await expect(container.querySelectorAll('.y2-tag-input-tag').length).toBe(3)
    // fourth blocked, keeps text
    await userEvent.type(entry, 'd')
    await userEvent.keyboard('{Enter}')
    await expect(container.querySelectorAll('.y2-tag-input-tag').length).toBe(3)
    await expect(entry.value).toBe('d')
  },
}

export const FormDataStory: Story = {
  name: 'FormData',
  render: () => `<form>
    <div class="y2-tag-input" style="width:320px">
      <ul class="y2-tag-input-list"></ul>
      <input class="y2-input y2-tag-input-entry" name="tags-entry" aria-label="Add a tag">
      <input type="hidden" name="tags" value="value1,value2">
    </div>
  </form>`,
  play: async ({ context }) => {
    const container = context.canvasElement.querySelector('.y2-tag-input') as HTMLElement
    enhance(context.canvasElement, container)
    const form = context.canvasElement.querySelector('form') as HTMLFormElement
    const data = new FormData(form)
    await expect(data.get('tags')).toBe('value1,value2')
  },
}

export const Disabled: Story = {
  render: () => `<div class="y2-tag-input" style="width:320px">
    <ul class="y2-tag-input-list"></ul>
    <input class="y2-input y2-tag-input-entry" name="tags-entry" aria-label="Add a tag" disabled>
    <input type="hidden" name="tags" value="a">
  </div>`,
  play: async ({ context }) => {
    const container = context.canvasElement.querySelector('.y2-tag-input') as HTMLElement
    enhance(context.canvasElement, container)
    await expect(container.querySelectorAll('.y2-tag-input-tag').length).toBe(1)
    const entry = container.querySelector('.y2-tag-input-entry') as HTMLInputElement
    await expect(entry.disabled).toBe(true)
  },
}

export const InField: Story = {
  render: () => `<div class="y2-field">
    <label class="y2-label" for="ti">Tags</label>
    <div class="y2-tag-input" style="width:320px">
      <ul class="y2-tag-input-list"></ul>
      <input class="y2-input y2-tag-input-entry" id="ti" name="tags-entry" aria-label="Add a tag" aria-describedby="hint">
      <input type="hidden" name="tags" value="">
    </div>
    <p class="y2-hint" id="hint">Comma separated.</p>
  </div>`,
  play: async ({ context }) => {
    const container = context.canvasElement.querySelector('.y2-tag-input') as HTMLElement
    enhance(context.canvasElement, container)
    const entry = container.querySelector('.y2-tag-input-entry') as HTMLInputElement
    await expect(entry.getAttribute('aria-describedby')).toBe('hint')
  },
}

export const LongTagList: Story = {
  render: () => field(Array.from({ length: 12 }, (_, i) => `tag${i}`).join(', ')),
  play: async ({ context }) => {
    const container = context.canvasElement.querySelector('.y2-tag-input') as HTMLElement
    enhance(context.canvasElement, container)
    await expect(container.querySelectorAll('.y2-tag-input-tag').length).toBe(12)
    const rect = container.getBoundingClientRect()
    await expect(rect.width).toBeLessThanOrEqual(321)
  },
}