import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, userEvent, waitFor } from 'storybook/test'
import { createCombobox } from '../src/index.js'

const spinner = `<span class="y2-spinner" aria-hidden="true"></span>`
const searchIcon = `<svg class="y2-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M16.8 10.6A6.3 6.3 0 1 1 4.2 10.6A6.3 6.3 0 1 1 16.8 10.6M15.4 15.4L20 20"></path></svg>`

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
  title: 'Recipes/Search',
  beforeEach: ({ canvasElement }: { canvasElement: HTMLElement }) => () => destroyOwned(canvasElement),
} satisfies Meta

export default meta
type Story = StoryObj

export const SearchFieldPlain: Story = {
  render: () => `
    <div style="max-width: 480px">
      <form role="search" method="get" action="/search" style="display: flex; flex-wrap: wrap; gap: 8px; align-items: end">
        <div class="y2-input-group" style="flex: 1 1 240px">
          <span class="y2-input-group-icon" aria-hidden="true">${searchIcon}</span>
          <input class="y2-input" name="q" type="search" placeholder="Search posts…" aria-label="Search posts">
        </div>
        <button type="submit" class="y2-button" data-y2-variant="primary">Search</button>
        <button type="button" class="y2-button" data-y2-variant="ghost">Clear</button>
      </form>
    </div>`,
  play: async ({ canvas }) => {
    const input = canvas.getByLabelText('Search posts') as unknown as HTMLInputElement
    await expect(input).not.toBeNull()
    await expect(input.type).toBe('search')
    const button = canvas.getByRole('button', { name: 'Search' })
    await expect(button).not.toBeNull()
    const clear = canvas.getByRole('button', { name: 'Clear' })
    await expect(clear).not.toBeNull()
    // typing works
    input.value = 'design'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await expect(input.value).toBe('design')
  },
}

export const SearchFieldCombobox: Story = {
  render: (_args, context) => {
    const mount = context.canvasElement
    const root = document.createElement('div')
    root.style.maxWidth = '360px'
    root.innerHTML = `
      <div class="y2-combobox">
        <label class="y2-label" for="search-input">Search posts</label>
        <div class="y2-combobox-control">
          <input type="text" class="y2-input y2-combobox-input" id="search-input" role="combobox"
                 aria-expanded="false" aria-controls="search-list" aria-autocomplete="list"
                 popovertarget="search-popup" placeholder="Search posts…">
        </div>
        <div popover class="y2-chrome y2-combobox-popup" id="search-popup">
          <div class="y2-combobox-list" role="listbox" id="search-list" aria-label="Search suggestions">
            <div class="y2-combobox-option" role="option" aria-selected="false" data-y2-value="design-system" id="opt-design">Design system</div>
            <div class="y2-combobox-option" role="option" aria-selected="false" data-y2-value="css" id="opt-css">CSS tokens</div>
            <div class="y2-combobox-empty" role="presentation">No results</div>
          </div>
        </div>
      </div>
    </div>`
    const input = root.querySelector<HTMLInputElement>('#search-input')!
    own(mount, createCombobox(input))
    return root
  },
  play: async ({ canvasElement }) => {
    const input = canvasElement.querySelector<HTMLInputElement>('#search-input')!
    await expect(input).not.toBeNull()
    await expect(input.getAttribute('role')).toBe('combobox')
    await userEvent.type(input, 'des')
    await waitFor(() => {
      const popup = canvasElement.querySelector('#search-popup') as HTMLElement | null
      return !!popup && popup.matches(':popover-open')
    })
    const visible = canvasElement.querySelectorAll('#search-list .y2-combobox-option:not([hidden])')
    await expect(visible.length).toBeGreaterThanOrEqual(1)
  },
}

export const Results: Story = {
  render: () => `
    <div style="max-width: 640px; display: grid; gap: 8px">
      <p class="y2-text" data-y2-size="sm" data-y2-tone="muted" role="status">3 results for "design"</p>
      <div style="display: grid; gap: 16px">
        <article class="y2-card">
          <div class="y2-card-body">
            <p class="y2-overline">Engineering</p>
            <h3 class="y2-card-title"><a href="/posts/1">How we ship a <mark style="background: var(--y2-color-highlight); color: var(--y2-color-highlight-text)">design</mark> system</a></h3>
            <p class="y2-text" data-y2-size="sm" data-y2-tone="muted">A short excerpt of the post.</p>
            <p class="y2-text" data-y2-size="xs" data-y2-tone="muted"><time datetime="2026-12-26">2026-12-26</time> · 5 min read</p>
            <ul class="y2-tag-list"><li><a class="y2-tag" href="/tags/typescript">TypeScript</a></li></ul>
          </div>
        </article>
        <article class="y2-card">
          <div class="y2-card-body">
            <p class="y2-overline">Design</p>
            <h3 class="y2-card-title"><a href="/posts/2">CSS tokens in practice</a></h3>
            <p class="y2-text" data-y2-size="sm" data-y2-tone="muted">A short excerpt of the post.</p>
          </div>
        </article>
      </div>
    </div>`,
  play: async ({ canvasElement }) => {
    const cards = canvasElement.querySelectorAll('.y2-card')
    await expect(cards.length).toBeGreaterThanOrEqual(2)
    const status = canvasElement.querySelector('[role="status"]')
    await expect(status).not.toBeNull()
  },
}

export const Loading: Story = {
  render: () => `
    <div style="max-width: 480px; display: grid; gap: 8px" aria-busy="true" aria-live="polite">
      <div style="display: flex; align-items: center; gap: 8px">
        ${spinner} <span class="y2-text" data-y2-tone="muted">Loading results…</span>
      </div>
      <div class="y2-skeleton" data-y2-variant="heading" aria-hidden="true"></div>
      <div class="y2-skeleton" aria-hidden="true"></div>
      <div class="y2-skeleton" aria-hidden="true"></div>
    </div>`,
  play: async () => {
    const spinnerEl = document.querySelector('.y2-spinner')
    await expect(spinnerEl).not.toBeNull()
    const skeletons = document.querySelectorAll('.y2-skeleton')
    await expect(skeletons.length).toBeGreaterThanOrEqual(2)
  },
}

export const NoResults: Story = {
  render: () => `
    <div style="max-width: 480px">
      <div class="y2-empty-state" aria-labelledby="no-results-title">
        <span class="y2-empty-state-icon" aria-hidden="true">${searchIcon}</span>
        <h2 class="y2-empty-state-title" id="no-results-title">No results for "zzzz"</h2>
        <p class="y2-empty-state-description">Try a different search term.</p>
      </div>
    </div>`,
  play: async ({ canvas }) => {
    await expect(canvas.getByText('No results for "zzzz"')).not.toBeNull()
  },
}

export const ErrorWithRetry: Story = {
  render: () => `
    <div style="max-width: 480px; display: grid; gap: 8px">
      <div class="y2-alert" data-y2-variant="danger" role="alert">
        <div>
          <p class="y2-alert-title">Could not search</p>
          <p class="y2-alert-description">Check your connection and try again.</p>
        </div>
      </div>
      <button type="button" class="y2-button" data-y2-variant="secondary">Retry</button>
    </div>`,
  play: async ({ canvas }) => {
    const alert = canvas.getByRole('alert')
    await expect(alert).not.toBeNull()
    await expect(canvas.getByText('Could not search')).not.toBeNull()
    const retry = canvas.getByRole('button', { name: 'Retry' })
    await expect(retry).not.toBeNull()
  },
}