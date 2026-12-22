import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, screen, userEvent, waitFor, within } from 'storybook/test'
import { createAlertDialog } from '../../../index.js'

// The native alert dialog. The trigger opens the dialog by its id, and the footer buttons close it
// through the form, whose values make the dialog's `returnValue` report which one the user
// activated. The result line shows that value and the number of deletions, so Cancel and Delete
// stay distinguishable after the dialog closes.
const deleteDialog = (id: string) => `
  <button type="button" class="y2-button" data-y2-variant="danger" commandfor="${id}" command="show-modal">Open delete dialog</button>
  <p role="status" data-result>No result yet.</p>
  <dialog role="alertdialog" class="y2-chrome y2-alert-dialog" id="${id}" aria-labelledby="${id}-title" aria-describedby="${id}-description">
    <div class="y2-chrome-titlebar y2-alert-dialog-header">
      <h2 class="y2-chrome-title" id="${id}-title">Delete this item?</h2>
    </div>
    <p class="y2-alert-dialog-description" id="${id}-description">The item and its log are deleted for all users.</p>
    <form method="dialog">
      <div class="y2-alert-dialog-footer">
        <button class="y2-button" data-y2-variant="secondary" value="cancel">Cancel</button>
        <button class="y2-button" data-y2-variant="danger" value="confirm">Delete item</button>
      </div>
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

// Renders the markup, creates the controller of the dialog in it, and adds the consumer's close
// listener, as a consumer's script does. The deletion count belongs to this mount, closed over
// here and never shared: a Docs page mounts several stories at once, and one dialog's actions
// must not change another's result. `showModal()` needs the dialog on the page, and Storybook adds
// the returned element to the page right after the render function returns, so a dialog with
// `openId` opens in a microtask.
function renderDeleteDialog(mount: Element, html: string, openId?: string): HTMLElement {
  let confirmedDeletes = 0
  const root = document.createElement('div')
  root.innerHTML = html
  for (const dialog of root.querySelectorAll('dialog')) {
    own(mount, createAlertDialog(dialog))
    const counted = dialog as HTMLDialogElement
    counted.addEventListener('close', () => {
      if (counted.returnValue === 'confirm') confirmedDeletes += 1
      const result = root.querySelector('[data-result]')
      if (result) result.textContent = `Last result: ${counted.returnValue || 'dismissed'} (${confirmedDeletes} deleted)`
    })
  }
  const opened = openId ? root.querySelector<HTMLDialogElement>(`#${openId}`) : null
  if (opened) queueMicrotask(() => opened.showModal())
  return root
}

// A press and release at a point of the dialog, emulated as Testing Library does. A real click on
// the backdrop targets the dialog at a point outside its box (src/components/alert-dialog/alert-dialog.test.mjs
// checks with trusted input that even then it stays open).
async function clickDialogAt(dialog: HTMLElement, clientX: number, clientY: number) {
  await userEvent.pointer({ keys: '[MouseLeft]', target: dialog, coords: { clientX, clientY } })
}

const meta = {
  title: 'Components/AlertDialog',
  beforeEach: ({ canvasElement }) => () => destroyOwned(canvasElement),
} satisfies Meta

export default meta
type Story = StoryObj

// The first render, without its play function, is the story's screenshot: the open dialog with the
// focus on Cancel.
export const Open: Story = {
  render: (_args, context) => renderDeleteDialog(context.canvasElement, deleteDialog('item'), 'item'),
  play: async ({ step }) => {
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete this item?' })

    await step('alertdialog-named: the open dialog is an alert dialog named "Delete this item?" with its description', async () => {
      await expect(dialog).toHaveAccessibleDescription('The item and its log are deleted for all users.')
    })

    await step('safe-initial-focus: focus is on Cancel', async () => {
      await expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
    })
  },
}

export const CancelAndConfirm: Story = {
  render: (_args, context) => renderDeleteDialog(context.canvasElement, deleteDialog('item')),
  play: async ({ canvas, step }) => {
    const trigger = canvas.getByRole('button', { name: 'Open delete dialog' })

    await step('cancel-no-action: activating Cancel closes it with returnValue "cancel" and runs no deletion', async () => {
      await userEvent.click(trigger)
      const dialog = (await screen.findByRole('alertdialog', { name: 'Delete this item?' })) as HTMLDialogElement
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      await expect(dialog.returnValue).toBe('cancel')
      await expect(canvas.getByRole('status')).toHaveTextContent('Last result: cancel (0 deleted)')
    })

    await step('focus-returns: focus is back on the trigger', async () => {
      await expect(trigger).toHaveFocus()
    })

    await step('confirm-once: activating Delete item closes it with returnValue "confirm" and a close listener acting on confirm runs once', async () => {
      await userEvent.click(trigger)
      const dialog = (await screen.findByRole('alertdialog')) as HTMLDialogElement
      await userEvent.click(screen.getByRole('button', { name: 'Delete item' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      await expect(dialog.returnValue).toBe('confirm')
      await expect(canvas.getByRole('status')).toHaveTextContent('Last result: confirm (1 deleted)')
    })

    await step('no-backdrop-dismiss: a click on the backdrop leaves the dialog open', async () => {
      await userEvent.click(trigger)
      const dialog = (await screen.findByRole('alertdialog')) as HTMLDialogElement
      const box = dialog.getBoundingClientRect()
      await clickDialogAt(dialog, box.left - 10, box.bottom + 10)
      await expect(dialog).toHaveAttribute('open')
      // Clean up for the accessibility check: the consumer's Cancel closes it through the form.
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    })
  },
}

// The Docs page mounts several stories at once. This story mounts a second delete dialog beside
// its own, as another story's mount would, and checks that each dialog counts its own deletions.
export const MountedTogether: Story = {
  render: (_args, context) => renderDeleteDialog(context.canvasElement, deleteDialog('first')),
  play: async ({ canvas, context, step }) => {
    const second = renderDeleteDialog(document.createElement('div'), deleteDialog('second'))
    document.body.append(second)
    const firstResult = canvas.getByRole('status')
    const secondResult = within(second).getByRole('status')
    const firstDialog = context.canvasElement.querySelector<HTMLDialogElement>('#first')!
    const firstTrigger = canvas.getByRole('button', { name: 'Open delete dialog' })
    const secondTrigger = within(second).getByRole('button', { name: 'Open delete dialog' })
    try {
      await step('docs-multi-mount: confirming in one dialog leaves the other at zero', async () => {
        await userEvent.click(firstTrigger)
        await userEvent.click(screen.getByRole('button', { name: 'Delete item' }))
        await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
        await expect(firstResult).toHaveTextContent('Last result: confirm (1 deleted)')
        await expect(secondResult).toHaveTextContent('No result yet.')
      })

      await step('docs-multi-mount: cancelling in the second counts no deletion for it and none for the first', async () => {
        await userEvent.click(secondTrigger)
        await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
        await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
        await expect(secondResult).toHaveTextContent('Last result: cancel (0 deleted)')
        await expect(firstResult).toHaveTextContent('Last result: confirm (1 deleted)')
      })

      await step('docs-multi-mount: confirming in the second counts one for it, not a shared total', async () => {
        await userEvent.click(secondTrigger)
        await userEvent.click(screen.getByRole('button', { name: 'Delete item' }))
        await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
        await expect(secondResult).toHaveTextContent('Last result: confirm (1 deleted)')
        await expect(firstResult).toHaveTextContent('Last result: confirm (1 deleted)')
      })

      await step('docs-multi-mount: unmounting the second leaves the first dialog enhanced', async () => {
        destroyOwned(second)
        second.remove()
        // One controller per dialog: the first mount's is still there, so a second create raises
        // invalid-state. The native invoker command would hide a destroyed controller, so the
        // assertion reads the documented error contract instead.
        await expect(() => createAlertDialog(firstDialog)).toThrow()
      })
    } finally {
      destroyOwned(second)
      second.remove()
    }
  },
}
