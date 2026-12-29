import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, userEvent, waitFor } from 'storybook/test'
import { createPopover, type PopoverHandle } from '../../../index.js'

const richPopover = (id: string, label = 'Open popover') => `
  <button type="button" class="y2-button" popovertarget="${id}" id="${id}-trigger">${label}</button>
  <div id="${id}" popover class="y2-popover">
    <p class="y2-text">Rich content inside the popover.</p>
    <button type="button" class="y2-button" popovertarget="${id}" popovertargetaction="hide">Close</button>
  </div>`

const owned = new WeakMap<Element, { destroy(): void }[]>()

function own<T extends { destroy(): void }>(mount: Element, handle: T): T {
  owned.set(mount, [...(owned.get(mount) ?? []), handle])
  return handle
}

function destroyOwned(mount: Element): void {
  for (const handle of owned.get(mount) ?? []) handle.destroy()
  owned.delete(mount)
}

function enhance(mount: Element, button: HTMLElement, options?: Parameters<typeof createPopover>[1]): PopoverHandle {
  return own(mount, createPopover(button as HTMLButtonElement, options))
}

const meta = {
  title: 'Components/Popover',
  beforeEach: ({ canvasElement }) => () => destroyOwned(canvasElement),
} satisfies Meta

export default meta
type Story = StoryObj

export const Open: Story = {
  render: (_args, context) => {
    const root = document.createElement('div')
    root.innerHTML = richPopover('open-popover')
    const trigger = root.querySelector('button')!
    requestAnimationFrame(() => {
      own(context.canvasElement, createPopover(trigger))
      trigger.click()
    })
    return root
  },
}

export const OpensOnClick: Story = {
  render: () => richPopover('click-popover'),
  play: async ({ canvas, context }) => {
    const trigger = canvas.getByRole('button', { name: 'Open popover' })
    enhance(context.canvasElement, trigger)
    const popover = document.getElementById('click-popover')!
    const open = () => popover.matches(':popover-open')

    await userEvent.click(trigger)
    await waitFor(() => expect(open()).toBe(true))
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')
  },
}

export const Keyboard: Story = {
  render: () => richPopover('keyboard-popover'),
  play: async ({ canvas, context }) => {
    const trigger = canvas.getByRole('button', { name: 'Open popover' })
    enhance(context.canvasElement, trigger)
    const popover = document.getElementById('keyboard-popover')!
    const open = () => popover.matches(':popover-open')

    trigger.focus()
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(open()).toBe(true))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(open()).toBe(false))
    await expect(trigger).toHaveFocus()
  },
}

export const LightDismissAndEscape: Story = {
  render: () => richPopover('dismiss-popover'),
  play: async ({ canvas, context }) => {
    const trigger = canvas.getByRole('button', { name: 'Open popover' })
    enhance(context.canvasElement, trigger)
    const popover = document.getElementById('dismiss-popover')!
    const open = () => popover.matches(':popover-open')

    await userEvent.click(trigger)
    await waitFor(() => expect(open()).toBe(true))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(open()).toBe(false))
  },
}

export const FocusReturn: Story = {
  render: () => richPopover('focus-popover'),
  play: async ({ canvas, context }) => {
    const trigger = canvas.getByRole('button', { name: 'Open popover' })
    enhance(context.canvasElement, trigger)
    const popover = document.getElementById('focus-popover')!
    const open = () => popover.matches(':popover-open')

    await userEvent.click(trigger)
    await waitFor(() => expect(open()).toBe(true))
    // move focus into the popover
    const close = popover.querySelector('button[popovertargetaction="hide"]') as HTMLButtonElement
    close.focus()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(open()).toBe(false))
    await expect(trigger).toHaveFocus()
  },
}

export const RichContent: Story = {
  render: () => `
    <button type="button" class="y2-button" popovertarget="rich-popover" id="rich-trigger">Filters</button>
    <div id="rich-popover" popover class="y2-popover">
      <h2 class="y2-text">Filters</h2>
      <label><input type="checkbox" /> Active only</label>
      <button type="button" class="y2-button" popovertarget="rich-popover" popovertargetaction="hide">Apply</button>
    </div>`,
  play: async ({ canvas, context }) => {
    const trigger = canvas.getByRole('button', { name: 'Filters' })
    enhance(context.canvasElement, trigger)
    const popover = document.getElementById('rich-popover')!
    await userEvent.click(trigger)
    await waitFor(() => expect(popover.matches(':popover-open')).toBe(true))
  },
}

export const NestedIndependent: Story = {
  render: () => `
    <button type="button" class="y2-button" popovertarget="outer-popover">Outer</button>
    <div id="outer-popover" popover class="y2-popover">
      <p>Outer content</p>
      <button type="button" class="y2-button" popovertarget="inner-popover">Inner</button>
      <div id="inner-popover" popover class="y2-popover">Inner content</div>
    </div>`,
  play: async ({ canvas, context }) => {
    const outerTrigger = canvas.getByRole('button', { name: 'Outer' })
    const innerTrigger = document.querySelector('#outer-popover button') as HTMLElement
    enhance(context.canvasElement, outerTrigger)
    const innerButton = innerTrigger as HTMLButtonElement
    own(context.canvasElement, createPopover(innerButton))
    const outer = document.getElementById('outer-popover')!
    const inner = document.getElementById('inner-popover')!
    await userEvent.click(outerTrigger)
    await waitFor(() => expect(outer.matches(':popover-open')).toBe(true))
    await userEvent.click(innerTrigger)
    await waitFor(() => expect(inner.matches(':popover-open')).toBe(true))
  },
}

export const NoJs: Story = {
  render: () => `
    <button type="button" class="y2-button" popovertarget="nojs-popover">Open</button>
    <div id="nojs-popover" popover class="y2-popover">Works without JavaScript.</div>`,
}