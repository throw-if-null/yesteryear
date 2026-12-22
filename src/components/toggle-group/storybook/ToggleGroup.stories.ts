import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, fn, userEvent } from 'storybook/test'
import { createToggleGroup, type ToggleGroupChangeDetail, type ToggleGroupHandle } from '../../../index.js'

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

function enhance(mount: Element, group: HTMLElement, options?: Parameters<typeof createToggleGroup>[1]): ToggleGroupHandle {
  return own(mount, createToggleGroup(group, options))
}

// The detail of each y2:toggle-group-change that `group` dispatches from now on.
function changes(group: HTMLElement) {
  const listener = fn<(event: CustomEvent<ToggleGroupChangeDetail>) => void>()
  group.addEventListener('y2:toggle-group-change', listener)
  return {
    details: () => listener.mock.calls.map(([event]) => event.detail),
    clear: () => listener.mockClear(),
  }
}

// The legacy story's StatusPicker as native markup: the DOM capture in
// docs/migration/dom-baseline/components-togglegroup.html without what Base UI adds. The toggles
// carry no tabindex: the controller owns the roving tab stop.
const statusPicker = `
  <div role="group" class="y2-toggle-group" aria-label="Status" style="width: 320px">
    <button type="button" class="y2-button y2-toggle" data-y2-variant="secondary" data-y2-size="sm" value="new" aria-pressed="true">New</button>
    <button type="button" class="y2-button y2-toggle" data-y2-variant="secondary" data-y2-size="sm" value="contacted" aria-pressed="false">Contacted</button>
    <button type="button" class="y2-button y2-toggle" data-y2-variant="secondary" data-y2-size="sm" value="bid placed" aria-pressed="false">Bid placed</button>
    <button type="button" class="y2-button y2-toggle" data-y2-variant="secondary" data-y2-size="sm" value="sold / gone" aria-pressed="false">Sold / gone</button>
  </div>`

const layersPicker = `
  <div role="group" class="y2-toggle-group" aria-label="Layers">
    <button type="button" class="y2-button y2-toggle" data-y2-variant="secondary" data-y2-size="sm" value="pins" aria-pressed="false">Pins</button>
    <button type="button" class="y2-button y2-toggle" data-y2-variant="secondary" data-y2-size="sm" value="areas" aria-pressed="true">Areas</button>
  </div>`

// The disabled state, as a static page pins it: the toggles carry disabled, so the stylesheet
// renders the disabled look without the controller too. The controller adds it from the group's
// aria-disabled="true" when the markup does not carry it (toggle-group.test.mjs).
const disabledPicker = `
  <div role="group" class="y2-toggle-group" aria-label="Layers" aria-disabled="true">
    <button type="button" class="y2-button y2-toggle" data-y2-variant="secondary" data-y2-size="sm" value="pins" aria-pressed="false" disabled>Pins</button>
    <button type="button" class="y2-button y2-toggle" data-y2-variant="secondary" data-y2-size="sm" value="areas" aria-pressed="true" disabled>Areas</button>
  </div>`

const meta = {
  title: 'Components/ToggleGroup',
  beforeEach: ({ canvasElement }) => () => destroyOwned(canvasElement),
} satisfies Meta

export default meta
type Story = StoryObj

export const SingleSelection: Story = {
  render: () => statusPicker,
  play: async ({ canvas, context, step }) => {
    const group = canvas.getByRole('group', { name: 'Status' })
    const isNew = canvas.getByRole('button', { name: 'New' })
    const contacted = canvas.getByRole('button', { name: 'Contacted' })
    const bidPlaced = canvas.getByRole('button', { name: 'Bid placed' })
    const handle = enhance(context.canvasElement, group)
    const events = changes(group)

    await step('single-selection: a click presses Contacted, releases New, and one event reports ["contacted"]', async () => {
      await expect(isNew).toHaveAttribute('aria-pressed', 'true')
      await userEvent.click(contacted)
      await expect(contacted).toHaveAttribute('aria-pressed', 'true')
      await expect(isNew).toHaveAttribute('aria-pressed', 'false')
      await expect(handle.value).toEqual(['contacted'])
      await expect(events.details()).toEqual([{ value: ['contacted'] }])
    })

    await step('deselect-to-empty: a click on the pressed Contacted releases it, and one event reports []', async () => {
      events.clear()
      await userEvent.click(contacted)
      await expect(contacted).toHaveAttribute('aria-pressed', 'false')
      await expect(handle.value).toEqual([])
      await expect(events.details()).toEqual([{ value: [] }])
    })

    await step('arrow-focus: Tab enters the group at its one tab stop, ArrowRight moves focus and the tab stop, and Tab leaves the group', async () => {
      events.clear()
      // The clicks focused Contacted, so its focus event made Contacted the tab stop.
      contacted.blur()
      await userEvent.tab()
      await expect(contacted).toHaveFocus()
      await userEvent.keyboard('{ArrowRight}')
      await expect(bidPlaced).toHaveFocus()
      await expect(bidPlaced).toHaveAttribute('tabindex', '0')
      await expect(contacted).toHaveAttribute('tabindex', '-1')
      await userEvent.tab()
      await expect(group.contains(document.activeElement)).toBe(false)
    })
  },
}

export const Multiple: Story = {
  render: () => layersPicker,
  play: async ({ canvas, context, step }) => {
    const group = canvas.getByRole('group', { name: 'Layers' })
    const pins = canvas.getByRole('button', { name: 'Pins' })
    const areas = canvas.getByRole('button', { name: 'Areas' })
    const handle = enhance(context.canvasElement, group, { multiple: true })
    const events = changes(group)

    await step('multiple: pressing a second toggle keeps the first pressed, and the event reports both', async () => {
      await expect(areas).toHaveAttribute('aria-pressed', 'true')
      await userEvent.click(pins)
      await expect(pins).toHaveAttribute('aria-pressed', 'true')
      await expect(areas).toHaveAttribute('aria-pressed', 'true')
      await expect(handle.value).toEqual(['pins', 'areas'])
      await expect(events.details()).toEqual([{ value: ['pins', 'areas'] }])
    })
  },
}

export const Disabled: Story = {
  render: () => disabledPicker,
  play: async ({ canvas, context, step }) => {
    const group = canvas.getByRole('group', { name: 'Layers' })
    const pins = canvas.getByRole('button', { name: 'Pins' })
    const areas = canvas.getByRole('button', { name: 'Areas' })
    enhance(context.canvasElement, group)
    const events = changes(group)

    await step('group-disabled: a click changes neither the state nor the events', async () => {
      await userEvent.click(pins, { pointerEventsCheck: 0 })
      await userEvent.click(areas, { pointerEventsCheck: 0 })
      await expect(pins).toHaveAttribute('aria-pressed', 'false')
      await expect(areas).toHaveAttribute('aria-pressed', 'true')
      await expect(events.details()).toEqual([])
    })
  },
}
