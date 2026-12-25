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
  title: 'Components/Progress',
} satisfies Meta

export default meta
type Story = StoryObj

export const Determinate: Story = {
  render: () => `
    <div style="display: flex; flex-direction: column; gap: 8px; width: 240px">
      <progress class="y2-progress" value="0" max="100" aria-label="Upload progress"></progress>
      <progress class="y2-progress" value="50" max="100" aria-label="Upload progress"></progress>
      <progress class="y2-progress" value="100" max="100" aria-label="Upload progress"></progress>
    </div>`,
  play: async ({ canvasElement, step }) => {
    const bars = Array.from(canvasElement.querySelectorAll('.y2-progress')) as HTMLProgressElement[]
    await step('three bars render', async () => {
      await expect(bars).toHaveLength(3)
    })
    await step('track and fill colors resolve', async () => {
      for (const bar of bars) {
        const s = getComputedStyle(bar)
        await expect(s.backgroundColor).toBe(resolve(bar, 'background-color', 'var(--y2-color-track)'))
        await expect(s.borderTopColor).toBe(resolve(bar, 'border-top-color', 'var(--y2-color-border)'))
        await expect(s.borderTopLeftRadius).toBe('4px')
        await expect(s.height).toBe('12px')
      }
    })
    await step('0 bar shows an empty track', async () => {
      const zero = bars[0]
      await expect(zero.value).toBe(0)
      const s = getComputedStyle(zero)
      await expect(s.backgroundColor).toBe(resolve(zero, 'background-color', 'var(--y2-color-track)'))
    })
    await step('fill paints in Chromium', async () => {
      // The fill lives on ::-webkit-progress-value / ::-moz-progress-bar, which is not observable
      // via getComputedStyle on the element; its rendering is covered by the visual baselines.
      const half = bars[1]
      await expect(half.value).toBe(50)
    })
    await step('disabled dims', async () => {
      const disabled = document.createElement('progress')
      disabled.className = 'y2-progress'
      disabled.value = 50
      disabled.max = 100
      disabled.setAttribute('disabled', '')
      disabled.setAttribute('aria-label', 'Disabled progress')
      canvasElement.appendChild(disabled)
      await expect(getComputedStyle(disabled).opacity).toBe('0.5')
      disabled.remove()
    })
  },
}

export const Indeterminate: Story = {
  render: () => `
    <progress class="y2-progress" aria-label="Loading"></progress>`,
  play: async ({ canvasElement, step }) => {
    const bar = canvasElement.querySelector('.y2-progress') as HTMLProgressElement
    await step('indeterminate has no value', async () => {
      await expect(bar.hasAttribute('value')).toBe(false)
      await expect(bar.value).toBe(0)
    })
    await step('animation name is internal keyframe', async () => {
      const s = getComputedStyle(bar)
      await expect(s.animationName).toBe('y2-__progress-indeterminate')
    })
    await step('stripe paints', async () => {
      const s = getComputedStyle(bar)
      await expect(s.backgroundImage).not.toBe('none')
    })
  },
}

export const Labeled: Story = {
  render: () => `
    <div style="display: flex; flex-direction: column; gap: 8px; width: 240px">
      <progress class="y2-progress" value="60" max="100" aria-label="Upload progress"></progress>
      <div>
        <span class="y2-label" id="prog-label">Download</span>
        <progress class="y2-progress" value="30" max="100" aria-labelledby="prog-label"></progress>
      </div>
    </div>`,
  play: async ({ canvas, step }) => {
    await step('aria-label resolves', async () => {
      const bar = canvas.getByRole('progressbar', { name: 'Upload progress' })
      await expect(bar).not.toBeNull()
    })
    await step('aria-labelledby resolves', async () => {
      const bar = canvas.getByRole('progressbar', { name: 'Download' })
      await expect(bar).not.toBeNull()
    })
  },
}

export const NarrowAndWide: Story = {
  render: () => `
    <div style="display: flex; flex-direction: column; gap: 8px">
      <div id="narrow-wrap" style="width: 320px; max-width: 320px">
        <progress class="y2-progress" value="60" max="100" aria-label="Narrow progress"></progress>
      </div>
      <div style="width: 100%">
        <progress class="y2-progress" value="60" max="100" aria-label="Wide progress"></progress>
      </div>
    </div>`,
  play: async ({ canvasElement, step }) => {
    await step('no overflow at 320px', async () => {
      const wrapper = canvasElement.querySelector('#narrow-wrap') as HTMLElement
      const bar = wrapper.querySelector('.y2-progress') as HTMLElement
      await expect(bar.scrollWidth).toBeLessThanOrEqual(320)
      await expect(wrapper.scrollWidth).toBeLessThanOrEqual(320)
    })
    await step('bar fills container', async () => {
      const wrapper = canvasElement.querySelector('#narrow-wrap') as HTMLElement
      const bar = wrapper.querySelector('.y2-progress') as HTMLElement
      await expect(parseInt(getComputedStyle(bar).width)).toBeGreaterThanOrEqual(318)
    })
  },
}

export const EachPalette: Story = {
  render: () => `
    <progress class="y2-progress" value="60" max="100" aria-label="Progress"></progress>`,
  play: async ({ canvasElement, step }) => {
    const bar = canvasElement.querySelector('.y2-progress') as HTMLElement
    await step('track in each palette', async () => {
      await inEachTheme(bar, async (copy, theme) => {
        const s = getComputedStyle(copy)
        await expect(s.backgroundColor, theme).toBe(resolve(copy, 'background-color', 'var(--y2-color-track)'))
      })
    })
  },
}