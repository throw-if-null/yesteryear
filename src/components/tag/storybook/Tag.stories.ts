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

const meta = {
  title: 'Components/Tag',
} satisfies Meta

export default meta
type Story = StoryObj

export const LinkTags: Story = {
  render: () => `
    <ul class="y2-tag-list">
      <li><a class="y2-tag" href="#ts">TypeScript</a></li>
      <li><a class="y2-tag" href="#css">CSS</a></li>
    </ul>`,
  play: async ({ canvas }) => {
    const tags = canvas.getAllByRole('link')
    await expect(tags).toHaveLength(2)
    for (const tag of tags) {
      await expect(getComputedStyle(tag).textDecorationLine).toBe('none')
      await expect(getComputedStyle(tag).backgroundColor).toBe(resolve(tag, 'background-color', 'var(--y2-color-surface-raised)'))
    }
  },
}

export const ButtonPressed: Story = {
  render: () => `
    <div style="display: flex; gap: 8px">
      <button type="button" class="y2-tag" aria-pressed="false">TypeScript</button>
      <button type="button" class="y2-tag" aria-pressed="true">TypeScript</button>
    </div>`,
  play: async ({ canvas }) => {
    const buttons = canvas.getAllByRole('button')
    const [off, on] = buttons.map(button => getComputedStyle(button))
    await expect(off.backgroundColor).toBe(resolve(buttons[0], 'background-color', 'var(--y2-color-surface-raised)'))
    await expect(on.backgroundColor).toBe(resolve(buttons[1], 'background-color', 'var(--y2-color-accent)'))
    await expect(on.color).toBe(resolve(buttons[1], 'color', 'var(--y2-color-accent-text)'))
  },
}

export const Current: Story = {
  render: () => `
    <ul class="y2-tag-list">
      <li><a class="y2-tag" href="#ts" aria-current="page">TypeScript</a></li>
      <li><a class="y2-tag" href="#css">CSS</a></li>
    </ul>`,
  play: async ({ canvas }) => {
    const current = canvas.getByRole('link', { name: 'TypeScript' })
    await expect(getComputedStyle(current).backgroundColor).toBe(resolve(current, 'background-color', 'var(--y2-color-accent)'))
    await expect(getComputedStyle(current).color).toBe(resolve(current, 'color', 'var(--y2-color-accent-text)'))
  },
}

export const Wrapping: Story = {
  render: () => `
    <div style="width: 120px">
      <ul class="y2-tag-list">
        <li><a class="y2-tag" href="#a">Averylongtagnameindeed</a></li>
        <li><a class="y2-tag" href="#b">Anotherverylongtagname</a></li>
        <li><a class="y2-tag" href="#c">Short</a></li>
      </ul>
    </div>`,
  play: async ({ canvasElement }) => {
    const list = canvasElement.querySelector('.y2-tag-list') as HTMLElement
    const tags = Array.from(list.querySelectorAll('.y2-tag')) as HTMLElement[]
    await expect(tags[tags.length - 1].getBoundingClientRect().top).toBeGreaterThan(tags[0].getBoundingClientRect().top)
  },
}

export const InPost: Story = {
  render: () => `
    <article>
      <h2>Post</h2>
      <p>Tagged:</p>
      <ul class="y2-tag-list">
        <li><a class="y2-tag" href="#ts" aria-label="Posts tagged TypeScript">TypeScript</a></li>
        <li><button type="button" class="y2-tag" data-y2-size="sm" aria-pressed="false">CSS</button></li>
      </ul>
    </article>`,
  play: async ({ canvas }) => {
    const link = canvas.getByRole('link', { name: 'Posts tagged TypeScript' })
    await expect(getComputedStyle(link).textDecorationLine).toBe('none')
    const button = canvas.getByRole('button', { name: 'CSS' })
    await expect(getComputedStyle(button).fontSize).toBe('12px')
  },
}

export const Palettes: Story = {
  render: () => `
    <button type="button" class="y2-tag" aria-pressed="true">TypeScript</button>`,
  play: async ({ canvasElement, step }) => {
    const tag = canvasElement.querySelector('.y2-tag') as HTMLElement
    await step('one variant in every palette', async () => {
      await inEachTheme(tag, async (copy, theme) => {
        const look = getComputedStyle(copy)
        await expect(look.backgroundColor, theme).toBe(resolve(copy, 'background-color', 'var(--y2-color-accent)'))
        await expect(look.color, theme).toBe(resolve(copy, 'color', 'var(--y2-color-accent-text)'))
      })
    })
  },
}