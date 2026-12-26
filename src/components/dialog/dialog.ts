import { createControllerLifecycle } from '../../controller-lifecycle/controller-lifecycle.js'
import { controllerRealm } from '../../realm/realm.js'
import { YesteryearError } from '../../yesteryear-error/yesteryear-error.js'

export interface DialogOptions {
  /** Default `true`. A click on the backdrop closes the dialog. */
  closeOnBackdropClick?: boolean
}

export interface DialogHandle {
  /**
   * Removes the controller's listeners and its mark from the dialog. It leaves the dialog open or
   * closed as it is. A second call does nothing.
   */
  destroy(): void
}

/**
 * Adds to a `<dialog>` what the browsers at the support floor do not do natively:
 *
 * - A click on a `<button commandfor="<dialog id>" command="show-modal">`, the command in any
 *   letter case, opens the dialog with `showModal()`. The buttons are found in the dialog's
 *   document or shadow root when the controller is created.
 * - A click on the backdrop closes the dialog, unless `closeOnBackdropClick` is `false`. A press
 *   that starts or ends inside the dialog is not a backdrop click.
 *
 * The browser handles the rest: Escape, focus, inertness and the close button's
 * `<form method="dialog">`. The controller adds no attribute, dispatches no event and adds no
 * listener outside the dialog and its trigger buttons.
 *
 * The dialog and its trigger buttons may be in any same-origin document or shadow root. Another
 * realm raises `invalid-markup` `yesteryear/unsupported-realm` (D-42). The triggers are found
 * once: after creation, add one by `destroy()` and a new `createDialog` call.
 *
 * Raises a `YesteryearError`, before it changes anything:
 * - `invalid-markup`, `dialog/not-a-dialog`: `dialog` is not a `<dialog>` element.
 * - `invalid-argument`, `dialog/invalid-option`: `options` is not an object, or
 *   `closeOnBackdropClick` is not a boolean.
 * - `invalid-state`, `dialog/already-enhanced`: the dialog already has a controller.
 */
export function createDialog(dialog: HTMLDialogElement, options: DialogOptions = {}): DialogHandle {
  // The type tag rather than instanceof, so that a dialog from another window passes too.
  if (Object.prototype.toString.call(dialog) !== '[object HTMLDialogElement]') {
    throw new YesteryearError('invalid-markup', 'dialog/not-a-dialog', 'createDialog needs a <dialog> element.')
  }
  controllerRealm(dialog)
  if (typeof options !== 'object' || options === null) {
    throw new YesteryearError('invalid-argument', 'dialog/invalid-option', 'The options of createDialog must be an object.')
  }
  const { closeOnBackdropClick = true } = options
  if (typeof closeOnBackdropClick !== 'boolean') {
    throw new YesteryearError('invalid-argument', 'dialog/invalid-option', 'closeOnBackdropClick must be a boolean.')
  }
  const lifecycle = createControllerLifecycle(dialog, 'dialog')

  for (const trigger of triggersOf(dialog)) {
    // FALLBACK(invoker-commands): Baseline 2025; the controller opens the dialog at the D-02 floor.
    // Where the browser supports invoker commands, it opens the dialog after this listener, and
    // its showModal() does nothing on an open dialog.
    lifecycle.listen(trigger, 'click', () => {
      if (!dialog.open) dialog.showModal()
    })
  }

  if (closeOnBackdropClick) {
    // A click on ::backdrop targets the dialog, at a point outside the dialog's box. A click
    // whose press started on the dialog's content and ended on the backdrop targets the dialog
    // too, so the press must have been on the backdrop as well.
    const onBackdrop = (event: MouseEvent) => {
      if (event.target !== dialog) return false
      const box = dialog.getBoundingClientRect()
      return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom
    }
    let pressedOnBackdrop = false
    lifecycle.listen(dialog, 'pointerdown', ((event: MouseEvent) => {
      pressedOnBackdrop = onBackdrop(event)
    }) as EventListener)
    lifecycle.listen(dialog, 'click', ((event: MouseEvent) => {
      if (pressedOnBackdrop && onBackdrop(event)) dialog.close()
      pressedOnBackdrop = false
    }) as EventListener)
  }

  return {
    destroy: lifecycle.destroy,
  }
}

function triggersOf(dialog: HTMLDialogElement): HTMLButtonElement[] {
  if (!dialog.id) return []
  const root = dialog.getRootNode() as ParentNode
  return [...root.querySelectorAll<HTMLButtonElement>('button[commandfor]')].filter(button =>
    button.getAttribute('commandfor') === dialog.id && button.getAttribute('command')?.toLowerCase() === 'show-modal')
}
