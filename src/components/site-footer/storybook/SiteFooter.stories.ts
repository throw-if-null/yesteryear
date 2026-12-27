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
  title: 'Components/SiteFooter',
} satisfies Meta

export default meta
type Story = StoryObj

export const Compact: Story = {
  render: () => `
    <footer class="y2-site-footer" data-y2-variant="compact">
      <div class="y2-site-footer-brand">© 2026 Yesteryear</div>
      <nav class="y2-site-footer-links" aria-label="Footer">
        <a href="#about">About</a>
        <a href="#docs">Docs</a>
        <a href="#contact">Contact</a>
      </nav>
      <div class="y2-site-footer-slot">
        <a class="y2-button" href="#signup">Subscribe</a>
      </div>
    </footer>`,
  play: async ({ canvasElement }) => {
    const footer = canvasElement.querySelector('.y2-site-footer') as HTMLElement
    await expect(getComputedStyle(footer).display).toBe('flex')
    await expect(getComputedStyle(footer).flexWrap).toBe('wrap')
  },
}

export const MultiColumn: Story = {
  render: () => `
    <footer class="y2-site-footer">
      <div class="y2-site-footer-brand">Yesteryear © 2026</div>
      <div class="y2-site-footer-columns">
        <nav class="y2-site-footer-column" aria-labelledby="col-product">
          <h2 id="col-product">Product</h2>
          <ul class="y2-site-footer-links">
            <li><a href="#features">Features</a></li>
            <li><a href="#pricing">Pricing</a></li>
            <li><a href="#changelog">Changelog</a></li>
          </ul>
        </nav>
        <nav class="y2-site-footer-column" aria-labelledby="col-resources">
          <h2 id="col-resources">Resources</h2>
          <ul class="y2-site-footer-links">
            <li><a href="#docs">Docs</a></li>
            <li><a href="#guides">Guides</a></li>
          </ul>
        </nav>
        <nav class="y2-site-footer-column" aria-labelledby="col-company">
          <h2 id="col-company">Company</h2>
          <ul class="y2-site-footer-links">
            <li><a href="#about">About</a></li>
            <li><a href="#careers">Careers</a></li>
          </ul>
        </nav>
      </div>
      <div class="y2-site-footer-slot">
        <a class="y2-button" href="#newsletter">Newsletter</a>
      </div>
    </footer>`,
  play: async ({ canvasElement }) => {
    const columns = canvasElement.querySelector('.y2-site-footer-columns') as HTMLElement
    await expect(getComputedStyle(columns).display).toBe('grid')
    const navs = canvasElement.querySelectorAll('nav[aria-labelledby]')
    await expect(navs.length).toBe(3)
  },
}

export const NewsletterSlot: Story = {
  render: () => `
    <footer class="y2-site-footer">
      <div class="y2-site-footer-brand">Yesteryear © 2026</div>
      <div class="y2-site-footer-columns">
        <nav class="y2-site-footer-column" aria-labelledby="col-links">
          <h2 id="col-links">Links</h2>
          <ul class="y2-site-footer-links">
            <li><a href="#docs">Docs</a></li>
          </ul>
        </nav>
      </div>
      <div class="y2-site-footer-slot">
        <form aria-label="Newsletter">
          <input class="y2-input" type="email" aria-label="Email" placeholder="you@example.com">
          <button type="submit" class="y2-button" data-y2-variant="primary">Subscribe</button>
        </form>
      </div>
    </footer>`,
  play: async ({ canvasElement }) => {
    const slot = canvasElement.querySelector('.y2-site-footer-slot') as HTMLElement
    await expect(getComputedStyle(slot).display).toBe('flex')
    await expect(getComputedStyle(slot).flexWrap).toBe('wrap')
  },
}

export const LongLinks: Story = {
  render: () => `
    <div style="width: 320px">
      <footer class="y2-site-footer">
        <div class="y2-site-footer-brand">Yesteryear © 2026</div>
        <div class="y2-site-footer-columns">
          <nav class="y2-site-footer-column" aria-labelledby="col-long">
            <h2 id="col-long">A very long navigation group heading that should wrap</h2>
            <ul class="y2-site-footer-links">
              <li><a href="#a">Thisisaverylongunbrokenlinknamethatmustwrapwithoutoverflowingthecontainer</a></li>
              <li><a href="#b">Another extremely long link name with no spaces that keeps going and going</a></li>
            </ul>
          </nav>
        </div>
      </footer>
    </div>`,
  play: async ({ canvasElement }) => {
    const footer = canvasElement.querySelector('.y2-site-footer') as HTMLElement
    await expect(footer.scrollWidth).toBeLessThanOrEqual(footer.clientWidth)
    const link = canvasElement.querySelector('.y2-site-footer-links a') as HTMLElement
    await expect(getComputedStyle(link).overflowWrap).toBe('anywhere')
  },
}

export const AllPalettes: Story = {
  render: () => `
    <footer class="y2-site-footer" data-y2-variant="compact">
      <div class="y2-site-footer-brand">Yesteryear © 2026</div>
      <nav class="y2-site-footer-links" aria-label="Footer">
        <a href="#docs">Docs</a>
      </nav>
    </footer>`,
  play: async ({ canvasElement, step }) => {
    const footer = canvasElement.querySelector('.y2-site-footer') as HTMLElement
    await step('one variant in every palette', async () => {
      await inEachTheme(footer, async (copy, theme) => {
        const look = getComputedStyle(copy)
        await expect(look.backgroundColor, theme).toBe(resolve(copy, 'background-color', 'var(--y2-color-surface)'))
        await expect(look.color, theme).toBe(resolve(copy, 'color', 'var(--y2-color-text)'))
      })
    })
  },
}