import { createControllerLifecycle } from '../../controller-lifecycle/controller-lifecycle.js'
import { controllerRealm } from '../../realm/realm.js'
import { YesteryearError } from '../../yesteryear-error/yesteryear-error.js'

export interface AlertDialogHandle {
  /**
   * Removes the controller's listeners and its mark from the dialog. It leaves the dialog open or
   * closed as it is. A second call does nothing.
   */
  destroy(): void
}

/**
 * Opens an alert dialog from its trigger buttons, and does nothing else, because the browser does
 * the rest and a destructive confirmation must not gain an extra close path. The alert dialog is
 * the family's destructive-confirmation dialog: a `<dialog role="alertdialog"
 * class="y2-chrome y2-alert-dialog">` whose form's Cancel and confirm buttons carry
 * `value="cancel"` and `value="confirm"`.
 *
 * - A click on a `<button commandfor="<dialog id>" command="show-modal">`, the command in any
 *   letter case, opens the dialog with `showModal()`. The buttons are found in the dialog's
 *   document or shadow root when the controller is created.
 *
 * The browser handles everything else, and the controller adds no close path of its own:
 *
 * - `showModal()` gives the dialog the top layer, names it after `aria-labelledby` and
 *   `aria-describedby`, and moves the focus to its first focusable element — the Cancel button of
 *   the canonical markup, the safe choice for a destructive action.
 * - Escape closes the dialog, with `returnValue` unchanged, so a `close` listener acting on
 *   `confirm` runs for neither Escape nor the Cancel button.
 * - The `<form method="dialog">` closes the dialog on its submit buttons and sets `returnValue`
 *   from the activated button's `value`. The consumer acts on the dialog's `close` event when
 *   `returnValue` is `confirm`, and performs the destructive operation there.
 * - A click on the backdrop closes nothing: a destructive action is never dismissed from outside
 *   the dialog (D-05).
 *
 * The controller adds no attribute, dispatches no `y2:` event and adds no listener outside the
 * dialog and its trigger buttons. The dialog's `close` and `cancel` events report what happened.
 *
 * The dialog and its trigger buttons may be in any same-origin document or shadow root. Another
 * realm raises `invalid-markup` `yesteryear/unsupported-realm` (D-42). The triggers are found
 * once: after creation, add one by `destroy()` and a new `createAlertDialog` call.
 *
 * Raises a `YesteryearError`, before it changes anything:
 * - `invalid-markup`, `alert-dialog/not-a-dialog`: `dialog` is not a `<dialog>` element.
 * - `invalid-markup`, `alert-dialog/not-an-alert-dialog`: `dialog` has no `role="alertdialog"`.
 * - `invalid-state`, `alert-dialog/already-enhanced`: the dialog already has a controller.
 */
export function createAlertDialog(dialog: HTMLDialogElement): AlertDialogHandle {
  // The type tag rather than instanceof, so that a dialog from another window passes too.
  if (Object.prototype.toString.call(dialog) !== '[object HTMLDialogElement]') {
    throw new YesteryearError('invalid-markup', 'alert-dialog/not-a-dialog', 'createAlertDialog needs a <dialog> element.')
  }
  controllerRealm(dialog)
  if (dialog.getAttribute('role') !== 'alertdialog') {
    throw new YesteryearError('invalid-markup', 'alert-dialog/not-an-alert-dialog', 'The <dialog> of createAlertDialog needs role="alertdialog".')
  }
  const lifecycle = createControllerLifecycle(dialog, 'alert-dialog')
  const { signal } = lifecycle

  // FALLBACK(invoker-commands): Baseline 2025; the controller opens the dialog at the D-02 floor.
  // The same trigger wiring as the Dialog controller's: at the support floor no browser runs
  // invoker commands, so the controller opens the dialog. Where the browser supports them, it
  // opens the dialog after this listener, and its showModal() does nothing on an open dialog.
  for (const trigger of triggersOf(dialog)) {
    trigger.addEventListener('click', () => {
      if (!dialog.open) dialog.showModal()
    }, { signal })
  }

  return {
    destroy: lifecycle.destroy,
  }
}

// A trigger of the dialog: a button whose `commandfor` names it and whose `command` is
// `show-modal`, in any letter case, as the browser matches the keyword.
function triggersOf(dialog: HTMLDialogElement): HTMLButtonElement[] {
  if (!dialog.id) return []
  const root = dialog.getRootNode() as ParentNode
  return [...root.querySelectorAll<HTMLButtonElement>('button[commandfor]')].filter(button =>
    button.getAttribute('commandfor') === dialog.id && button.getAttribute('command')?.toLowerCase() === 'show-modal')
}
