import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, userEvent } from 'storybook/test'

const meta = {
  title: 'Components/ScrollArea',
} satisfies Meta

export default meta
type Story = StoryObj

// The long list of the legacy stories. The consumer writes the bounded size and tabindex="0",
// which the browser needs to make the scrollable region keyboard-reachable.
const items = (count: number) => `
      <ul style="margin: 0; padding: 0 16px">
${Array.from({ length: count }, (_, i) => `        <li>Item ${i + 1}</li>`).join('\n')}
      </ul>`

// The legacy story's LongList as native markup: one scroll element, no viewport, scrollbar or
// thumb (D-18).
export const LongList: Story = {
  render: () => `
    <div class="y2-scroll-area" tabindex="0" style="height: 160px; width: 240px">
${items(30)}
    </div>`,
}

export const BoundedScroll: Story = {
  render: LongList.render,
  play: async ({ canvas, step }) => {
    const area = canvas.getByText('Item 1').closest('.y2-scroll-area')!

    await step('bounded-scroll: the content is taller than the bounded element and scrolls inside it', async () => {
      await expect(area.scrollHeight).toBeGreaterThan(area.clientHeight)
      await expect(getComputedStyle(area).overflow).toBe('auto')
    })

    await step('bounded-scroll: scrolling the element moves its content and not the page', async () => {
      // Emulated input cannot scroll, so the play function scrolls the element the way a
      // consumer's script does; scroll-area.test.mjs checks the same with a trusted wheel.
      area.scrollTop = 100
      await expect(area.scrollTop).toBe(100)
      await expect(window.scrollY).toBe(0)
      area.scrollTop = 0
    })

    await step('bounded-scroll: overscroll does not chain to the page', async () => {
      await expect(getComputedStyle(area).overscrollBehavior).toBe('contain')
    })
  },
}

export const KeyboardScroll: Story = {
  render: () => `
    <div style="display: grid; gap: 8px; justify-items: start">
      <button type="button" class="y2-button" data-y2-variant="secondary">Before</button>
      <div class="y2-scroll-area" tabindex="0" style="height: 160px; width: 240px">
${items(30)}
      </div>
    </div>`,
  play: async ({ canvas, step }) => {
    const area = canvas.getByText('Item 1').closest('.y2-scroll-area')!

    await step('keyboard-scroll: Tab reaches the scroll area', async () => {
      await userEvent.tab()
      await expect(canvas.getByRole('button', { name: 'Before' })).toHaveFocus()
      await userEvent.tab()
      await expect(area).toHaveFocus()
    })

    await step('keyboard-scroll: the focus ring shows while the scroll area has keyboard focus', async () => {
      const style = getComputedStyle(area)
      await expect(style.outlineStyle).toBe('solid')
      await expect(style.outlineWidth).toBe('2px')
      await expect(style.outlineOffset).toBe('-2px')
      await expect(area.matches(':focus-visible')).toBe(true)
    })
  },
}

export const ScrollbarApproved: Story = {
  render: LongList.render,
  play: async ({ canvas, step }) => {
    const area = canvas.getByText('Item 1').closest('.y2-scroll-area')!

    await step('scrollbar-approved: the browser draws a thin scrollbar with the thumb in the border color', async () => {
      const style = getComputedStyle(area)
      await expect(style.scrollbarWidth).toBe('thin')
      // The thumb takes --y2-color-border, the token the legacy thumb's background uses; the
      // track is transparent, as the legacy scrollbar has none.
      const probe = document.body.appendChild(document.createElement('span'))
      probe.style.color = 'var(--y2-color-border)'
      const border = getComputedStyle(probe).color
      probe.remove()
      await expect(style.scrollbarColor).toBe(`${border} rgba(0, 0, 0, 0)`)
    })
  },
}
