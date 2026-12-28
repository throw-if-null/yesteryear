import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect } from 'storybook/test'
import { retroPalettes } from '../../../index.js'

const themes = retroPalettes.map(palette => ({ theme: 'retro', palette }))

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

function resolve(element: HTMLElement, property: string, value: string): string {
  const probe = document.createElement('span')
  probe.style.setProperty(property, value)
  element.after(probe)
  const resolved = getComputedStyle(probe).getPropertyValue(property)
  probe.remove()
  return resolved
}

const meta = {
  title: 'Components/Skeleton',
} satisfies Meta

export default meta
type Story = StoryObj

export const TextLines: Story = {
  render: () => `
    <div style="display: grid; gap: 8px; width: 280px">
      <div class="y2-skeleton" aria-hidden="true"></div>
      <div class="y2-skeleton" aria-hidden="true" style="width: 80%"></div>
      <div class="y2-skeleton" aria-hidden="true" style="width: 60%"></div>
    </div>`,
  play: async ({ canvasElement }) => {
    const lines = Array.from(canvasElement.querySelectorAll('.y2-skeleton')) as HTMLElement[]
    await expect(lines).toHaveLength(3)
    for (const line of lines) {
      const style = getComputedStyle(line)
      await expect(style.display).toBe('block')
      await expect(style.height).toBe('16px')
      await expect(style.borderRadius).toBe('4px')
      await expect(style.animationName).toBe('y2-__skeleton-shimmer')
    }
    await expect(getComputedStyle(lines[0]).width).toBe('280px')
  },
}

export const Heading: Story = {
  render: () => `<div style="width: 200px"><div class="y2-skeleton" data-y2-variant="heading" aria-hidden="true"></div></div>`,
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector('.y2-skeleton') as HTMLElement
    const style = getComputedStyle(el)
    await expect(style.height).toBe('24px')
    await expect(style.width).toBe('120px')
    await expect(style.animationName).toBe('y2-__skeleton-shimmer')
  },
}

export const Avatar: Story = {
  render: () => `
    <div style="display: flex; gap: 8px; align-items: center">
      <div class="y2-skeleton" data-y2-variant="avatar" aria-hidden="true"></div>
      <div class="y2-skeleton" data-y2-variant="avatar" data-y2-size="sm" aria-hidden="true"></div>
      <div class="y2-skeleton" data-y2-variant="avatar" data-y2-size="lg" aria-hidden="true"></div>
    </div>`,
  play: async ({ canvasElement }) => {
    const avatars = Array.from(canvasElement.querySelectorAll('.y2-skeleton')) as HTMLElement[]
    const sizes = avatars.map(el => getComputedStyle(el).width)
    await expect(sizes).toEqual(['40px', '24px', '48px'])
    for (const el of avatars) {
      const style = getComputedStyle(el)
      await expect(style.borderRadius).toBe('50%')
      await expect(style.animationName).toBe('y2-__skeleton-shimmer')
    }
  },
}

export const ImageBlock: Story = {
  render: () => `<div class="y2-skeleton" data-y2-variant="image" aria-hidden="true" style="width: 240px"></div>`,
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector('.y2-skeleton') as HTMLElement
    const style = getComputedStyle(el)
    await expect(style.aspectRatio).toBe('16 / 9')
    await expect(style.borderRadius).toBe('6px')
    await expect(style.animationName).toBe('y2-__skeleton-shimmer')
  },
}

export const MediaCard: Story = {
  render: () => `
    <div class="y2-card" style="width: 320px">
      <div class="y2-card-media">
        <div class="y2-skeleton" data-y2-variant="image" aria-hidden="true"></div>
      </div>
      <div class="y2-card-body">
        <div class="y2-skeleton" data-y2-variant="heading" aria-hidden="true"></div>
        <div class="y2-skeleton" aria-hidden="true"></div>
        <div class="y2-skeleton" aria-hidden="true" style="width: 70%"></div>
      </div>
    </div>`,
  play: async ({ canvasElement }) => {
    const skeletons = Array.from(canvasElement.querySelectorAll('.y2-skeleton')) as HTMLElement[]
    await expect(skeletons.length).toBeGreaterThan(0)
    for (const el of skeletons) {
      await expect(getComputedStyle(el).animationName).toBe('y2-__skeleton-shimmer')
    }
  },
}

export const LoadingCard: Story = {
  render: () => `
    <section aria-busy="true" aria-labelledby="loading-heading" style="display: grid; gap: 12px; width: 320px">
      <h2 id="loading-heading" class="y2-overline">Loading posts</h2>
      <div class="y2-card">
        <div class="y2-card-body">
          <div class="y2-skeleton" data-y2-variant="heading" aria-hidden="true"></div>
          <div class="y2-skeleton" aria-hidden="true"></div>
          <div class="y2-skeleton" aria-hidden="true" style="width: 50%"></div>
        </div>
      </div>
      <p role="status">Loading…</p>
    </section>`,
  play: async ({ canvasElement }) => {
    const region = canvasElement.querySelector('section') as HTMLElement
    await expect(region).toHaveAttribute('aria-busy', 'true')
    const status = canvasElement.querySelector('[role="status"]')
    await expect(status).not.toBeNull()
    const skeletons = Array.from(canvasElement.querySelectorAll('.y2-skeleton')) as HTMLElement[]
    for (const el of skeletons) {
      await expect(el).toHaveAttribute('aria-hidden', 'true')
    }
  },
}

export const ReducedMotion: Story = {
  render: () => `<div class="y2-skeleton" aria-hidden="true" style="width: 200px"></div>`,
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector('.y2-skeleton') as HTMLElement
    await expect(getComputedStyle(el).animationName).toBe('y2-__skeleton-shimmer')
  },
}

export const EachPalette: Story = {
  render: () => `<div class="y2-skeleton" aria-hidden="true"></div>`,
  play: async ({ canvasElement }) => {
    const skeleton = canvasElement.querySelector('.y2-skeleton') as HTMLElement
    await inEachTheme(skeleton, async (copy, theme) => {
      const style = getComputedStyle(copy)
      await expect(style.animationName, theme).toBe('y2-__skeleton-shimmer')
      await expect(style.backgroundColor, theme).toBe(resolve(copy, 'background-color', 'var(--y2-color-surface-sunken)'))
    })
  },
}