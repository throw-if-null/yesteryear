import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, fn, screen, userEvent, waitFor } from 'storybook/test'
import { createDockedPanel, createSelect } from '../../../index.js'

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

// The close button of the title bar. Its SVG is the close glyph that every window-like surface
// shares, documented in .storybook-native/Window.mdx.
const closeGlyph = `<svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="square">
  <path d="M4 4l8 8M12 4l-8 8"></path>
</svg>`

const closeButton = `<button type="button" class="y2-button" data-y2-variant="ghost" data-y2-size="icon-sm" aria-label="Close">
  ${closeGlyph}
</button>`

// The legacy stories' long list, taller than the row: the body scrolls it.
const log = (count: number) =>
  Array.from({ length: count }, (_, i) => `<p class="y2-text">Log entry ${i + 1}</p>`).join('')

// The panel in a 320px high row, next to the content it is docked beside. The consumer sets the
// row's height and the panel's width; the panel takes the row's height.
const layout = (side: 'left' | 'right', body: string, titlebar = '') => `
    <div style="display: flex; flex-direction: ${side === 'right' ? 'row-reverse' : 'row'}; height: 320px">
      <section class="y2-chrome y2-docked-panel" data-y2-side="${side}" aria-labelledby="item-2-title" style="width: 280px">
        <div class="y2-docked-panel-header">
          <span class="y2-chrome-title" id="item-2-title">Item 2</span>
          ${titlebar}
        </div>
        <div class="y2-scroll-area y2-docked-panel-body" tabindex="0">
          <div class="y2-docked-panel-content">${body}</div>
        </div>
      </section>
      <div style="flex: 1; padding: 16px">Map</div>
    </div>`

const meta = {
  title: 'Components/DockedPanel',
  beforeEach: ({ canvasElement }) => () => destroyOwned(canvasElement),
} satisfies Meta

export default meta
type Story = StoryObj

export const Left: Story = {
  render: () => layout('left', log(30)),
  play: async ({ canvas, step }) => {
    const panel = canvas.getByRole('region', { name: 'Item 2' })
    const body = panel.querySelector('.y2-docked-panel-body')!

    await step('fills-parent: the panel is 320 px high in the 320 px row', async () => {
      await expect(panel.getBoundingClientRect().height).toBe(320)
    })

    await step('fills-parent: the taller content scrolls inside the body', async () => {
      await expect(body.scrollHeight).toBeGreaterThan(body.clientHeight)
      await expect(getComputedStyle(body).overflow).toBe('auto')
    })

    await step('sides: the outline is on the inner edge and the parent edge has none', async () => {
      const style = getComputedStyle(panel)
      // The border-width rules use --y2-border-width, so the assertion reads it off the panel.
      await expect(style.borderRightWidth).toBe(style.getPropertyValue('--y2-border-width'))
      await expect(style.borderLeftWidth).toBe('0px')
    })

    await step('sides: it slides in from the left, over twice the duration token', async () => {
      // The probe reads calc(2 * var(--y2-duration)) as a computed duration, so the assertion
      // survives a theme that changes --y2-duration.
      const probe = document.createElement('span')
      probe.style.animationDuration = 'calc(2 * var(--y2-duration))'
      document.body.append(probe)
      const twoDurations = getComputedStyle(probe).animationDuration
      probe.remove()
      const style = getComputedStyle(panel)
      await expect(style.animationName).toBe('y2-__docked-panel-in-left')
      await expect(style.animationDuration).toBe(twoDurations)
    })
  },
}

export const Right: Story = {
  render: () => layout('right', log(30)),
  play: async ({ canvas, step }) => {
    const panel = canvas.getByRole('region', { name: 'Item 2' })

    await step('sides: the outline is on the inner edge and the parent edge has none', async () => {
      const style = getComputedStyle(panel)
      await expect(style.borderLeftWidth).toBe(style.getPropertyValue('--y2-border-width'))
      await expect(style.borderRightWidth).toBe('0px')
    })

    await step('sides: it slides in from the right, over twice the duration token', async () => {
      const probe = document.createElement('span')
      probe.style.animationDuration = 'calc(2 * var(--y2-duration))'
      document.body.append(probe)
      const twoDurations = getComputedStyle(probe).animationDuration
      probe.remove()
      const style = getComputedStyle(panel)
      await expect(style.animationName).toBe('y2-__docked-panel-in-right')
      await expect(style.animationDuration).toBe(twoDurations)
    })
  },
}

function renderClosingPanel(mount: Element, withCloseButton: boolean): HTMLElement {
  const root = document.createElement('div')
  root.innerHTML = layout('left', '<button type="button" class="y2-button" id="inside">Inside</button>', withCloseButton ? closeButton : '')
  const panel = root.querySelector('section')!
  own(mount, createDockedPanel(panel))
  // The consumer's close, as the MDX documents it: the button is consumer-owned markup with the
  // consumer's listener, and the close request is where Escape lands. Both hide the panel, so the
  // story works by hand and not only inside its play assertions.
  panel.addEventListener('y2:docked-panel-close-request', () => { panel.hidden = true })
  panel.querySelector('button[aria-label="Close"]')?.addEventListener('click', () => { panel.hidden = true })
  return root
}

export const ClosesWithButtonAndEscape: Story = {
  render: (_args, context) => renderClosingPanel(context.canvasElement, true),
  play: async ({ canvas, step }) => {
    const title = canvas.getByText('Item 2')
    const close = canvas.getByRole('button', { name: 'Close' })
    const panel = canvas.getByRole('region', { name: 'Item 2' })

    await step('header-colors: the close button has the color of the title', async () => {
      await expect(getComputedStyle(close).color).toBe(getComputedStyle(title).color)
    })

    // The close action is the consumer's: a click listener, as any consumer script adds one.
    const onClose = fn()
    close.addEventListener('click', onClose)
    await step('close-click-once: a click runs the close handler once and hides the panel', async () => {
      await userEvent.click(close)
      await expect(onClose).toHaveBeenCalledOnce()
      await expect(panel.hidden).toBe(true)
      panel.hidden = false
    })

    // The Escape half of the story's name: the controller reports a close request for it, and
    // the consumer's listener is what closes.
    const requests = fn()
    panel.addEventListener('y2:docked-panel-close-request', requests)
    await step('escape-requests-close: Escape inside the panel emits one close request and hides it', async () => {
      close.focus()
      await userEvent.keyboard('{Escape}')
      await expect(requests).toHaveBeenCalledOnce()
      await expect(panel.hidden).toBe(true)
    })
  },
}

const selectMarkup = `
  <div class="y2-select-root">
    <button type="button" class="y2-select-trigger" role="combobox" aria-haspopup="listbox" aria-controls="country-list" aria-label="Country" popovertarget="country-popup" id="country-trigger">
      <span class="y2-select-value">Sweden</span>
    </button>
    <div popover class="y2-chrome y2-select-popup" id="country-popup" role="presentation" tabindex="-1">
      <div class="y2-select-list" role="listbox" id="country-list" aria-label="Country">
        <div class="y2-select-item" role="option" aria-selected="true" data-y2-value="SE" tabindex="0"><div class="y2-select-item-text">Sweden</div></div>
        <div class="y2-select-item" role="option" aria-selected="false" data-y2-value="GB" tabindex="-1"><div class="y2-select-item-text">United Kingdom</div></div>
      </div>
    </div>
  </div>`

function renderEscapePanel(mount: Element): HTMLElement {
  const root = renderClosingPanel(mount, false)
  return root
}

export const EscapeRequestsClose: Story = {
  render: (_args, context) => renderEscapePanel(context.canvasElement),
  play: async ({ canvas, step }) => {
    const panel = canvas.getByRole('region', { name: 'Item 2' })
    const inside = canvas.getByRole('button', { name: 'Inside' })
    const requests = fn()
    panel.addEventListener('y2:docked-panel-close-request', requests)

    await step('escape-requests-close: Escape inside the panel emits one close request and hides it', async () => {
      inside.focus()
      await userEvent.keyboard('{Escape}')
      await expect(requests).toHaveBeenCalledOnce()
      const event = requests.mock.calls[0][0] as CustomEvent
      await expect(event.detail).toEqual({ reason: 'escape' })
      await expect(panel.hidden).toBe(true)
    })
  },
}

function renderEscapeInPopup(mount: Element): HTMLElement {
  const root = document.createElement('div')
  root.innerHTML = layout('left', selectMarkup)
  const panel = root.querySelector('section')!
  own(mount, createDockedPanel(panel))
  own(mount, createSelect(root.querySelector<HTMLButtonElement>('#country-trigger')!))
  return root
}

export const EscapeInPopupClosesPopupOnly: Story = {
  render: (_args, context) => renderEscapeInPopup(context.canvasElement),
  play: async ({ canvas, step }) => {
    const panel = canvas.getByRole('region', { name: 'Item 2' })
    const trigger = canvas.getByRole('combobox', { name: 'Country' })
    const requests = fn()
    panel.addEventListener('y2:docked-panel-close-request', requests)

    await step('escape-in-popup-closes-popup-only: Escape closes the listbox only', async () => {
      await userEvent.click(trigger)
      await waitFor(() => expect(screen.getByRole('listbox', { name: 'Country' })).toBeVisible())
      await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument())
      await expect(requests).not.toHaveBeenCalled()
    })

    await step('escape-requests-close: a second Escape emits one close request', async () => {
      trigger.focus()
      await userEvent.keyboard('{Escape}')
      await expect(requests).toHaveBeenCalledOnce()
    })
  },
}
