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

const meta = {
  title: 'Components/Spinner',
} satisfies Meta

export default meta
type Story = StoryObj

export const Standalone: Story = {
  render: () => `<span class="y2-spinner" role="status" aria-label="Loading"></span>`,
  play: async ({ canvas }) => {
    const spinner = canvas.getByRole('status', { name: 'Loading' })
    await expect(spinner).not.toBeNull()
    const el = spinner as unknown as HTMLElement
    const style = getComputedStyle(el)
    await expect(style.display).toBe('inline-block')
    await expect(style.flexShrink).toBe('0')
    await expect(style.verticalAlign).toBe('middle')
    await expect(style.width).toBe('16px')
    await expect(style.height).toBe('16px')
    await expect(style.borderRadius).toBe('50%')
    await expect(style.animationName).toBe('y2-__spinner-rotate')
    await expect(style.animationDuration).toBe('1s')
    await expect(style.borderBlockStartColor).toBe(style.color)
    await expect(style.borderInlineEndColor).toBe(style.color)
    await expect(style.borderBottomColor).toBe('rgba(0, 0, 0, 0)')
    await expect(style.borderInlineStartColor).toBe('rgba(0, 0, 0, 0)')
  },
}

export const AdjacentText: Story = {
  render: () => `
    <span class="y2-spinner" aria-hidden="true"></span>
    <span class="y2-text">Loading…</span>`,
  play: async ({ canvas, canvasElement }) => {
    const spinner = canvasElement.querySelector('.y2-spinner') as HTMLElement
    await expect(spinner).toHaveAttribute('aria-hidden', 'true')
    await expect(canvas.queryByRole('status')).toBeNull()
    await expect(canvas.queryByRole('img')).toBeNull()
    const text = canvas.getByText('Loading…')
    await expect(text).not.toBeNull()
  },
}

export const Sizes: Story = {
  render: () => `
    <div style="display: flex; gap: 16px; align-items: center">
      <span class="y2-spinner" aria-hidden="true"></span>
      <span style="--y2-icon-size: 1.5rem"><span class="y2-spinner" aria-hidden="true"></span></span>
      <span class="y2-spinner" aria-hidden="true" style="--y2-icon-size: 0.75rem"></span>
    </div>`,
  play: async ({ canvasElement }) => {
    const spinners = Array.from(canvasElement.querySelectorAll('.y2-spinner')) as HTMLElement[]
    await expect(getComputedStyle(spinners[0]).width).toBe('16px')
    await expect(getComputedStyle(spinners[0]).height).toBe('16px')
    await expect(getComputedStyle(spinners[1]).width).toBe('24px')
    await expect(getComputedStyle(spinners[1]).height).toBe('24px')
    await expect(getComputedStyle(spinners[2]).width).toBe('12px')
    await expect(getComputedStyle(spinners[2]).height).toBe('12px')
    for (const s of spinners) {
      const st = getComputedStyle(s)
      await expect(st.borderRadius).toBe('50%')
      await expect(st.animationName).toBe('y2-__spinner-rotate')
      await expect(st.animationDuration).toBe('1s')
      await expect(st.borderBlockStartColor).toBe(st.color)
      await expect(st.borderInlineEndColor).toBe(st.color)
      await expect(st.borderBottomColor).toBe('rgba(0, 0, 0, 0)')
      await expect(st.borderInlineStartColor).toBe('rgba(0, 0, 0, 0)')
    }
  },
}

export const InButton: Story = {
  render: () => `
    <div style="display: flex; gap: 8px; align-items: center">
      <button type="button" class="y2-button" data-y2-variant="primary">
        <span class="y2-spinner" aria-hidden="true"></span>
        Saving…
      </button>
      <button type="button" class="y2-button" data-y2-variant="primary" data-y2-size="icon" aria-label="Loading">
        <span class="y2-spinner" aria-hidden="true"></span>
      </button>
    </div>`,
  play: async ({ canvas }) => {
    const textButton = canvas.getByRole('button', { name: 'Saving…' })
    await expect(textButton).not.toBeNull()
    const iconButton = canvas.getByRole('button', { name: 'Loading' })
    await expect(iconButton).not.toBeNull()
    const spinner = textButton.querySelector('.y2-spinner') as HTMLElement
    await expect(spinner).toHaveAttribute('aria-hidden', 'true')
    await expect(canvas.queryByRole('status')).toBeNull()
    const computedSpinnerColor = getComputedStyle(spinner).color
    const computedButtonColor = getComputedStyle(textButton).color
    await expect(computedSpinnerColor).toBe(computedButtonColor)
    const borderStart = getComputedStyle(spinner).borderBlockStartColor
    await expect(borderStart).toBe(computedSpinnerColor)
    await expect(getComputedStyle(spinner).borderInlineEndColor).toBe(computedSpinnerColor)
    await expect(getComputedStyle(spinner).borderBottomColor).toBe('rgba(0, 0, 0, 0)')
    const iconSpinner = iconButton.querySelector('.y2-spinner') as HTMLElement
    await expect(getComputedStyle(iconSpinner).color).toBe(getComputedStyle(iconButton).color)
  },
}

export const EachPalette: Story = {
  render: () => `<span class="y2-spinner" aria-hidden="true"></span>`,
  play: async ({ canvasElement }) => {
    const spinner = canvasElement.querySelector('.y2-spinner') as HTMLElement
    await inEachTheme(spinner, async (copy, theme) => {
      const style = getComputedStyle(copy)
      await expect(style.borderBlockStartColor, theme).toBe(style.color)
      await expect(style.borderRadius, theme).toBe('50%')
      await expect(style.animationName, theme).toBe('y2-__spinner-rotate')
    })
  },
}