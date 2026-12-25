import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, userEvent, waitFor } from 'storybook/test'
import { createTooltip, createTooltipGroup, type TooltipHandle } from '../../../index.js'

// The legacy story's trigger: the pin icon button of the DOM capture in
// docs/migration/dom-baseline/components-tooltip.html. Native markup leaves out the
// default-valued data-y2-variant (D-19).
const pinGlyph = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
  <path d="M8 15s5-4.5 5-8.5a5 5 0 0 0-10 0C3 10.5 8 15 8 15z"></path>
</svg>`

// The canonical markup of a tooltip: the trigger names itself and references the tooltip through
// aria-describedby; the tooltip is a manual popover with the tooltip role.
const pinTooltip = (id: string, text: string, label = 'Place pin') => `
  <button type="button" class="y2-button" data-y2-size="icon" aria-label="${label}" aria-describedby="${id}">${pinGlyph}</button>
  <div id="${id}" popover="manual" class="y2-tooltip" role="tooltip">${text}</div>`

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

function enhance(mount: Element, button: HTMLElement, options?: Parameters<typeof createTooltip>[1]): TooltipHandle {
  // getByRole types the button as HTMLElement; createTooltip checks the element tag itself.
  return own(mount, createTooltip(button as HTMLButtonElement, options))
}

// Waits a beat, so that a wrongly closed or wrongly opened tooltip had its chance: the show and
// close delays are macrotasks, which the beat covers.
const beat = (ms = 200) => new Promise(resolve => setTimeout(resolve, ms))

const meta = {
  title: 'Components/Tooltip',
  beforeEach: ({ canvasElement }) => () => destroyOwned(canvasElement),
} satisfies Meta

export default meta
type Story = StoryObj

// Holds the tooltip open for the visual and accessibility capture: the visual suite runs no play
// function, so the render enhances the trigger and focuses it, which opens the tooltip instantly.
// Its entry transition settles before the screenshot (UI-076).
export const Open: Story = {
  render: (_args, context) => {
    const root = document.createElement('div')
    root.innerHTML = pinTooltip('open-tip', 'Place pin (P)')
    const trigger = root.querySelector('button')!
    // One frame: the tooltip is connected only after the harness has added the render's element.
    requestAnimationFrame(() => {
      own(context.canvasElement, createTooltip(trigger, { delay: 0 }))
      trigger.focus()
    })
    return root
  },
}

export const ShowsOnHoverAndFocus: Story = {
  render: () => pinTooltip('pin-tip', 'Place pin (P)'),
  play: async ({ canvas, context, step }) => {
    const trigger = canvas.getByRole('button', { name: 'Place pin' })
    enhance(context.canvasElement, trigger)
    const tooltip = document.getElementById('pin-tip')!
    const open = () => tooltip.matches(':popover-open')

    await step('single-trigger: the story contains exactly one button', async () => {
      await expect(canvas.getAllByRole('button')).toHaveLength(1)
    })

    await step('hover-shows-hides: hovering shows it after the delay, and leaving the trigger hides it', async () => {
      await userEvent.hover(trigger)
      await waitFor(() => expect(open()).toBe(true))
      await userEvent.unhover(trigger)
      await waitFor(() => expect(open()).toBe(false))
    })

    await step('focus-shows: tabbing to the trigger shows it', async () => {
      await userEvent.tab()
      await expect(trigger).toHaveFocus()
      await expect(open()).toBe(true)
    })
  },
}

export const EscapeHides: Story = {
  render: () => pinTooltip('escape-tip', 'Place pin (P)'),
  play: async ({ canvas, context, step }) => {
    const trigger = canvas.getByRole('button', { name: 'Place pin' })
    enhance(context.canvasElement, trigger)
    const tooltip = document.getElementById('escape-tip')!
    const open = () => tooltip.matches(':popover-open')

    await step('escape-hides: Escape hides the tooltip and focus stays on the trigger', async () => {
      await userEvent.tab()
      await waitFor(() => expect(open()).toBe(true))
      await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(open()).toBe(false))
      await expect(trigger).toHaveFocus()
    })
  },
}

export const StaysWhileHovered: Story = {
  render: () => pinTooltip('hover-tip', 'Place pin (P)'),
  play: async ({ canvas, context, step }) => {
    const trigger = canvas.getByRole('button', { name: 'Place pin' })
    enhance(context.canvasElement, trigger, { delay: 0 })
    const tooltip = document.getElementById('hover-tip')!
    const open = () => tooltip.matches(':popover-open')

    await step('hoverable: the pointer moving from the trigger onto the tooltip keeps it open', async () => {
      await userEvent.hover(trigger)
      await waitFor(() => expect(open()).toBe(true))
      await userEvent.hover(tooltip)
      await beat()
      await expect(open()).toBe(true)
    })

    await step('hover-shows-hides: leaving the tooltip hides it', async () => {
      await userEvent.unhover(tooltip)
      await waitFor(() => expect(open()).toBe(false))
    })
  },
}

export const DescribesTheTrigger: Story = {
  render: () => pinTooltip('desc-tip', 'Place pin (P)'),
  play: async ({ canvas, context, step }) => {
    const trigger = canvas.getByRole('button', { name: 'Place pin' })
    const tooltip = document.getElementById('desc-tip')!

    await step('described: the trigger references the tooltip through aria-describedby', async () => {
      enhance(context.canvasElement, trigger)
      // The reference is consumer markup and the controller never writes it (D-01): the value the
      // markup carries is the value after the controller ran.
      await expect(trigger).toHaveAttribute('aria-describedby', 'desc-tip')
      await expect(tooltip).toHaveTextContent('Place pin (P)')
    })
  },
}

export const GroupShowsWithoutDelay: Story = {
  render: () => pinTooltip('group-a-tip', 'Place pin (P)') + pinTooltip('group-b-tip', 'Rename pin (R)', 'Rename pin'),
  play: async ({ canvas, context, step }) => {
    const a = canvas.getByRole('button', { name: 'Place pin' })
    const b = canvas.getByRole('button', { name: 'Rename pin' })
    // Two tooltips in one caller-created group with delay 0 (criterion group-delay): each shows
    // without the 600 ms default delay.
    const group = createTooltipGroup({ delay: 0 })
    enhance(context.canvasElement, a, { group })
    enhance(context.canvasElement, b, { group })
    const openA = () => document.getElementById('group-a-tip')!.matches(':popover-open')
    const openB = () => document.getElementById('group-b-tip')!.matches(':popover-open')

    await step('group-delay: each tooltip of the group shows without delay', async () => {
      await userEvent.hover(a)
      await beat(300)
      await expect(openA()).toBe(true)
      await userEvent.unhover(a)
      await waitFor(() => expect(openA()).toBe(false))

      await userEvent.hover(b)
      await beat(300)
      await expect(openB()).toBe(true)
    })
  },
}

// A pending show timer must not survive the unmount: the cleanup destroys the controller, which
// clears its timer, so the tooltip does not open late in another story.
export const DestroyCancelsPendingShow: Story = {
  render: () => pinTooltip('pending-tip', 'Place pin (P)'),
  play: async ({ canvas, context, step }) => {
    const trigger = canvas.getByRole('button', { name: 'Place pin' })
    const tooltip = document.getElementById('pending-tip')!
    enhance(context.canvasElement, trigger, { delay: 300 })

    await step('unmount-destroys: a pending show is cancelled when the controller is destroyed', async () => {
      await userEvent.hover(trigger)
      await beat(50)
      destroyOwned(context.canvasElement)
      await beat(400)
      await expect(tooltip.matches(':popover-open')).toBe(false)
    })
  },
}

export const AdjacentOpensInstantly: Story = {
  render: () => pinTooltip('adjacent-a-tip', 'Place pin (P)') + pinTooltip('adjacent-b-tip', 'Rename pin (R)', 'Rename pin'),
  play: async ({ canvas, context, step }) => {
    const a = canvas.getByRole('button', { name: 'Place pin' })
    const b = canvas.getByRole('button', { name: 'Rename pin' })
    // The group delay applies to the first hover; the next tooltip of the group opens without it
    // while one of the group is shown. (The emulation moves the pointer off the trigger before it
    // moves onto the next one; the trusted pointer path is the node test's.)
    const group = createTooltipGroup({ delay: 300, closeDelay: 400 })
    enhance(context.canvasElement, a, { group })
    enhance(context.canvasElement, b, { group })
    const openA = () => document.getElementById('adjacent-a-tip')!.matches(':popover-open')
    const openB = () => document.getElementById('adjacent-b-tip')!.matches(':popover-open')

    await step('group-delay: the first tooltip waits the group delay', async () => {
      await userEvent.hover(a)
      await waitFor(() => expect(openA()).toBe(true))
    })

    await step('group-delay: the next tooltip of the group opens without the delay', async () => {
      await userEvent.unhover(a)
      await userEvent.hover(b)
      await beat(100)
      await expect(openB()).toBe(true)
      await waitFor(() => expect(openA()).toBe(false))
      await expect(openB()).toBe(true)
    })

    await step('unmount-destroys: the cleanup closes the open tooltip', async () => {
      destroyOwned(context.canvasElement)
      await expect(openB()).toBe(false)
    })
  },
}
