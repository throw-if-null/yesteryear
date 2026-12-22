import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, fn, userEvent } from 'storybook/test'

// The close button of the title bar. Its SVG is the close glyph that every window-like surface
// shares, documented in .storybook-native/Window.mdx.
const closeGlyph = `<svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="square">
  <path d="M4 4l8 8M12 4l-8 8"></path>
</svg>`

const closeButton = `<button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="icon-sm" aria-label="Close">
  ${closeGlyph}
</button>`

// The legacy Window as native markup: the DOM capture in
// docs/migration/dom-baseline/components-window.html without what React and Base UI add.
const windowMarkup = (titleId: string, body: string, titlebar = '') => `
  <section class="y2-chrome y2-window" aria-labelledby="${titleId}" style="width: 320px">
    <div class="y2-chrome-titlebar">
      <span class="y2-chrome-title" id="${titleId}">Copy</span>
      ${titlebar}
    </div>
    <div class="y2-window-body">${body}</div>
  </section>`

const meta = {
  title: 'Components/Window',
} satisfies Meta

export default meta
type Story = StoryObj

export const Default: Story = {
  render: () => windowMarkup('copy-title', '<p style="margin: 0">Copying 3 files…</p>'),
  play: async ({ canvas, step }) => {
    await step('window-named: a section labelled by its title is a region named "Copy"', async () => {
      await expect(canvas.getByRole('region', { name: 'Copy' })).toBeInTheDocument()
    })
  },
}

export const Closable: Story = {
  render: () =>
    windowMarkup(
      'copy-title',
      '<button type="button" class="y2-button" data-y2-variant="primary">Ok</button>',
      closeButton,
    ),
  play: async ({ canvas, step }) => {
    const title = canvas.getByText('Copy')
    const close = canvas.getByRole('button', { name: 'Close' })

    await step('window-close-action: the close button has the color of the title', async () => {
      await expect(getComputedStyle(close).color).toBe(getComputedStyle(title).color)
    })

    // The close action is the consumer's: a click listener, as any consumer script adds one.
    const onClose = fn()
    close.addEventListener('click', onClose)
    await step('window-close-action: a click runs the close listener once', async () => {
      await userEvent.click(close)
      await expect(onClose).toHaveBeenCalledOnce()
    })

    await step('close-glyph-documented: the close SVG is the documented glyph, hidden from assistive technology', async () => {
      const svg = close.querySelector('svg')!
      await expect(svg).toHaveAttribute('aria-hidden', 'true')
      await expect(svg.querySelector('path')).toHaveAttribute('d', 'M4 4l8 8M12 4l-8 8')
    })
  },
}
