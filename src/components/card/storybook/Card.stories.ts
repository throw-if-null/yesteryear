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

const imageSrc = "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22200%22%20height%3D%22120%22%3E%3Crect%20width%3D%22200%22%20height%3D%22120%22%20fill%3D%22%23ccc%22%2F%3E%3C%2Fsvg%3E"

const meta = {
  title: 'Components/Card',
} satisfies Meta

export default meta
type Story = StoryObj

export const Basic: Story = {
  render: () => `
    <article class="y2-card" style="max-width: 320px">
      <div class="y2-card-body">
        <header class="y2-card-header">
          <h3 class="y2-card-title">Card title</h3>
        </header>
        <p>Some body content for the card.</p>
      </div>
    </article>`,
  play: async ({ canvasElement }) => {
    const card = canvasElement.querySelector('.y2-card') as HTMLElement
    const title = card.querySelector('.y2-card-title') as HTMLElement
    await expect(getComputedStyle(card).boxShadow).not.toBe('none')
    await expect(getComputedStyle(title).fontFamily.toLowerCase()).toContain('space mono')
    await expect(getComputedStyle(card).overflow).toBe('hidden')
  },
}

export const WithMedia: Story = {
  render: () => `
    <article class="y2-card" style="max-width: 320px">
      <div class="y2-card-media">
        <img src="${imageSrc}" alt="A grey rectangle">
      </div>
      <div class="y2-card-body">
        <h3 class="y2-card-title">Card with media</h3>
        <p>Body under the image.</p>
      </div>
    </article>`,
  play: async ({ canvasElement }) => {
    const media = canvasElement.querySelector('.y2-card-media') as HTMLElement
    const img = media.querySelector('img') as HTMLElement
    await expect(getComputedStyle(media).overflow).toBe('hidden')
    const card = canvasElement.querySelector('.y2-card') as HTMLElement
    await expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth)
  },
}

export const Horizontal: Story = {
  render: () => `
    <article class="y2-card" data-y2-orientation="horizontal" style="max-width: 480px">
      <div class="y2-card-media">
        <img src="${imageSrc}" alt="A grey rectangle">
      </div>
      <div class="y2-card-body">
        <h3 class="y2-card-title">Horizontal card</h3>
        <p>Body beside the image.</p>
      </div>
    </article>`,
  play: async ({ canvasElement }) => {
    const card = canvasElement.querySelector('.y2-card') as HTMLElement
    await expect(getComputedStyle(card).flexDirection).toBe('row')
    const media = card.querySelector('.y2-card-media') as HTMLElement
    await expect(getComputedStyle(media).maxWidth).toBe('40%')
  },
}

export const FooterActions: Story = {
  render: () => `
    <article class="y2-card" style="max-width: 320px">
      <div class="y2-card-body">
        <h3 class="y2-card-title">Card with footer</h3>
        <p>Body content.</p>
      </div>
      <footer class="y2-card-footer">
        <a class="y2-button" href="#read">Read</a>
        <button type="button" class="y2-button" data-y2-variant="ghost">Save</button>
      </footer>
    </article>`,
  play: async ({ canvas, canvasElement }) => {
    const footer = canvasElement.querySelector('.y2-card-footer') as HTMLElement
    await expect(getComputedStyle(footer).display).toBe('flex')
    const card = canvasElement.querySelector('.y2-card') as HTMLElement
    const link = canvas.getByRole('link', { name: 'Read' })
    await expect(link).not.toBeNull()
    await expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth)
  },
}

export const WholeCardLink: Story = {
  render: () => `
    <a class="y2-card" href="#post" style="max-width: 320px; display: block">
      <div class="y2-card-media">
        <img src="${imageSrc}" alt="A grey rectangle">
      </div>
      <div class="y2-card-body">
        <h3 class="y2-card-title">Linked card</h3>
        <p>The whole card is the link.</p>
      </div>
    </a>`,
  play: async ({ canvas, canvasElement }) => {
    const link = canvas.getByRole('link', { name: /Linked card/ })
    await expect(link).not.toBeNull()
    await expect(link).toHaveAttribute('href', '#post')
    const card = canvasElement.querySelector('.y2-card') as HTMLElement
    await expect(getComputedStyle(card).cursor).toBe('pointer')
  },
}

export const StretchedLink: Story = {
  render: () => `
    <article class="y2-card" data-y2-interactive style="max-width: 320px">
      <div class="y2-card-media">
        <img src="${imageSrc}" alt="A grey rectangle">
      </div>
      <div class="y2-card-body">
        <h3 class="y2-card-title"><a class="y2-card-link" href="#post">Stretched link</a></h3>
        <p>The link covers the whole card.</p>
      </div>
    </article>`,
  play: async ({ canvasElement }) => {
    const link = canvasElement.querySelector('.y2-card-link') as HTMLElement
    await expect(getComputedStyle(link).position).toBe('static')
    const card = canvasElement.querySelector('.y2-card') as HTMLElement
    await expect(getComputedStyle(card).position).toBe('relative')
    const after = getComputedStyle(link, '::after')
    await expect(after.position).toBe('absolute')
  },
}

export const LongContent: Story = {
  render: () => `
    <div style="width: 200px">
      <article class="y2-card">
        <div class="y2-card-body">
          <h3 class="y2-card-title">A very long title that should wrap without overflowing the container</h3>
          <p>Thisisaverylongunbrokenwordthatmustwrapwithoutoverflowingthecontaineranditkeepsgoingandgoing.</p>
        </div>
      </article>
    </div>`,
  play: async ({ canvasElement }) => {
    const card = canvasElement.querySelector('.y2-card') as HTMLElement
    const container = canvasElement.firstElementChild as HTMLElement
    await expect(card.scrollWidth).toBeLessThanOrEqual(container.clientWidth)
  },
}

export const EachPalette: Story = {
  render: () => `
    <article class="y2-card" style="max-width: 320px">
      <div class="y2-card-body">
        <h3 class="y2-card-title">Palette card</h3>
        <p>Body content.</p>
      </div>
    </article>`,
  play: async ({ canvasElement }) => {
    const card = canvasElement.querySelector('.y2-card') as HTMLElement
    await inEachTheme(card, async (copy, theme) => {
      const look = getComputedStyle(copy)
      await expect(look.backgroundColor, theme).toBe(resolve(copy, 'background-color', 'var(--y2-color-surface)'))
      await expect(look.color, theme).toBe(resolve(copy, 'color', 'var(--y2-color-text)'))
    })
  },
}