import { createControllerLifecycle } from '../../controller-lifecycle/controller-lifecycle.js'
import { controllerRealm } from '../../realm/realm.js'
import { YesteryearError } from '../../yesteryear-error/yesteryear-error.js'

/** Controls one slider. `createSlider` returns it. */
export interface SliderHandle {
  /**
   * Reads the range's live value and writes the synchronized fill. The controller runs this when
   * the value changes through user input, which fires the range's native `input` event; a value
   * changed in script fires no event, so call `sync` after such a change and after a form reset.
   * Raises `invalid-state` `slider/destroyed` after `destroy()`.
   */
  sync(): void
  /**
   * Removes the input listener and the synchronized fill, and removes the mark. A second call
   * does nothing.
   */
  destroy(): void
}

/** The share of the range's span between `min` and the live value, as a `<percentage>`. */
function fillPercentage(input: HTMLInputElement): string {
  const numberOr = (text: string, fallback: number) => {
    const value = Number.parseFloat(text)
    return Number.isFinite(value) ? value : fallback
  }
  const min = numberOr(input.min, 0)
  const span = numberOr(input.max, 100) - min
  const value = input.valueAsNumber
  // A range value is always a finite number, but a range whose `max` is not above its `min` has
  // no span to show a share of.
  if (!Number.isFinite(value) || span <= 0) return '0%'
  return `${((value - min) / span) * 100}%`
}

/**
 * Keeps the filled part of an `<input type="range">` track at the range's live value in the
 * engines that have no filled-track pseudo-element (Chromium and WebKit; Firefox's
 * `::-moz-range-progress` follows the live value without a controller). The controller writes the
 * fill as the inline `--y2-slider-sync` custom property, which the stylesheet paints behind an
 * explicit `--y2-slider-fill` the consumer may have set. It changes no attribute of the range and
 * adds one listener, on the input itself: the keyboard, the pointer, the form and the
 * accessibility behavior are the browser's own.
 *
 * The range may be in any same-origin document or shadow root. Another realm raises
 * `invalid-markup` `yesteryear/unsupported-realm` (D-42).
 *
 * Raises a `YesteryearError` and leaves the range as it was:
 *
 * - `invalid-markup` `slider/not-a-range`: `root` is not an `<input type="range">`.
 * - `invalid-state` `slider/already-enhanced`: the range already has a slider controller.
 *
 * After `destroy()`, `sync()` raises `invalid-state` `slider/destroyed`.
 */
export function createSlider(root: Element): SliderHandle {
  if ((root as Element | null | undefined)?.localName !== 'input' || (root as HTMLInputElement).type !== 'range') {
    throw new YesteryearError('invalid-markup', 'slider/not-a-range', 'createSlider needs an <input type="range"> element.')
  }
  const input = root as HTMLInputElement
  controllerRealm(input)
  const lifecycle = createControllerLifecycle(input, 'slider', () => {
    input.style.removeProperty('--y2-slider-sync')
  })

  const sync = () => {
    input.style.setProperty('--y2-slider-sync', fillPercentage(input))
  }

  input.addEventListener('input', sync, { signal: lifecycle.signal })
  sync()

  return {
    sync() {
      lifecycle.assertLive()
      sync()
    },
    destroy: lifecycle.destroy,
  }
}
