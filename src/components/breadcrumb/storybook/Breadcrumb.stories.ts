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
  title: 'Components/Breadcrumb',
} satisfies Meta

export default meta
type Story = StoryObj

export const Simple: Story = {
  render: () => `
    <nav aria-label="Breadcrumb">
      <ol class="y2-breadcrumb">
        <li class="y2-breadcrumb-item"><a class="y2-breadcrumb-link" href="#home">Home</a></li>
        <li class="y2-breadcrumb-item"><a class="y2-breadcrumb-link" href="#section">Section</a></li>
        <li class="y2-breadcrumb-item"><a class="y2-breadcrumb-link" href="#page">Page</a></li>
      </ol>
    </nav>`,
  play: async ({ canvasElement }) => {
    const nav = canvasElement.querySelector('nav[aria-label="Breadcrumb"]') as HTMLElement
    const ol = canvasElement.querySelector('.y2-breadcrumb') as HTMLElement
    await expect(nav).not.toBeNull()
    await expect(getComputedStyle(ol).display).toBe('flex')
    await expect(getComputedStyle(ol).flexWrap).toBe('wrap')
    const items = canvasElement.querySelectorAll('.y2-breadcrumb-item')
    await expect(items.length).toBe(3)
    const sep = getComputedStyle(items[1] as HTMLElement, '::before').content
    await expect(sep).toBe('"/"')
  },
}

export const CurrentItem: Story = {
  render: () => `
    <nav aria-label="Breadcrumb">
      <ol class="y2-breadcrumb">
        <li class="y2-breadcrumb-item"><a class="y2-breadcrumb-link" href="#home">Home</a></li>
        <li class="y2-breadcrumb-item"><a class="y2-breadcrumb-link" href="#section">Section</a></li>
        <li class="y2-breadcrumb-item"><span class="y2-breadcrumb-link" aria-current="page">Current page</span></li>
      </ol>
    </nav>
    <nav aria-label="Breadcrumb trail" style="margin-top: 12px">
      <ol class="y2-breadcrumb">
        <li class="y2-breadcrumb-item"><a class="y2-breadcrumb-link" href="#home">Home</a></li>
        <li class="y2-breadcrumb-item">Current page</li>
      </ol>
    </nav>`,
  play: async ({ canvasElement }) => {
    const current = canvasElement.querySelector('.y2-breadcrumb-link[aria-current="page"]') as HTMLElement
    await expect(getComputedStyle(current).color).toBe(resolve(current, 'color', 'var(--y2-color-text)'))
    await expect(getComputedStyle(current).fontWeight).toBe('700')
    const plain = canvasElement.querySelectorAll('.y2-breadcrumb')[1].querySelector('.y2-breadcrumb-item:last-child') as HTMLElement
    await expect(getComputedStyle(plain).fontWeight).toBe('700')
  },
}

export const LongTrail: Story = {
  render: () => `
    <div style="width: 320px">
      <nav aria-label="Breadcrumb">
        <ol class="y2-breadcrumb">
          <li class="y2-breadcrumb-item"><a class="y2-breadcrumb-link" href="#a">Home</a></li>
          <li class="y2-breadcrumb-item"><a class="y2-breadcrumb-link" href="#b">A very long section name that must wrap</a></li>
          <li class="y2-breadcrumb-item"><a class="y2-breadcrumb-link" href="#c">Another extremely long breadcrumb label with no spaces that keeps going and going</a></li>
          <li class="y2-breadcrumb-item"><span class="y2-breadcrumb-link" aria-current="page">Current page with a long unbrokenwordthatmustnotoverflowthecontainer</span></li>
        </ol>
      </nav>
    </div>`,
  play: async ({ canvasElement }) => {
    const ol = canvasElement.querySelector('.y2-breadcrumb') as HTMLElement
    await expect(getComputedStyle(ol).flexWrap).toBe('wrap')
    const container = canvasElement.querySelector('div') as HTMLElement
    await expect(container.scrollWidth).toBeLessThanOrEqual(container.clientWidth)
    const link = canvasElement.querySelector('.y2-breadcrumb-link') as HTMLElement
    await expect(getComputedStyle(link).overflowWrap).toBe('anywhere')
  },
}

export const DeepTrail: Story = {
  render: () => `
    <nav aria-label="Breadcrumb">
      <ol class="y2-breadcrumb">
        <li class="y2-breadcrumb-item"><a class="y2-breadcrumb-link" href="#1">Level 1</a></li>
        <li class="y2-breadcrumb-item"><a class="y2-breadcrumb-link" href="#2">Level 2</a></li>
        <li class="y2-breadcrumb-item"><a class="y2-breadcrumb-link" href="#3">Level 3</a></li>
        <li class="y2-breadcrumb-item"><a class="y2-breadcrumb-link" href="#4">Level 4</a></li>
        <li class="y2-breadcrumb-item"><a class="y2-breadcrumb-link" href="#5">Level 5</a></li>
        <li class="y2-breadcrumb-item"><span class="y2-breadcrumb-link" aria-current="page">Level 6</span></li>
      </ol>
    </nav>`,
  play: async ({ canvasElement }) => {
    const items = canvasElement.querySelectorAll('.y2-breadcrumb-item')
    await expect(items.length).toBe(6)
  },
}

export const NarrowWidth: Story = {
  render: () => `
    <div style="width: 320px">
      <nav aria-label="Breadcrumb">
        <ol class="y2-breadcrumb">
          <li class="y2-breadcrumb-item"><a class="y2-breadcrumb-link" href="#home">Home</a></li>
          <li class="y2-breadcrumb-item"><a class="y2-breadcrumb-link" href="#section">A long section name</a></li>
          <li class="y2-breadcrumb-item"><span class="y2-breadcrumb-link" aria-current="page">Current page</span></li>
        </ol>
      </nav>
    </div>`,
  play: async ({ canvasElement }) => {
    const container = canvasElement.querySelector('div') as HTMLElement
    await expect(container.scrollWidth).toBeLessThanOrEqual(container.clientWidth)
  },
}

export const AllPalettes: Story = {
  render: () => `
    <nav aria-label="Breadcrumb">
      <ol class="y2-breadcrumb">
        <li class="y2-breadcrumb-item"><a class="y2-breadcrumb-link" href="#home">Home</a></li>
        <li class="y2-breadcrumb-item"><span class="y2-breadcrumb-link" aria-current="page">Current</span></li>
      </ol>
    </nav>`,
  play: async ({ canvasElement, step }) => {
    const link = canvasElement.querySelector('.y2-breadcrumb-link') as HTMLElement
    await step('one variant in every palette', async () => {
      await inEachTheme(link.closest('nav') as HTMLElement, async (copy, theme) => {
        const l = copy.querySelector('.y2-breadcrumb-link') as HTMLElement
        const look = getComputedStyle(l)
        await expect(look.color, theme).toBe(resolve(l, 'color', 'var(--y2-color-text-muted)'))
      })
    })
  },
}