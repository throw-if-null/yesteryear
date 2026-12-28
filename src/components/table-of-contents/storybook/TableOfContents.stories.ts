import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect } from 'storybook/test'
import { createTableOfContents } from '../../../index.js'

const owned = new WeakMap<Element, { destroy(): void }[]>()
function own<T extends { destroy(): void }>(mount: Element, handle: T): T {
  owned.set(mount, [...(owned.get(mount) ?? []), handle])
  return handle
}
function destroyOwned(mount: Element): void {
  for (const handle of owned.get(mount) ?? []) handle.destroy()
  owned.delete(mount)
}
function enhance(mount: Element, root: HTMLElement): ReturnType<typeof createTableOfContents> {
  return own(mount, createTableOfContents(root))
}

function toc(extra = '') {
  return `<nav class="y2-table-of-contents" aria-label="Table of contents" ${extra}>
  <ol>
    <li><a href="#intro">Introduction</a></li>
    <li><a href="#install">Installation</a>
      <ol>
        <li><a href="#install-npm">npm</a></li>
      </ol>
    </li>
    <li><a href="#conclusion">Conclusion</a></li>
  </ol>
</nav>`
}

function article() {
  return `<article class="y2-article" id="article" style="margin-top:16px">
  <h2 id="intro">Introduction</h2><p>Intro.</p>
  <h2 id="install">Installation</h2><p>Install.</p>
  <h3 id="install-npm">npm</h3><p>npm.</p>
  <h2 id="conclusion">Conclusion</h2><p>End.</p>
</article>`
}

const meta = {
  title: 'Components/TableOfContents',
  beforeEach: ({ canvasElement }) => () => destroyOwned(canvasElement),
} satisfies Meta

export default meta
type Story = StoryObj

export const Plain: Story = {
  render: () => toc(),
}

export const Nested: Story = {
  render: () => `${toc()}${article()}`,
  play: async ({ canvasElement, step }) => {
    const root = canvasElement.querySelector('.y2-table-of-contents') as HTMLElement
    enhance(canvasElement, root)
    await step('nested list renders', async () => {
      await expect(canvasElement.querySelectorAll('.y2-table-of-contents ol ol').length).toBe(1)
    })
  },
}

export const ScrollSpy: Story = {
  render: () => `${toc('data-y2-toc-target="#article"')}<div style="height:40px"></div>${article()}`,
  play: async ({ canvasElement, step }) => {
    const root = canvasElement.querySelector('.y2-table-of-contents') as HTMLElement
    const handle = enhance(canvasElement, root)
    // set target via option not attribute? attribute present
    await step('active updates on scroll', async () => {
      window.scrollTo(0, 0)
      await new Promise(r => setTimeout(r, 50))
      const el = document.getElementById('conclusion')!
      el.scrollIntoView()
      await new Promise(r => setTimeout(r, 100))
      const active = canvasElement.querySelector('.y2-table-of-contents a[aria-current="location"]')
      await expect(active?.getAttribute('href')).toBe('#conclusion')
    })
    handle.destroy()
  },
}

export const ActiveState: Story = {
  render: () => `${toc()}${article()}`,
  play: async ({ canvasElement }) => {
    const root = canvasElement.querySelector('.y2-table-of-contents') as HTMLElement
    enhance(canvasElement, root)
    window.scrollTo(0, 0)
    await new Promise(r => setTimeout(r, 50))
    const link = canvasElement.querySelector('.y2-table-of-contents a[href="#intro"]') as HTMLElement
    await expect(link.getAttribute('aria-current')).toBe('location')
  },
}

export const MultipleTocs: Story = {
  render: () => `${toc()}${toc().replace('aria-label="Table of contents"', 'aria-label="Secondary contents"')}${article()}`,
  play: async ({ canvasElement }) => {
    const roots = canvasElement.querySelectorAll('.y2-table-of-contents')
    roots.forEach(r => enhance(canvasElement, r as HTMLElement))
    await expect(roots.length).toBe(2)
  },
}

export const NoTarget: Story = {
  render: () => toc(),
}

export const NoJsAnchors: Story = {
  render: () => toc(),
}

export const LongLabels: Story = {
  render: () => `<nav class="y2-table-of-contents" aria-label="Table of contents" style="width:120px">
  <ol>
    <li><a href="#intro">A very long label that should wrap rather than overflow the container width</a></li>
  </ol>
</nav>`,
}

export const Sticky: Story = {
  render: () => `<nav class="y2-table-of-contents" data-y2-sticky aria-label="Table of contents">
  <ol><li><a href="#intro">Intro</a></li></ol>
</nav>`,
}

export const Unenhanced: Story = {
  render: () => `${toc()}${article()}`,
}
