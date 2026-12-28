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
  title: 'Components/Pagination',
} satisfies Meta

export default meta
type Story = StoryObj

export const FirstPage: Story = {
  render: () => `
    <nav aria-label="Pagination" style="max-width: 320px">
      <ul class="y2-pagination">
        <li><span class="y2-pagination-link y2-pagination-prev" aria-disabled="true">Previous</span></li>
        <li><a class="y2-pagination-link" aria-current="page" href="#p1">1</a></li>
        <li><a class="y2-pagination-link" href="#p2">2</a></li>
        <li><a class="y2-pagination-link" href="#p3">3</a></li>
        <li><a class="y2-pagination-link y2-pagination-next" href="#p2">Next</a></li>
      </ul>
    </nav>`,
  play: async ({ canvas }) => {
    const nav = canvas.getByRole('navigation', { name: 'Pagination' })
    await expect(nav).toBeInTheDocument()
    const current = canvas.getByRole('link', { name: '1' })
    await expect(current).toHaveAttribute('aria-current', 'page')
    const prev = canvas.getByText('Previous')
    await expect(prev).toHaveAttribute('aria-disabled', 'true')
    await expect(canvas.queryByRole('link', { name: 'Previous' })).toBeNull()
  },
}

export const MiddlePage: Story = {
  render: () => `
    <nav aria-label="Pagination" style="max-width: 320px">
      <ul class="y2-pagination">
        <li><a class="y2-pagination-link y2-pagination-prev" href="#p1">Previous</a></li>
        <li><a class="y2-pagination-link" href="#p1">1</a></li>
        <li><a class="y2-pagination-link" aria-current="page" href="#p2">2</a></li>
        <li><a class="y2-pagination-link" href="#p3">3</a></li>
        <li><a class="y2-pagination-link y2-pagination-next" href="#p3">Next</a></li>
      </ul>
    </nav>`,
  play: async ({ canvas }) => {
    const current = canvas.getByRole('link', { name: '2' })
    await expect(current).toHaveAttribute('aria-current', 'page')
    await expect(canvas.getByRole('link', { name: 'Previous' })).toBeInTheDocument()
    await expect(canvas.getByRole('link', { name: 'Next' })).toBeInTheDocument()
  },
}

export const LastPage: Story = {
  render: () => `
    <nav aria-label="Pagination" style="max-width: 320px">
      <ul class="y2-pagination">
        <li><a class="y2-pagination-link y2-pagination-prev" href="#p2">Previous</a></li>
        <li><a class="y2-pagination-link" href="#p1">1</a></li>
        <li><a class="y2-pagination-link" href="#p2">2</a></li>
        <li><a class="y2-pagination-link" aria-current="page" href="#p3">3</a></li>
        <li><span class="y2-pagination-link y2-pagination-next" aria-disabled="true">Next</span></li>
      </ul>
    </nav>`,
  play: async ({ canvas }) => {
    const current = canvas.getByRole('link', { name: '3' })
    await expect(current).toHaveAttribute('aria-current', 'page')
    const next = canvas.getByText('Next')
    await expect(next).toHaveAttribute('aria-disabled', 'true')
    await expect(canvas.queryByRole('link', { name: 'Next' })).toBeNull()
  },
}

export const Ellipsis: Story = {
  render: () => `
    <nav aria-label="Pagination" style="max-width: 320px">
      <ul class="y2-pagination">
        <li><a class="y2-pagination-link y2-pagination-prev" href="#p1">Previous</a></li>
        <li><a class="y2-pagination-link" aria-current="page" href="#p1">1</a></li>
        <li><a class="y2-pagination-link" href="#p2">2</a></li>
        <li><span class="y2-pagination-ellipsis" aria-hidden="true">…</span></li>
        <li><a class="y2-pagination-link" href="#p9">9</a></li>
        <li><a class="y2-pagination-link" href="#p10">10</a></li>
        <li><a class="y2-pagination-link y2-pagination-next" href="#p2">Next</a></li>
      </ul>
    </nav>`,
  play: async ({ canvas }) => {
    const ellipsis = canvas.getByText('…')
    await expect(ellipsis).toHaveAttribute('aria-hidden', 'true')
    const style = getComputedStyle(ellipsis)
    await expect(style.userSelect).toBe('none')
  },
}

export const Compact: Story = {
  render: () => `
    <nav aria-label="Pagination" style="max-width: 320px">
      <ul class="y2-pagination">
        <li><a class="y2-pagination-link y2-pagination-prev" href="#p1">Previous</a></li>
        <li><a class="y2-pagination-link y2-pagination-next" href="#p3">Next</a></li>
      </ul>
    </nav>`,
}

export const LongList: Story = {
  render: () => `
    <div style="width: 320px">
      <nav aria-label="Pagination">
        <ul class="y2-pagination">
          <li><a class="y2-pagination-link y2-pagination-prev" href="#p1">Previous</a></li>
          ${Array.from({ length: 12 }, (_, i) => `<li><a class="y2-pagination-link" ${i === 4 ? 'aria-current="page"' : ''} href="#p${i + 1}">${i + 1}</a></li>`).join('')}
          <li><a class="y2-pagination-link y2-pagination-next" href="#p6">Next</a></li>
        </ul>
      </nav>
    </div>`,
  play: async ({ canvasElement }) => {
    const nav = canvasElement.querySelector('.y2-pagination') as HTMLElement
    await expect(nav.scrollWidth).toBeLessThanOrEqual(nav.clientWidth + 1)
  },
}

export const AllPalettes: Story = {
  render: () => `
    <nav aria-label="Pagination" style="max-width: 320px">
      <ul class="y2-pagination">
        <li><a class="y2-pagination-link y2-pagination-prev" href="#p1">Previous</a></li>
        <li><a class="y2-pagination-link" aria-current="page" href="#p2">2</a></li>
        <li><a class="y2-pagination-link" href="#p3">3</a></li>
        <li><a class="y2-pagination-link y2-pagination-next" href="#p3">Next</a></li>
      </ul>
    </nav>`,
  play: async ({ canvasElement, step }) => {
    const nav = canvasElement.querySelector('nav') as HTMLElement
    const current = nav.querySelector('[aria-current="page"]') as HTMLElement
    await step('current page is bold', async () => {
      await expect(getComputedStyle(current).fontWeight).toBe('700')
    })
    await step('one variant in every palette', async () => {
      await inEachTheme(nav, async (copy, theme) => {
        const c = copy.querySelector('[aria-current="page"]') as HTMLElement
        const look = getComputedStyle(c)
        await expect(look.color, theme).toBe(resolve(c, 'color', 'var(--y2-color-text)'))
      })
    })
  },
}