import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect } from 'storybook/test'
import { retroPalettes } from '../../../index.js'

const themes = retroPalettes.map(palette => ({ theme: 'retro', palette }))

function resolve(element: HTMLElement, property: string, value: string): string {
  const probe = document.createElement('span')
  probe.style.setProperty(property, value)
  element.after(probe)
  const resolved = getComputedStyle(probe).getPropertyValue(property)
  probe.remove()
  return resolved
}

async function inEachTheme(element: HTMLElement, check: (copy: HTMLElement, theme: string) => Promise<void>) {
  for (const attributes of themes) {
    const scope = document.createElement('div')
    Object.assign(scope.dataset, attributes)
    scope.innerHTML = element.outerHTML
    element.after(scope)
    try {
      await check(scope.firstElementChild as HTMLElement, Object.values(attributes).join(' '))
    } finally {
      scope.remove()
    }
  }
}

const line = (d: string) => `<svg class="y2-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
  <path d="${d}"></path>
</svg>`

const searchIcon = line('M11 4a7 7 0 1 0 4.9 11.9L21 21M11 4V4')
const emptyIcon = line('M12 3L2 21h20L12 3zM12 9v6M12 17h.01')
const errorIcon = line('M12 8V12M12 16H12.01M21 12A9 9 0 1 1 3 12A9 9 0 0 1 21 12')

const meta = {
  title: 'Components/EmptyState',
} satisfies Meta

export default meta
type Story = StoryObj

export const NoResults: Story = {
  render: () => `
    <section class="y2-empty-state" aria-labelledby="no-results-title">
      <span class="y2-empty-state-icon" aria-hidden="true">${searchIcon}</span>
      <h2 class="y2-empty-state-title" id="no-results-title">No results</h2>
      <p class="y2-empty-state-description">Try a different search term or clear your filters.</p>
    </section>`,
}

export const FirstRun: Story = {
  render: () => `
    <section class="y2-empty-state" aria-labelledby="first-run-title">
      <span class="y2-empty-state-icon" aria-hidden="true">${emptyIcon}</span>
      <h2 class="y2-empty-state-title" id="first-run-title">Nothing here yet</h2>
      <p class="y2-empty-state-description">Create your first item to get started.</p>
      <div class="y2-empty-state-actions">
        <button type="button" class="y2-button" data-y2-variant="primary">Create item</button>
      </div>
    </section>`,
}

export const Error: Story = {
  render: () => `
    <section class="y2-empty-state" aria-labelledby="error-title">
      <span class="y2-empty-state-icon" aria-hidden="true">${errorIcon}</span>
      <h2 class="y2-empty-state-title" id="error-title">Could not load</h2>
      <p class="y2-empty-state-description">Check your connection and try again.</p>
      <div class="y2-empty-state-actions">
        <button type="button" class="y2-button" data-y2-variant="primary">Try again</button>
      </div>
    </section>`,
  play: async ({ canvasElement }) => {
    const actions = canvasElement.querySelector('.y2-empty-state-actions') as HTMLElement
    await expect(getComputedStyle(actions).display).toBe('flex')
    await expect(getComputedStyle(actions).flexWrap).toBe('wrap')
    const button = canvasElement.querySelector('.y2-empty-state-actions button') as HTMLElement
    await expect(button).toBeTruthy()
  },
}

export const Variants: Story = {
  render: () => `
    <div style="display: grid; gap: 12px">
      <section class="y2-empty-state" aria-labelledby="full-title">
        <h2 class="y2-empty-state-title" id="full-title">Full empty state</h2>
        <p class="y2-empty-state-description">The default spacing.</p>
      </section>
      <section class="y2-empty-state" data-y2-size="compact" aria-labelledby="compact-title">
        <h2 class="y2-empty-state-title" id="compact-title">Compact empty state</h2>
        <p class="y2-empty-state-description">Tighter spacing.</p>
      </section>
    </div>`,
  play: async ({ canvasElement }) => {
    const states = Array.from(canvasElement.querySelectorAll('.y2-empty-state')) as HTMLElement[]
    const [full, compact] = states
    await expect(getComputedStyle(full).paddingTop).toBe('32px')
    await expect(getComputedStyle(compact).paddingTop).toBe('16px')
    await expect(getComputedStyle(full).gap).toBe('12px')
    await expect(getComputedStyle(compact).gap).toBe('8px')
  },
}

export const LongText: Story = {
  render: () => `
    <div style="width: 320px">
      <section class="y2-empty-state" aria-labelledby="long-title">
        <span class="y2-empty-state-icon" aria-hidden="true">${searchIcon}</span>
        <h2 class="y2-empty-state-title" id="long-title">No results</h2>
        <p class="y2-empty-state-description">Thisisaverylongunbrokenwordthatmustwrapwithoutoverflowingthecontaineranditkeepsgoingandgoingandgoing.</p>
        <div class="y2-empty-state-actions">
          <button type="button" class="y2-button">Clear filters</button>
        </div>
      </section>
    </div>`,
  play: async ({ canvasElement }) => {
    const state = canvasElement.querySelector('.y2-empty-state') as HTMLElement
    await expect(state.scrollWidth).toBeLessThanOrEqual(state.clientWidth)
    const description = canvasElement.querySelector('.y2-empty-state-description') as HTMLElement
    await expect(getComputedStyle(description).overflowWrap).toBe('break-word')
  },
}

export const Responsive: Story = {
  render: () => `
    <div style="width: 320px">
      <section class="y2-empty-state" data-y2-size="compact" aria-labelledby="responsive-title">
        <span class="y2-empty-state-icon" aria-hidden="true">${searchIcon}</span>
        <h2 class="y2-empty-state-title" id="responsive-title">No results found for your search</h2>
        <p class="y2-empty-state-description">Try adjusting your filters or search for something else.</p>
        <div class="y2-empty-state-actions">
          <button type="button" class="y2-button" data-y2-variant="secondary">Clear filters</button>
          <a class="y2-button" href="#retry">Try again</a>
        </div>
      </section>
    </div>`,
  play: async ({ canvasElement }) => {
    const state = canvasElement.querySelector('.y2-empty-state') as HTMLElement
    await expect(state.scrollWidth).toBeLessThanOrEqual(state.clientWidth)
    const description = canvasElement.querySelector('.y2-empty-state-description') as HTMLElement
    await expect(getComputedStyle(description).overflowWrap).toBe('break-word')
  },
}

export const AllPalettes: Story = {
  render: () => `
    <section class="y2-empty-state" aria-labelledby="palette-title">
      <span class="y2-empty-state-icon" aria-hidden="true">${searchIcon}</span>
      <h2 class="y2-empty-state-title" id="palette-title">No results</h2>
      <p class="y2-empty-state-description">Nothing matches your search.</p>
      <div class="y2-empty-state-actions">
        <button type="button" class="y2-button" data-y2-variant="primary">Try again</button>
      </div>
    </section>`,
  play: async ({ canvasElement, step }) => {
    const state = canvasElement.querySelector('.y2-empty-state') as HTMLElement
    await step('one variant in every palette', async () => {
      await inEachTheme(state, async (copy, theme) => {
        const look = getComputedStyle(copy)
        await expect(look.backgroundColor, theme).toBe(resolve(copy, 'background-color', 'var(--y2-color-surface)'))
        await expect(look.color, theme).toBe(resolve(copy, 'color', 'var(--y2-color-text)'))
      })
    })
  },
}
