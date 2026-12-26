import { createControllerLifecycle } from '../../controller-lifecycle/controller-lifecycle.js'
import { controllerRealm } from '../../realm/realm.js'
import { YesteryearError } from '../../yesteryear-error/yesteryear-error.js'

export interface SheetOptions {
  /** Default `true`. A click on the backdrop closes the sheet. */
  closeOnBackdropClick?: boolean
}

export interface SheetHandle {
  /**
   * Removes the controller's listeners and its mark from the sheet. It leaves the sheet open or
   * closed as it is. A second call does nothing.
   */
  destroy(): void
}

/**
 * Adds to a `<dialog>` what the browsers at the support floor do not do natively, as `createDialog`
 * does for `y2-dialog` (D-21); the mark and the error codes are the sheet's own:
 *
 * - A click on a `<button commandfor="<sheet id>" command="show-modal">`, the command in any
 *   letter case, opens the sheet with `showModal()`. The buttons are found in the sheet's
 *   document or shadow root when the controller is created.
 * - A click on the backdrop closes the sheet, unless `closeOnBackdropClick` is `false`. A press
 *   that starts or ends inside the sheet is not a backdrop click.
 *
 * The browser handles the rest: Escape, focus, inertness, the scroll lock and the close button's
 * `<form method="dialog">`. The controller adds no attribute, dispatches no event and adds no
 * listener outside the sheet and its trigger buttons.
 *
 * The sheet and its trigger buttons may be in any same-origin document or shadow root. Another
 * realm raises `invalid-markup` `yesteryear/unsupported-realm` (D-42). The triggers are found
 * once: after creation, add one by `destroy()` and a new `createSheet` call.
 *
 * Raises a `YesteryearError`, before it changes anything:
 * - `invalid-markup`, `sheet/not-a-dialog`: `sheet` is not a `<dialog>` element.
 * - `invalid-argument`, `sheet/invalid-option`: `options` is not an object, or
 *   `closeOnBackdropClick` is not a boolean.
 * - `invalid-state`, `sheet/already-enhanced`: the sheet already has a controller.
 */
export function createSheet(sheet: HTMLDialogElement, options: SheetOptions = {}): SheetHandle {
  // The type tag rather than instanceof, so that a sheet from another window passes too.
  if (Object.prototype.toString.call(sheet) !== '[object HTMLDialogElement]') {
    throw new YesteryearError('invalid-markup', 'sheet/not-a-dialog', 'createSheet needs a <dialog> element.')
  }
  controllerRealm(sheet)
  if (typeof options !== 'object' || options === null) {
    throw new YesteryearError('invalid-argument', 'sheet/invalid-option', 'The options of createSheet must be an object.')
  }
  const { closeOnBackdropClick = true } = options
  if (typeof closeOnBackdropClick !== 'boolean') {
    throw new YesteryearError('invalid-argument', 'sheet/invalid-option', 'closeOnBackdropClick must be a boolean.')
  }
  const lifecycle = createControllerLifecycle(sheet, 'sheet')

  for (const trigger of triggersOf(sheet)) {
    // FALLBACK(invoker-commands): Baseline 2025; the controller opens the sheet at the D-02 floor.
    // Where the browser supports invoker commands, it opens the sheet after this listener, and
    // its showModal() does nothing on an open sheet.
    lifecycle.listen(trigger, 'click', () => {
      if (!sheet.open) sheet.showModal()
    })
  }

  if (closeOnBackdropClick) {
    // A click on ::backdrop targets the sheet, at a point outside the sheet's box. A click
    // whose press started on the sheet's content and ended on the backdrop targets the sheet
    // too, so the press must have been on the backdrop as well.
    const onBackdrop = (event: MouseEvent) => {
      if (event.target !== sheet) return false
      const box = sheet.getBoundingClientRect()
      return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom
    }
    let pressedOnBackdrop = false
    lifecycle.listen(sheet, 'pointerdown', ((event: MouseEvent) => {
      pressedOnBackdrop = onBackdrop(event)
    }) as EventListener)
    lifecycle.listen(sheet, 'click', ((event: MouseEvent) => {
      if (pressedOnBackdrop && onBackdrop(event)) sheet.close()
      pressedOnBackdrop = false
    }) as EventListener)
  }

  return {
    destroy: lifecycle.destroy,
  }
}

function triggersOf(sheet: HTMLDialogElement): HTMLButtonElement[] {
  if (!sheet.id) return []
  const root = sheet.getRootNode() as ParentNode
  return [...root.querySelectorAll<HTMLButtonElement>('button[commandfor]')].filter(button =>
    button.getAttribute('commandfor') === sheet.id && button.getAttribute('command')?.toLowerCase() === 'show-modal')
}
