import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, fn, screen, userEvent, waitFor } from 'storybook/test'
import { createDropdownMenu } from '../../../index.js'
import type { DropdownMenuChangeDetail } from '../../../index.js'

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

// The legacy story's menu as native markup: the DOM capture in
// docs/migration/dom-baseline/components-dropdownmenu.html without what Base UI adds. The items are
// real buttons; Archive is disabled, which the keyboard navigation skips.
const menuMarkup = `
  <button type="button" class="y2-button" data-y2-variant="ghost" popovertarget="menu" aria-haspopup="menu">Sweden</button>
  <div popover class="y2-chrome y2-menu" id="menu" role="menu" tabindex="-1" aria-label="Country">
    <button type="button" class="y2-menu-item" role="menuitem" id="menu-add">Add country…</button>
    <button type="button" class="y2-menu-item" role="menuitem" id="menu-copy">Copy</button>
    <button type="button" class="y2-menu-item" role="menuitem" id="menu-cut">Cut</button>
    <button type="button" class="y2-menu-item" role="menuitem" id="menu-archive" disabled>Archive</button>
    <div class="y2-menu-separator" role="separator"></div>
    <button type="button" class="y2-menu-item" role="menuitem" id="menu-paste">Paste</button>
  </div>
  <button type="button" class="y2-button" id="outside" style="margin-left: 16px">Outside</button>`

// Renders the markup and creates the controller, as a consumer's script does. `open` shows the
// popover in the next frame, once Storybook has put the root on the page.
function renderMenu(mount: Element, open = false): HTMLElement {
  const root = document.createElement('div')
  root.innerHTML = menuMarkup
  own(mount, createDropdownMenu(root.querySelector<HTMLButtonElement>('button')!))
  if (open) requestAnimationFrame(() => root.querySelector<HTMLDivElement>('#menu')?.showPopover())
  return root
}

// The legacy story's radio menu as native markup: a `<div role="group">` of `role="menuitemradio"`
// items, each with a `value` and an initial `aria-checked`, carrying the radio mark and dot. The
// dot is always in the markup; the stylesheet shows it only inside an item with
// `aria-checked="true"`.
const radioMenuMarkup = `
  <button type="button" class="y2-button" data-y2-variant="ghost" popovertarget="radio-menu" aria-haspopup="menu" id="radio-menu-trigger">Sweden</button>
  <div popover class="y2-chrome y2-menu" id="radio-menu" role="menu" tabindex="-1" aria-label="Country">
    <div role="group">
      <button type="button" class="y2-menu-item" role="menuitemradio" aria-checked="true" value="Sweden" id="radio-menu-sweden">
        <span class="y2-menu-radio-mark" aria-hidden="true"><span class="y2-menu-radio-dot"></span></span>
        Sweden
      </button>
      <button type="button" class="y2-menu-item" role="menuitemradio" aria-checked="false" value="United Kingdom" id="radio-menu-uk">
        <span class="y2-menu-radio-mark" aria-hidden="true"><span class="y2-menu-radio-dot"></span></span>
        United Kingdom
      </button>
    </div>
    <div class="y2-menu-separator" role="separator"></div>
    <button type="button" class="y2-menu-item" role="menuitem" id="radio-menu-add">Add country…</button>
  </div>`

// Renders the markup and creates the controller, as a consumer's script does.
function renderRadioMenu(mount: Element): HTMLElement {
  const root = document.createElement('div')
  root.innerHTML = radioMenuMarkup
  own(mount, createDropdownMenu(root.querySelector<HTMLButtonElement>('#radio-menu-trigger')!))
  return root
}

const meta = {
  title: 'Components/DropdownMenu',
  beforeEach: ({ canvasElement }) => () => destroyOwned(canvasElement),
} satisfies Meta

export default meta
type Story = StoryObj

export const Open: Story = {
  render: (_args, context) => renderMenu(context.canvasElement, true),
  play: async ({ context, step }) => {
    const trigger = document.querySelector<HTMLButtonElement>('button[popovertarget="menu"]')!
    const menu = await screen.findByRole('menu', { name: 'Country' })
    await step('trigger-state: the open menu sits under its trigger with aria-expanded="true"', async () => {
      await waitFor(() => expect(menu).toBeVisible())
      await expect(trigger).toHaveAttribute('aria-expanded', 'true')
      const box = trigger.getBoundingClientRect()
      await expect(menu.getBoundingClientRect().top).toBeCloseTo(box.bottom + 6, 0)
    })

    await step('unmount-destroys: the cleanup closes the open menu and lets the trigger be enhanced again', async () => {
      destroyOwned(context.canvasElement)
      await expect(menu.matches(':popover-open')).toBe(false)
      // destroy() removes the aria-expanded the controller added; the markup had none.
      await expect(trigger).not.toHaveAttribute('aria-expanded')
      // A second create on a marked element raises invalid-state, so this call is the proof that
      // destroy removed the mark and the listeners.
      const again = createDropdownMenu(trigger)
      own(context.canvasElement, again)
    })
  },
}

export const ItemRunsAndCloses: Story = {
  render: (_args, context) => renderMenu(context.canvasElement),
  play: async ({ canvas, step }) => {
    const trigger = canvas.getByRole('button', { name: 'Sweden' })

    await step('action-once-and-close: a click on the trigger opens the menu', async () => {
      await userEvent.click(trigger)
      await waitFor(() => expect(screen.getByRole('menu', { name: 'Country' })).toBeVisible())
    })

    // The activation event is the item's native click, which the consumer listens for (D-01: the
    // platform has the event, the controller dispatches no duplicate). The listener goes on once
    // the menu is open, as the legacy story's findByRole does.
    const onAdd = fn()
    screen.getByRole('menuitem', { name: 'Add country…' }).addEventListener('click', onAdd)

    await step('action-once-and-close: activating "Add country…" emits one click and closes the menu', async () => {
      await userEvent.click(screen.getByRole('menuitem', { name: 'Add country…' }))
      await expect(onAdd).toHaveBeenCalledOnce()
      await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())
      await expect(trigger).toHaveFocus()
    })
  },
}

export const RadioItemSelectsAndCloses: Story = {
  render: (_args, context) => renderRadioMenu(context.canvasElement),
  play: async ({ canvas, step }) => {
    const trigger = canvas.getByRole('button', { name: 'Sweden' })

    await step('radio-selects-and-closes: the menu opens with "Sweden" checked and "United Kingdom" unchecked', async () => {
      await userEvent.click(trigger)
      await waitFor(() => expect(screen.getByRole('menu', { name: 'Country' })).toBeVisible())
      await expect(screen.getByRole('menuitemradio', { name: 'Sweden' })).toHaveAttribute('aria-checked', 'true')
      await expect(screen.getByRole('menuitemradio', { name: 'United Kingdom' })).toHaveAttribute('aria-checked', 'false')
      // The radio dot is the markup of both states; the stylesheet shows it only in the checked one.
      await expect(getComputedStyle(screen.getByRole('menuitemradio', { name: 'Sweden' }).querySelector('.y2-menu-radio-dot')!).display).toBe('block')
      await expect(getComputedStyle(screen.getByRole('menuitemradio', { name: 'United Kingdom' }).querySelector('.y2-menu-radio-dot')!).display).toBe('none')
    })

    // The consumer's reaction to the change event: the legacy trigger label follows the selected
    // value, as its onValueChange sets the React state that the trigger renders.
    const changes: DropdownMenuChangeDetail['value'][] = []
    screen.getByRole('menu', { name: 'Country' }).addEventListener('y2:dropdown-menu-change', event => {
      changes.push(event.detail.value)
      trigger.textContent = event.detail.value
    })

    await step('radio-selects-and-closes: activating "United Kingdom" checks it alone, reports it on one change event, and closes the menu', async () => {
      await userEvent.click(screen.getByRole('menuitemradio', { name: 'United Kingdom' }))
      await expect(screen.getByRole('menuitemradio', { name: 'United Kingdom' })).toHaveAttribute('aria-checked', 'true')
      await expect(screen.getByRole('menuitemradio', { name: 'Sweden' })).toHaveAttribute('aria-checked', 'false')
      await expect(changes).toEqual(['United Kingdom'])
      await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())
      await expect(trigger).toHaveFocus()
    })

    await step('radio-selects-and-closes: reopening works, with the selection kept and the trigger labeled by it', async () => {
      await userEvent.click(canvas.getByRole('button', { name: 'United Kingdom' }))
      await expect(await screen.findByRole('menu')).toBeInTheDocument()
      await expect(screen.getByRole('menuitemradio', { name: 'United Kingdom' })).toHaveAttribute('aria-checked', 'true')
      await expect(screen.getByRole('menuitemradio', { name: 'Sweden' })).toHaveAttribute('aria-checked', 'false')
    })
  },
}

export const KeyboardOpens: Story = {
  render: (_args, context) => renderMenu(context.canvasElement),
  play: async ({ canvas, step }) => {
    const trigger = canvas.getByRole('button', { name: 'Sweden' })
    const menu = () => screen.queryByRole('menu', { name: 'Country' })

    await step('keyboard-open: Enter opens the menu with focus on the first item', async () => {
      trigger.focus()
      await userEvent.keyboard('{Enter}')
      await waitFor(() => expect(screen.getByRole('menu', { name: 'Country' })).toBeVisible())
      await expect(screen.getByRole('menuitem', { name: 'Add country…' })).toHaveFocus()
    })

    await step('keyboard-open: Escape closes it, Space opens it again on the first item', async () => {
      await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(menu()).not.toBeInTheDocument())
      trigger.focus()
      await userEvent.keyboard(' ')
      await waitFor(() => expect(screen.getByRole('menu', { name: 'Country' })).toBeVisible())
      await expect(screen.getByRole('menuitem', { name: 'Add country…' })).toHaveFocus()
    })

    await step('keyboard-open: ArrowDown opens it on the first item, ArrowUp on the last', async () => {
      await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(menu()).not.toBeInTheDocument())
      trigger.focus()
      await userEvent.keyboard('{ArrowDown}')
      await waitFor(() => expect(screen.getByRole('menu', { name: 'Country' })).toBeVisible())
      await expect(screen.getByRole('menuitem', { name: 'Add country…' })).toHaveFocus()
      await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(menu()).not.toBeInTheDocument())
      trigger.focus()
      await userEvent.keyboard('{ArrowUp}')
      await waitFor(() => expect(screen.getByRole('menu', { name: 'Country' })).toBeVisible())
      await expect(screen.getByRole('menuitem', { name: 'Paste' })).toHaveFocus()
    })
  },
}

export const KeyboardNavigates: Story = {
  render: (_args, context) => renderMenu(context.canvasElement),
  play: async ({ canvas, step }) => {
    const trigger = canvas.getByRole('button', { name: 'Sweden' })

    await step('keyboard-navigate: ArrowDown moves and skips the disabled item', async () => {
      trigger.focus()
      await userEvent.keyboard('{ArrowDown}')
      await expect(await screen.findByRole('menuitem', { name: 'Add country…' })).toHaveFocus()
      await userEvent.keyboard('{ArrowDown}')
      await expect(screen.getByRole('menuitem', { name: 'Copy' })).toHaveFocus()
      await userEvent.keyboard('{ArrowDown}')
      await expect(screen.getByRole('menuitem', { name: 'Cut' })).toHaveFocus()
      // Archive is disabled and skipped.
      await userEvent.keyboard('{ArrowDown}')
      await expect(screen.getByRole('menuitem', { name: 'Paste' })).toHaveFocus()
    })

    await step('keyboard-navigate: ArrowDown wraps to the first item', async () => {
      await userEvent.keyboard('{ArrowDown}')
      await expect(screen.getByRole('menuitem', { name: 'Add country…' })).toHaveFocus()
    })

    await step('keyboard-navigate: ArrowUp wraps to the last item', async () => {
      await userEvent.keyboard('{ArrowUp}')
      await expect(screen.getByRole('menuitem', { name: 'Paste' })).toHaveFocus()
    })

    await step('keyboard-navigate: Home jumps to the first item, End to the last', async () => {
      await userEvent.keyboard('{Home}')
      await expect(screen.getByRole('menuitem', { name: 'Add country…' })).toHaveFocus()
      await userEvent.keyboard('{End}')
      await expect(screen.getByRole('menuitem', { name: 'Paste' })).toHaveFocus()
    })

    await step('keyboard-navigate: a letter moves to the next item whose text starts with it', async () => {
      await userEvent.keyboard('c')
      await expect(screen.getByRole('menuitem', { name: 'Copy' })).toHaveFocus()
      await userEvent.keyboard('c')
      await expect(screen.getByRole('menuitem', { name: 'Cut' })).toHaveFocus()
      await userEvent.keyboard('c')
      await expect(screen.getByRole('menuitem', { name: 'Copy' })).toHaveFocus()
      await userEvent.keyboard('z')
      await expect(screen.getByRole('menuitem', { name: 'Copy' })).toHaveFocus()
    })

    await step('keyboard-navigate: hovering an enabled item focuses it, a disabled one keeps the focus', async () => {
      await userEvent.hover(screen.getByRole('menuitem', { name: 'Paste' }))
      await expect(screen.getByRole('menuitem', { name: 'Paste' })).toHaveFocus()
      await userEvent.hover(screen.getByRole('menuitem', { name: 'Archive' }))
      await expect(screen.getByRole('menuitem', { name: 'Paste' })).toHaveFocus()
    })

    // The highlight of D-13 is the `:focus` style; the probe reads the token off a styled element,
    // as the computed background serializes its colors.
    await step('keyboard-navigate: the focused item carries the highlight, the others the transparent surface', async () => {
      const probe = document.createElement('span')
      probe.style.display = 'none'
      probe.style.backgroundColor = 'var(--y2-color-highlight)'
      document.body.append(probe)
      const highlight = getComputedStyle(probe).backgroundColor
      probe.remove()
      await expect(getComputedStyle(screen.getByRole('menuitem', { name: 'Paste' })).backgroundColor).toBe(highlight)
      await expect(getComputedStyle(screen.getByRole('menuitem', { name: 'Copy' })).backgroundColor).toBe('rgba(0, 0, 0, 0)')
      // The disabled item is a real disabled button: half opacity, no border.
      await expect(getComputedStyle(screen.getByRole('menuitem', { name: 'Archive' })).opacity).toBe('0.5')
      await expect(getComputedStyle(screen.getByRole('menuitem', { name: 'Archive' })).borderWidth).toBe('0px')
    })
  },
}

export const DismissReturnsFocus: Story = {
  render: (_args, context) => renderMenu(context.canvasElement),
  play: async ({ canvas, step }) => {
    const trigger = canvas.getByRole('button', { name: 'Sweden' })
    // The Escape close is a close request the browser performs; the page sees the keydown after the
    // dispatch and reads whether the controller cancelled it.
    let escapeCancelled: boolean | null = null
    const recordEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') escapeCancelled = event.defaultPrevented
    }
    document.addEventListener('keydown', recordEscape)

    await step('dismiss-returns-focus: Escape closes the menu, cancels the keydown, and returns focus', async () => {
      await userEvent.click(trigger)
      await waitFor(() => expect(screen.getByRole('menu', { name: 'Country' })).toBeVisible())
      await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())
      await expect(trigger).toHaveFocus()
      expect(escapeCancelled).toBe(true)
      document.removeEventListener('keydown', recordEscape)
    })

    await step('dismiss-returns-focus: an outside click closes the menu and returns focus', async () => {
      await userEvent.click(trigger)
      await waitFor(() => expect(screen.getByRole('menu', { name: 'Country' })).toBeVisible())
      await userEvent.click(canvas.getByRole('button', { name: 'Outside' }))
      await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())
      await expect(trigger).toHaveFocus()
    })
  },
}

export const TriggerState: Story = {
  render: (_args, context) => renderMenu(context.canvasElement),
  play: async ({ canvas, step }) => {
    const trigger = canvas.getByRole('button', { name: 'Sweden' })

    await step('trigger-state: closed, the trigger has aria-haspopup="menu" and aria-expanded="false"', async () => {
      await expect(trigger).toHaveAttribute('aria-haspopup', 'menu')
      await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    })

    await step('trigger-state: open, aria-expanded="true"', async () => {
      await userEvent.click(trigger)
      await waitFor(() => expect(screen.getByRole('menu', { name: 'Country' })).toBeVisible())
      await expect(trigger).toHaveAttribute('aria-expanded', 'true')
    })

    await step('trigger-state: closed again, aria-expanded="false"', async () => {
      await userEvent.click(trigger)
      await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())
      await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    })
  },
}
