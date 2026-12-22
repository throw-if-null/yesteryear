import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, screen, userEvent, waitFor } from 'storybook/test'
import { createDialog } from '../../../index.js'

const closeGlyph = `<svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="square">
  <path d="M4 4l8 8M12 4l-8 8"></path>
</svg>`

// The legacy story's LoginDialog as native markup: the DOM capture in
// docs/migration/dom-baseline/components-dialog.html without what Base UI adds. The trigger opens
// the dialog by its id, and the close button and Cancel close it through the form.
const loginDialog = (id: string) => `
  <button type="button" class="y2-button" data-y2-variant="primary" commandfor="${id}" command="show-modal">Open dialog</button>
  <dialog class="y2-chrome y2-dialog" id="${id}" aria-labelledby="${id}-title" aria-describedby="${id}-description">
    <div class="y2-chrome-titlebar y2-dialog-header">
      <h2 class="y2-chrome-title" id="${id}-title">Login</h2>
    </div>
    <p class="y2-dialog-description" id="${id}-description">Enter your name to continue.</p>
    <input class="y2-input" aria-label="Name" placeholder="id_name">
    <form method="dialog">
      <div class="y2-dialog-footer">
        <button class="y2-button">Cancel</button>
        <button type="button" class="y2-button" data-y2-variant="primary">Enter</button>
      </div>
      <button class="y2-button y2-dialog-close" data-y2-variant="ghost" data-y2-size="icon-sm" aria-label="Close">
        ${closeGlyph}
      </button>
    </form>
  </dialog>`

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

// Renders the markup and creates the controller of each dialog in it, as a consumer's script does.
// `showModal()` needs the dialog on the page, and Storybook adds the returned element to the page
// right after the render function returns, so the dialog `openId` opens in a microtask.
function renderDialogs(mount: Element, html: string, openId?: string): HTMLElement {
  const root = document.createElement('div')
  root.innerHTML = html
  for (const dialog of root.querySelectorAll('dialog')) own(mount, createDialog(dialog))
  const opened = openId ? root.querySelector<HTMLDialogElement>(`#${openId}`) : null
  if (opened) queueMicrotask(() => opened.showModal())
  return root
}

// A press and release at a point of the dialog, emulated as Testing Library does. A real click on
// the backdrop targets the dialog at a point outside its box (src/components/dialog/dialog.test.mjs checks
// that with trusted input).
async function clickDialogAt(dialog: HTMLElement, clientX: number, clientY: number) {
  await userEvent.pointer({ keys: '[MouseLeft]', target: dialog, coords: { clientX, clientY } })
}

const meta = {
  title: 'Components/Dialog',
  beforeEach: ({ canvasElement }) => () => destroyOwned(canvasElement),
} satisfies Meta

export default meta
type Story = StoryObj

export const Open: Story = {
  render: (_args, context) => renderDialogs(context.canvasElement, loginDialog('login'), 'login'),
  play: async ({ context, step }) => {
    const dialog = await screen.findByRole('dialog', { name: 'Login' }) as HTMLDialogElement

    await step('unmount-destroys: the cleanup destroys the open dialog\'s controller and lets it be enhanced again', async () => {
      destroyOwned(context.canvasElement)
      await expect(dialog).toHaveAttribute('open')
      // A second create on a marked element raises invalid-state, so this call is the proof that
      // destroy removed the mark and the listeners.
      const again = createDialog(dialog)
      own(context.canvasElement, again)
    })
  },
}

export const OpensAndCloses: Story = {
  render: (_args, context) => renderDialogs(context.canvasElement, loginDialog('login')),
  play: async ({ canvas, step }) => {
    const trigger = canvas.getByRole('button', { name: 'Open dialog' })

    await step('dialog-named-described: the trigger opens a dialog named "Login" with its description', async () => {
      await userEvent.click(trigger)
      const dialog = await screen.findByRole('dialog', { name: 'Login' })
      await expect(dialog).toHaveAccessibleDescription('Enter your name to continue.')
    })

    await step('initial-focus: focus is on the first focusable element', async () => {
      await expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus()
    })

    // The close button sits over the title bar and takes its text color.
    const close = screen.getByRole('button', { name: 'Close' })
    await step('close-matches-title: the close button has the color of the title', async () => {
      await expect(getComputedStyle(close).color).toBe(getComputedStyle(screen.getByRole('heading', { name: 'Login' })).color)
    })

    await step('close-button-closes: the close button closes the dialog', async () => {
      await userEvent.click(close)
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    await step('focus-returns: focus is back on the trigger', async () => {
      await expect(trigger).toHaveFocus()
    })

    await step('backdrop-click-closes: a click inside leaves it open, a click on the backdrop closes it', async () => {
      await userEvent.click(trigger)
      const dialog = await screen.findByRole('dialog', { name: 'Login' })
      await userEvent.click(screen.getByText('Enter your name to continue.'))
      const box = dialog.getBoundingClientRect()
      await clickDialogAt(dialog, box.left + 4, box.bottom - 4)
      await expect(dialog).toHaveAttribute('open')
      await clickDialogAt(dialog, box.left - 10, box.bottom + 10)
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      await expect(trigger).toHaveFocus()
    })
  },
}
