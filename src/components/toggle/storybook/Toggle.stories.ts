import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, fn, userEvent } from 'storybook/test'
import { createToggle, retroPalettes, YesteryearError, type ToggleChangeDetail, type ToggleHandle } from '../../../index.js'

const starGlyph = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
  <path d="M8 1.5l1.9 4 4.3.5-3.2 3 .9 4.3L8 11.1l-3.9 2.2.9-4.3-3.2-3 4.3-.5z"></path>
</svg>`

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

// The handle of each story's toggle, keyed by its button: the render owns the controller, so every
// story works by hand, and a play that needs the handle (Ghost's setPressed) retrieves it.
const handles = new WeakMap<HTMLElement, ToggleHandle>()

// Renders the markup and creates the controller, as a consumer's script does - in the render, so
// the pressed-look stories toggle by hand and not only inside a play.
function renderToggle(mount: Element, markup: string): HTMLElement {
  const root = document.createElement('div')
  root.innerHTML = markup
  const button = root.querySelector('button')!
  handles.set(button, own(mount, createToggle(button)))
  return root
}

// The detail of each y2:toggle-change that `button` dispatches from now on.
function changes(button: HTMLElement) {
  const listener = fn<(event: CustomEvent<ToggleChangeDetail>) => void>()
  button.addEventListener('y2:toggle-change', listener)
  return {
    details: () => listener.mock.calls.map(([event]) => event.detail),
    clear: () => listener.mockClear(),
  }
}

// The computed value of `property` for `value`, such as a token, in the theme of `element`.
function resolve(element: HTMLElement, property: string, value: string): string {
  const probe = document.createElement('span')
  probe.style.setProperty(property, value)
  element.after(probe)
  const resolved = getComputedStyle(probe).getPropertyValue(property)
  probe.remove()
  return resolved
}

// The attributes of the three retro palettes.
const themes = retroPalettes.map(palette => ({ theme: 'retro', palette }))

// Runs `check` on a copy of `element` in each theme, inside a scope with the theme's attributes. In
// one palette, two tokens can have the same value, such as --y2-color-text and
// --y2-color-accent-text. A new copy has no transition running.
async function inEachTheme(element: HTMLElement, check: (copy: HTMLElement, theme: string) => Promise<void>) {
  for (const attributes of themes) {
    const scope = document.createElement('div')
    Object.assign(scope.dataset, attributes)
    scope.innerHTML = element.outerHTML
    element.after(scope)
    try {
      await check(scope.firstElementChild as HTMLElement, Object.values(attributes).join(' '))
    } finally {
      scope.remove()
    }
  }
}

const meta = {
  title: 'Components/Toggle',
  beforeEach: ({ canvasElement }) => () => destroyOwned(canvasElement),
} satisfies Meta

export default meta
type Story = StoryObj

export const Ghost: Story = {
  render: (_args, context) =>
    renderToggle(context.canvasElement, `<button type="button" class="y2-button y2-toggle" data-y2-variant="ghost" data-y2-size="icon" aria-label="Favorites only" aria-pressed="false">${starGlyph}</button>`),
  play: async ({ canvas, step }) => {
    const button = canvas.getByRole('button', { name: 'Favorites only' })
    const toggle = handles.get(button)!
    const events = changes(button)
    // Back to the Given of the next criterion: not pressed, and no event seen.
    const release = async () => {
      toggle.setPressed(false)
      events.clear()
      await expect(button).toHaveAttribute('aria-pressed', 'false')
    }

    await step('toggle-press: a click presses it, and one event reports pressed: true', async () => {
      await expect(button).toHaveAttribute('aria-pressed', 'false')
      await userEvent.click(button)
      await expect(button).toHaveAttribute('aria-pressed', 'true')
      await expect(events.details()).toEqual([{ pressed: true }])
    })

    await step('toggle-release: a second click releases it, and one event reports pressed: false', async () => {
      events.clear()
      await userEvent.click(button)
      await expect(button).toHaveAttribute('aria-pressed', 'false')
      await expect(events.details()).toEqual([{ pressed: false }])
    })

    await step('toggle-keyboard: Enter presses it, and one event reports pressed: true', async () => {
      await release()
      button.blur()
      await userEvent.tab()
      await expect(button).toHaveFocus()
      await userEvent.keyboard('{Enter}')
      await expect(button).toHaveAttribute('aria-pressed', 'true')
      await expect(events.details()).toEqual([{ pressed: true }])
    })

    await step('toggle-keyboard: Space presses it, and one event reports pressed: true', async () => {
      await release()
      await expect(button).toHaveFocus()
      await userEvent.keyboard(' ')
      await expect(button).toHaveAttribute('aria-pressed', 'true')
      await expect(events.details()).toEqual([{ pressed: true }])
    })

    await step('toggle-programmatic: setPressed(true) presses it and dispatches no event', async () => {
      await release()
      toggle.setPressed(true)
      await expect(button).toHaveAttribute('aria-pressed', 'true')
      await expect(toggle.pressed).toBe(true)
      // An event dispatched from a microtask or from a timer that setPressed set arrives before this
      // timeout.
      await new Promise(resolve => setTimeout(resolve))
      await expect(events.details()).toEqual([])
    })
  },
}

// The stylesheet renders the pressed state from aria-pressed alone; the controller only makes the
// click flip it, so the story works by hand.
export const SecondaryPressed: Story = {
  render: (_args, context) =>
    renderToggle(context.canvasElement, '<button type="button" class="y2-button y2-toggle" aria-pressed="true">Hide sold</button>'),
  play: async ({ canvas, step }) => {
    const button = canvas.getByRole('button', { name: 'Hide sold' })
    await step('toggle-pressed-look: a pressed secondary toggle has the accent colors and the press offset', async () => {
      await inEachTheme(button, async (copy, theme) => {
        const look = getComputedStyle(copy)
        await expect(look.backgroundColor, theme).toBe(resolve(copy, 'background-color', 'var(--y2-color-accent)'))
        await expect(look.color, theme).toBe(resolve(copy, 'color', 'var(--y2-color-accent-text)'))
        await expect(look.translate, theme).not.toBe('none')
        await expect(look.translate, theme).toBe(resolve(copy, 'translate', 'var(--y2-press-offset) var(--y2-press-offset)'))
        await expect(look.boxShadow, theme).toBe(resolve(copy, 'box-shadow', 'var(--y2-shadow-pressed)'))
      })
    })

    await step('toggle-press: a click releases the pressed toggle and a second presses it again', async () => {
      await userEvent.click(button)
      await expect(button).toHaveAttribute('aria-pressed', 'false')
      await userEvent.click(button)
      await expect(button).toHaveAttribute('aria-pressed', 'true')
    })
  },
}

export const GhostPressed: Story = {
  render: (_args, context) =>
    renderToggle(context.canvasElement, `<button type="button" class="y2-button y2-toggle" data-y2-variant="ghost" data-y2-size="icon" aria-label="Favorites only" aria-pressed="true">${starGlyph}</button>`),
  play: async ({ canvas, step }) => {
    const button = canvas.getByRole('button', { name: 'Favorites only' })
    await step('toggle-pressed-look: a pressed ghost toggle has the accent colors and no press offset', async () => {
      await inEachTheme(button, async (copy, theme) => {
        const look = getComputedStyle(copy)
        await expect(look.backgroundColor, theme).toBe(resolve(copy, 'background-color', 'var(--y2-color-accent)'))
        await expect(look.color, theme).toBe(resolve(copy, 'color', 'var(--y2-color-accent-text)'))
        await expect(look.translate, theme).toBe('none')
        await expect(look.boxShadow, theme).toBe('none')
      })
    })

    await step('toggle-press: a click releases the pressed toggle and a second presses it again', async () => {
      await userEvent.click(button)
      await expect(button).toHaveAttribute('aria-pressed', 'false')
      await userEvent.click(button)
      await expect(button).toHaveAttribute('aria-pressed', 'true')
    })
  },
}

export const Disabled: Story = {
  render: (_args, context) =>
    renderToggle(context.canvasElement, '<button type="button" class="y2-button y2-toggle" aria-pressed="false" disabled>Hide sold</button>'),
  play: async ({ canvas, step }) => {
    const button = canvas.getByRole('button', { name: 'Hide sold' })
    const events = changes(button)
    await step('toggle-disabled: a click changes neither the state nor the events', async () => {
      await userEvent.click(button, { pointerEventsCheck: 0 })
      await expect(button).toHaveAttribute('aria-pressed', 'false')
      await expect(events.details()).toEqual([])
    })
  },
}

// The toggle's classes on an element that is not a <button>.
export const NotAButton: Story = {
  render: () => '<div class="y2-button y2-toggle">Hide sold</div>',
  play: async ({ canvas, step }) => {
    const div = canvas.getByText('Hide sold')
    const before = div.outerHTML
    await step('toggle-not-a-button: createToggle raises a YesteryearError and leaves the <div> unchanged', async () => {
      let error: unknown
      try {
        createToggle(div)
      } catch (caught) {
        error = caught
      }
      await expect(error).toBeInstanceOf(YesteryearError)
      await expect(error).toMatchObject({ category: 'invalid-markup', code: 'toggle/not-a-button' })
      await expect((error as YesteryearError).message).toMatch(/\S/)
      await expect(div.outerHTML).toBe(before)
      await expect(Object.getOwnPropertySymbols(div)).toEqual([])
    })
  },
}
