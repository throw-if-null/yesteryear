import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect } from 'storybook/test'
import { createSheet, retroPalettes } from '../../../index.js'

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
  title: 'Components/SiteHeader',
} satisfies Meta

export default meta
type Story = StoryObj

export const Default: Story = {
  render: () => `
    <header class="y2-site-header">
      <a class="y2-site-header-brand" href="/">Site title</a>
      <nav class="y2-site-header-nav" aria-label="Primary">
        <a href="/posts">Posts</a>
        <a href="/about">About</a>
      </nav>
      <div class="y2-site-header-actions">
        <a class="y2-button" href="/account">Account</a>
      </div>
    </header>`,
  play: async ({ canvasElement }) => {
    const header = canvasElement.querySelector('.y2-site-header') as HTMLElement
    await expect(getComputedStyle(header).display).toBe('flex')
    await expect(getComputedStyle(header).flexWrap).toBe('wrap')
  },
}

export const CurrentNavItem: Story = {
  render: () => `
    <header class="y2-site-header">
      <a class="y2-site-header-brand" href="/">Site title</a>
      <nav class="y2-site-header-nav" aria-label="Primary">
        <a href="/posts" aria-current="page">Posts</a>
        <a href="/about">About</a>
      </nav>
    </header>`,
  play: async ({ canvas }) => {
    const current = canvas.getByRole('link', { name: 'Posts' })
    await expect(getComputedStyle(current).fontWeight).toBe('700')
    await expect(getComputedStyle(current).backgroundColor).toBe(resolve(current, 'background-color', 'var(--y2-color-surface-hover)'))
  },
}

export const LongBrandAndNav: Story = {
  render: () => `
    <div style="width: 320px">
      <header class="y2-site-header">
        <a class="y2-site-header-brand" href="/">A very long site title Supercalifragilisticexpialidocious that must wrap without overflowing the container</a>
        <nav class="y2-site-header-nav" aria-label="Primary">
          <a href="/posts">Posts</a>
          <a href="/tags">Tags with a long label</a>
          <a href="/about">About this site</a>
          <a href="/contact">Contact us</a>
        </nav>
        <div class="y2-site-header-actions">
          <a class="y2-button" href="/account">Account</a>
        </div>
      </header>
    </div>`,
  play: async ({ canvasElement }) => {
    const header = canvasElement.querySelector('.y2-site-header') as HTMLElement
    await expect(getComputedStyle(header).flexWrap).toBe('wrap')
    await expect(header.scrollWidth).toBeLessThanOrEqual(header.clientWidth)
    const brand = canvasElement.querySelector('.y2-site-header-brand') as HTMLElement
    await expect(brand.scrollWidth).toBeLessThanOrEqual(brand.clientWidth + 1)
  },
}

export const WithAccountAction: Story = {
  render: () => `
    <header class="y2-site-header">
      <a class="y2-site-header-brand" href="/">Site title</a>
      <nav class="y2-site-header-nav" aria-label="Primary">
        <a href="/posts">Posts</a>
        <a href="/about">About</a>
      </nav>
      <div class="y2-site-header-actions">
        <button type="button" class="y2-button" data-y2-variant="ghost" aria-haspopup="menu">Account</button>
        <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="icon" aria-label="Toggle theme">
          <svg class="y2-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false"><path d="M12 3v2M12 19v2M5 12H3M21 12h-2"></path></svg>
        </button>
      </div>
    </header>`,
  play: async ({ canvasElement }) => {
    const actions = canvasElement.querySelector('.y2-site-header-actions') as HTMLElement
    await expect(getComputedStyle(actions).display).toBe('flex')
    await expect(getComputedStyle(actions).flexWrap).toBe('wrap')
  },
}

export const MobileLayout: Story = {
  render: () => `
    <div style="width: 320px">
      <header class="y2-site-header">
        <a class="y2-site-header-brand" href="/">Site title</a>
        <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="icon" aria-label="Open menu" commandfor="mobile-nav" command="show-modal">☰</button>
        <div class="y2-site-header-actions">
          <a class="y2-button" href="/account">Account</a>
        </div>
      </header>
    </div>`,
  play: async ({ canvasElement }) => {
    const header = canvasElement.querySelector('.y2-site-header') as HTMLElement
    await expect(getComputedStyle(header).flexWrap).toBe('wrap')
    await expect(header.scrollWidth).toBeLessThanOrEqual(header.clientWidth)
  },
}

export const MobileSheetRecipe: Story = {
  render: () => `
    <header class="y2-site-header">
      <a class="y2-site-header-brand" href="/">Site title</a>
      <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="icon" aria-label="Open menu" commandfor="mobile-nav" command="show-modal">☰</button>
      <div class="y2-site-header-actions">
        <a class="y2-button" href="/account">Account</a>
      </div>
    </header>
    <dialog class="y2-sheet" id="mobile-nav" data-y2-side="right" aria-label="Primary navigation">
      <div class="y2-sheet-header"><h2 class="y2-overline">Menu</h2></div>
      <nav class="y2-site-header-nav" aria-label="Primary">
        <a href="/posts">Posts</a>
        <a href="/about">About</a>
      </nav>
    </dialog>`,
  play: async ({ canvasElement }) => {
    const dialog = canvasElement.querySelector('#mobile-nav') as HTMLDialogElement
    const sheet = createSheet(dialog)
    const trigger = canvasElement.querySelector('button[commandfor="mobile-nav"]') as HTMLButtonElement
    trigger.click()
    await expect(dialog.open).toBe(true)
    sheet.destroy()
  },
}

export const Palettes: Story = {
  render: () => `
    <header class="y2-site-header">
      <a class="y2-site-header-brand" href="/">Site title</a>
      <nav class="y2-site-header-nav" aria-label="Primary">
        <a href="/posts" aria-current="page">Posts</a>
        <a href="/about">About</a>
      </nav>
      <div class="y2-site-header-actions">
        <a class="y2-button" href="/account">Account</a>
      </div>
    </header>`,
  play: async ({ canvasElement, step }) => {
    const header = canvasElement.querySelector('.y2-site-header') as HTMLElement
    await step('one header in every palette', async () => {
      await inEachTheme(header, async (copy, theme) => {
        const look = getComputedStyle(copy)
        await expect(look.backgroundColor, theme).toBe(resolve(copy, 'background-color', 'var(--y2-color-surface)'))
        await expect(look.borderBottomWidth, theme).toBe('2px')
      })
    })
  },
}