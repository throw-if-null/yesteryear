import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect } from 'storybook/test'
import { retroPalettes } from '../../../index.js'

// The attributes of the three retro palettes.
const themes = retroPalettes.map(palette => ({ theme: 'retro', palette }))

// The computed value of `property` for `value`, such as a token, in the theme of `element`.
function resolve(element: HTMLElement, property: string, value: string): string {
  const probe = document.createElement('span')
  probe.style.setProperty(property, value)
  element.after(probe)
  const resolved = getComputedStyle(probe).getPropertyValue(property)
  probe.remove()
  return resolved
}

// Runs `check` on a copy of `element` in each theme, inside a scope with the theme's attributes.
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

const infoIcon = line('M12 8V12M12 16H12.01M21 12A9 9 0 1 1 3 12A9 9 0 0 1 21 12')
const successIcon = line('M5 12.5L9.5 17 19 7.5')
const warningIcon = line('M12 8V13M12 17H12.01M21 12A9 9 0 1 1 3 12A9 9 0 0 1 21 12')
const dangerIcon = line('M6 6L18 18M18 6L6 18')

const meta = {
  title: 'Components/Alert',
} satisfies Meta

export default meta
type Story = StoryObj

export const Info: Story = {
  render: () => `
    <div style="display: flex; gap: 8px; flex-wrap: wrap">
      <div class="y2-alert" role="status">
        <div>
          <p class="y2-alert-title">Draft saved</p>
          <p class="y2-alert-description">Your changes are kept locally until you publish.</p>
        </div>
      </div>
      <div class="y2-alert" data-y2-variant="info" role="status">
        <div>
          <p class="y2-alert-title">Draft saved</p>
          <p class="y2-alert-description">Your changes are kept locally until you publish.</p>
        </div>
      </div>
    </div>`,
  play: async ({ canvas }) => {
    const alerts = canvas.getAllByRole('status')
    const defined = [
      'background-color', 'color', 'border-top-width', 'border-top-style', 'border-top-color',
      'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'border-radius',
    ]
    const [bare, explicit] = alerts.slice(0, 2).map(alert => getComputedStyle(alert))
    const differences = defined.filter(property => bare.getPropertyValue(property) !== explicit.getPropertyValue(property))
    await expect(differences).toEqual([])
  },
}

export const Success: Story = {
  render: () => `
    <div class="y2-alert" data-y2-variant="success" role="status">
      <span class="y2-alert-icon" aria-hidden="true">${successIcon}</span>
      <div>
        <p class="y2-alert-title">Changes published</p>
        <p class="y2-alert-description">Your draft is now live.</p>
      </div>
    </div>`,
}

export const Warning: Story = {
  render: () => `
    <div class="y2-alert" data-y2-variant="warning" role="status">
      <span class="y2-alert-icon" aria-hidden="true">${warningIcon}</span>
      <div>
        <p class="y2-alert-title">Unsaved changes</p>
        <p class="y2-alert-description">You have edits that are not yet published.</p>
      </div>
    </div>`,
}

export const Danger: Story = {
  render: () => `
    <div class="y2-alert" data-y2-variant="danger" role="alert">
      <span class="y2-alert-icon" aria-hidden="true">${dangerIcon}</span>
      <div>
        <p class="y2-alert-title">Could not save</p>
        <p class="y2-alert-description">Check your connection and try again.</p>
      </div>
    </div>`,
}

export const WithoutIcon: Story = {
  render: () => `
    <div class="y2-alert" role="status">
      <div>
        <p class="y2-alert-title">Draft saved</p>
        <p class="y2-alert-description">Your changes are kept locally until you publish.</p>
      </div>
    </div>`,
}

export const Actions: Story = {
  render: () => `
    <div class="y2-alert" role="status">
      <div>
        <p class="y2-alert-title">Session expired</p>
        <p class="y2-alert-description">Sign in again to continue.</p>
        <div style="display: flex; gap: 8px; margin-top: 8px">
          <button type="button" class="y2-button" data-y2-variant="secondary">Sign in</button>
          <a class="y2-button" href="#dismiss">Dismiss</a>
        </div>
      </div>
    </div>`,
  play: async ({ canvas }) => {
    const link = canvas.getByRole('link', { name: 'Dismiss' })
    await expect(getComputedStyle(link).textDecorationLine).toBe('none')
  },
}

export const LongText: Story = {
  render: () => `
    <div style="width: 320px">
      <div class="y2-alert" role="status">
        <span class="y2-alert-icon" aria-hidden="true">${infoIcon}</span>
        <div>
          <p class="y2-alert-title">Draft saved</p>
          <p class="y2-alert-description">Thisisaverylongunbrokenwordthatmustwrapwithoutoverflowingthecontaineranditkeepsgoingandgoingandgoing.</p>
        </div>
      </div>
    </div>`,
  play: async ({ canvasElement }) => {
    const alert = canvasElement.querySelector('.y2-alert') as HTMLElement
    await expect(alert.scrollWidth).toBeLessThanOrEqual(alert.clientWidth)
  },
}

export const LiveRegionDemos: Story = {
  render: () => `
    <div style="display: grid; gap: 12px">
      <div class="y2-alert" data-y2-variant="danger" role="alert">
        <span class="y2-alert-icon" aria-hidden="true">${dangerIcon}</span>
        <div>
          <p class="y2-alert-title">Could not save</p>
          <p class="y2-alert-description">Check your connection and try again.</p>
        </div>
      </div>
      <div class="y2-alert" data-y2-variant="info" role="status">
        <span class="y2-alert-icon" aria-hidden="true">${infoIcon}</span>
        <div>
          <p class="y2-alert-title">Draft saved</p>
          <p class="y2-alert-description">Your changes are kept locally until you publish.</p>
        </div>
      </div>
    </div>`,
  play: async ({ canvasElement }) => {
    const danger = canvasElement.querySelector('[data-y2-variant="danger"]') as HTMLElement
    const info = canvasElement.querySelector('[data-y2-variant="info"]') as HTMLElement
    await expect(danger).toHaveAttribute('role', 'alert')
    await expect(info).toHaveAttribute('role', 'status')
  },
}

export const Variants: Story = {
  render: () => `
    <div style="display: grid; gap: 12px">
      <div class="y2-alert" data-y2-variant="info" role="status">
        <span class="y2-alert-icon" aria-hidden="true">${infoIcon}</span>
        <div>
          <p class="y2-alert-title">Info title</p>
          <p class="y2-alert-description">Info description</p>
        </div>
      </div>
      <div class="y2-alert" data-y2-variant="success" role="status">
        <span class="y2-alert-icon" aria-hidden="true">${successIcon}</span>
        <div>
          <p class="y2-alert-title">Success title</p>
          <p class="y2-alert-description">Success description</p>
        </div>
      </div>
      <div class="y2-alert" data-y2-variant="warning" role="status">
        <span class="y2-alert-icon" aria-hidden="true">${warningIcon}</span>
        <div>
          <p class="y2-alert-title">Warning title</p>
          <p class="y2-alert-description">Warning description</p>
        </div>
      </div>
      <div class="y2-alert" data-y2-variant="danger" role="alert">
        <span class="y2-alert-icon" aria-hidden="true">${dangerIcon}</span>
        <div>
          <p class="y2-alert-title">Danger title</p>
          <p class="y2-alert-description">Danger description</p>
        </div>
      </div>
    </div>`,
  play: async ({ canvasElement, step }) => {
    const alerts = Array.from(canvasElement.querySelectorAll('.y2-alert')) as HTMLElement[]
    await step('variant paints resolve to tokens', async () => {
      const pairs = [
        [alerts[0], '--y2-color-surface-raised', '--y2-color-text'],
        [alerts[1], '--y2-color-accent', '--y2-color-accent-text'],
        [alerts[2], '--y2-color-highlight', '--y2-color-highlight-text'],
        [alerts[3], '--y2-color-danger', '--y2-color-danger-text'],
      ] as const
      for (const [el, bg, fg] of pairs) {
        const look = getComputedStyle(el)
        await expect(look.backgroundColor).toBe(resolve(el, 'background-color', `var(${bg})`))
        await expect(look.color).toBe(resolve(el, 'color', `var(${fg})`))
      }
    })
    await step('icon layout', async () => {
      for (const el of alerts) {
        const icon = el.querySelector('.y2-alert-icon') as HTMLElement
        await expect(getComputedStyle(icon).display).toBe('flex')
        await expect(getComputedStyle(icon).flexShrink).toBe('0')
      }
    })
    await step('icon inherits currentColor', async () => {
      for (const el of alerts) {
        const icon = el.querySelector('.y2-alert-icon') as HTMLElement
        await expect(getComputedStyle(icon).color).toBe(getComputedStyle(el).color)
      }
    })
    await step('variant borders', async () => {
      await expect(getComputedStyle(alerts[0]).borderTopWidth).not.toBe('0px')
      for (const el of alerts.slice(1)) {
        await expect(getComputedStyle(el).borderTopWidth).toBe('0px')
      }
    })
    await step('title and description styles', async () => {
      const title = alerts[0].querySelector('.y2-alert-title') as HTMLElement
      const desc = alerts[0].querySelector('.y2-alert-description') as HTMLElement
      const ts = getComputedStyle(title)
      const ds = getComputedStyle(desc)
      await expect(ts.marginTop).toBe('0px')
      await expect(ts.fontSize).toBe('14px')
      await expect(ts.fontWeight).toBe('700')
      await expect(ds.fontSize).toBe('14px')
      await expect(ds.overflowWrap).toBe('break-word')
    })
    await step('one variant in every palette', async () => {
      await inEachTheme(alerts[3], async (copy, theme) => {
        const look = getComputedStyle(copy)
        await expect(look.backgroundColor, theme).toBe(resolve(copy, 'background-color', 'var(--y2-color-danger)'))
        await expect(look.color, theme).toBe(resolve(copy, 'color', 'var(--y2-color-danger-text)'))
      })
    })
  },
}
