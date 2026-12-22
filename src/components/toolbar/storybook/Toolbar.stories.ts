import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, userEvent } from 'storybook/test'
import { createToolbar, createToggle, createTooltip, createTooltipGroup, type ToolbarHandle, type ToggleHandle, type TooltipHandle } from '../../../index.js'

const PIN = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" />
  <circle cx="12" cy="10" r="2.5" />
</svg>`
const PENCIL = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <path d="M4 20h4L19 9l-4-4L4 16v4z" />
</svg>`

// The controllers a story creates, owned by the mount that created them. A Docs page mounts
// several stories at once, so the cleanup of one mount must not destroy another's: the handles
// are keyed by the mount's canvas element, and the cleanup that beforeEach returns runs on unmount.
const owned = new WeakMap<Element, { destroy(): void }[]>()

function own<T extends { destroy(): void }>(mount: Element, handle: T): T {
  owned.set(mount, [...(owned.get(mount) ?? []), handle])
  return handle
}

// Destroys every controller of one mount. beforeEach returns it as the story's cleanup, and a
// play function can run it to check what unmount does.
function destroyOwned(mount: Element): void {
  for (const handle of owned.get(mount) ?? []) handle.destroy()
  owned.delete(mount)
}

function enhanceToolbar(mount: Element, root: HTMLElement): ToolbarHandle {
  return own(mount, createToolbar(root))
}
function enhanceToggle(mount: Element, button: HTMLElement): ToggleHandle {
  return own(mount, createToggle(button as HTMLButtonElement))
}
function enhanceTooltip(mount: Element, button: HTMLElement, options?: Parameters<typeof createTooltip>[1]): TooltipHandle {
  return own(mount, createTooltip(button as HTMLButtonElement, options))
}

function mapTools(orientation: 'horizontal' | 'vertical' = 'horizontal'): string {
  return `
    <div style="padding: 16px">
      <div role="toolbar" class="y2-chrome y2-toolbar" aria-label="Map tools" aria-orientation="${orientation}">
        <button type="button" class="y2-button y2-toggle" data-y2-variant="ghost" data-y2-size="icon" aria-label="Place pin" aria-pressed="false" aria-describedby="place-pin-tip">${PIN}</button>
        <button type="button" class="y2-button y2-toggle" data-y2-variant="ghost" data-y2-size="icon" aria-label="Draw area" aria-pressed="false" aria-describedby="draw-area-tip">${PENCIL}</button>
      </div>
    </div>
    <div id="place-pin-tip" popover="manual" class="y2-tooltip" role="tooltip">Place pin (P)</div>
    <div id="draw-area-tip" popover="manual" class="y2-tooltip" role="tooltip">Draw area (D)</div>`
}

function zoomTools(): string {
  return `
    <div style="display: grid; gap: 8px; justify-items: start; padding: 16px">
      <div role="toolbar" class="y2-chrome y2-toolbar" aria-label="Zoom" aria-orientation="horizontal">
        <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="sm">Zoom in</button>
        <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="sm" aria-disabled="true">Zoom out</button>
        <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="sm">Reset</button>
      </div>
      <output id="zoom-count">0</output>
    </div>`
}

function editTools(): string {
  return `
    <div style="display: grid; gap: 8px; justify-items: start; padding: 16px">
      <div role="toolbar" class="y2-chrome y2-toolbar" aria-label="Edit" aria-orientation="horizontal">
        <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="sm" disabled>Paste</button>
        <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="sm">Cut</button>
        <button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="sm">Clear</button>
      </div>
    </div>`
}

const meta = {
  title: 'Components/Toolbar',
  beforeEach: ({ canvasElement }) => () => destroyOwned(canvasElement),
} satisfies Meta

export default meta
type Story = StoryObj

export const Horizontal: Story = {
  render: () => mapTools('horizontal'),
}

export const Vertical: Story = {
  render: () => mapTools('vertical'),
  play: async ({ canvas, context, step }) => {
    const toolbar = canvas.getByRole('toolbar', { name: 'Map tools' })
    const pin = canvas.getByRole('button', { name: 'Place pin' })
    const draw = canvas.getByRole('button', { name: 'Draw area' })
    enhanceToolbar(context.canvasElement, toolbar)
    await step('vertical: ArrowDown and ArrowUp move focus', async () => {
      pin.focus()
      await userEvent.keyboard('{ArrowDown}')
      await expect(draw).toHaveFocus()
      await userEvent.keyboard('{ArrowUp}')
      await expect(pin).toHaveFocus()
    })
  },
}

export const ArrowKeysTogglesAndTooltips: Story = {
  render: () => mapTools('horizontal'),
  play: async ({ canvas, context, step }) => {
    const toolbar = canvas.getByRole('toolbar', { name: 'Map tools' })
    const pin = canvas.getByRole('button', { name: 'Place pin' })
    const draw = canvas.getByRole('button', { name: 'Draw area' })
    enhanceToolbar(context.canvasElement, toolbar)
    for (const button of [pin, draw]) enhanceToggle(context.canvasElement, button)

    await step('toolbar-named: a toolbar named "Map tools" with the documented orientation', async () => {
      await expect(toolbar).toHaveAttribute('aria-label', 'Map tools')
      await expect(toolbar).toHaveAttribute('aria-orientation', 'horizontal')
      await expect(toolbar).toHaveAttribute('role', 'toolbar')
    })

    await step('arrow-focus: ArrowRight moves focus to Draw area', async () => {
      pin.focus()
      await userEvent.keyboard('{ArrowRight}')
      await expect(draw).toHaveFocus()
    })

    await step('composed-state: clicking Place pin presses it and leaves Draw area unpressed', async () => {
      await userEvent.click(pin)
      await expect(pin).toHaveAttribute('aria-pressed', 'true')
      await expect(draw).toHaveAttribute('aria-pressed', 'false')
    })
  },
}

export const ComposedTooltip: Story = {
  render: () => mapTools('horizontal'),
  play: async ({ canvas, context, step }) => {
    const toolbar = canvas.getByRole('toolbar', { name: 'Map tools' })
    const pin = canvas.getByRole('button', { name: 'Place pin' })
    const draw = canvas.getByRole('button', { name: 'Draw area' })
    enhanceToolbar(context.canvasElement, toolbar)
    for (const button of [pin, draw]) enhanceToggle(context.canvasElement, button)
    const group = createTooltipGroup({ delay: 0 })
    enhanceTooltip(context.canvasElement, pin, { group })
    enhanceTooltip(context.canvasElement, draw, { group })

    await step('composed-tooltip: hovering Draw area shows "Draw area (D)"', async () => {
      await userEvent.hover(draw)
      await new Promise(resolve => setTimeout(resolve, 200))
      const tooltip = document.getElementById('draw-area-tip')!
      await expect(tooltip.matches(':popover-open')).toBe(true)
      await expect(tooltip).toHaveTextContent('Draw area (D)')
    })
  },
}

export const DisabledItem: Story = {
  render: () => zoomTools(),
  play: async ({ canvas, context, step }) => {
    const toolbar = canvas.getByRole('toolbar', { name: 'Zoom' })
    const zoomIn = canvas.getByRole('button', { name: 'Zoom in' })
    const zoomOut = canvas.getByRole('button', { name: 'Zoom out' })
    enhanceToolbar(context.canvasElement, toolbar)

    // Count clicks on the disabled item.
    const counter = document.getElementById('zoom-count')!
    zoomOut.addEventListener('click', () => { counter.textContent = String(Number(counter.textContent) + 1) })

    await step('disabled-focusable: arrow keys reach the disabled item, and activating it does nothing', async () => {
      zoomIn.focus()
      await userEvent.keyboard('{ArrowRight}')
      await expect(zoomOut).toHaveFocus()
      await expect(zoomOut).toHaveAttribute('aria-disabled', 'true')
      await userEvent.keyboard('{Enter}')
      await expect(counter).toHaveTextContent('0')
    })
  },
}

export const NativeDisabledItem: Story = {
  render: () => editTools(),
  play: async ({ canvas, context, step }) => {
    const toolbar = canvas.getByRole('toolbar', { name: 'Edit' })
    const paste = canvas.getByRole('button', { name: 'Paste' })
    const cut = canvas.getByRole('button', { name: 'Cut' })
    const clear = canvas.getByRole('button', { name: 'Clear' })
    enhanceToolbar(context.canvasElement, toolbar)

    await step('native-disabled-navigation: the roving focus skips the native disabled item', async () => {
      // The tab stop is the first item the native disabled attribute does not bar.
      await expect(cut).toHaveAttribute('tabindex', '0')
      await expect(paste).toHaveAttribute('tabindex', '-1')
      cut.focus()
      await expect(cut).toHaveFocus()
      // Backward wraps over the disabled item; Home and End skip it too.
      await userEvent.keyboard('{ArrowLeft}')
      await expect(clear).toHaveFocus()
      await userEvent.keyboard('{Home}')
      await expect(cut).toHaveFocus()
      await userEvent.keyboard('{End}')
      await expect(clear).toHaveFocus()
    })
  },
}