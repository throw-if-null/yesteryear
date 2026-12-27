import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, screen, userEvent, waitFor } from 'storybook/test'
import { createAlertDialog, createDropdownMenu } from '../src/index.js'

const owned = new WeakMap<Element, { destroy(): void }[]>()
function own<T extends { destroy(): void }>(mount: Element, handle: T): T {
  owned.set(mount, [...(owned.get(mount) ?? []), handle])
  return handle
}
function destroyOwned(mount: Element): void {
  for (const handle of owned.get(mount) ?? []) handle.destroy()
  owned.delete(mount)
}

const avatar = (initials: string, label?: string) =>
  label
    ? `<span class="y2-avatar" data-y2-size="sm" role="img" aria-label="${label}"><span class="y2-avatar-fallback">${initials}</span></span>`
    : `<span class="y2-avatar" data-y2-size="sm"><span class="y2-avatar-fallback" aria-hidden="true">${initials}</span></span>`

const meta = {
  title: 'Recipes/Account',
  beforeEach: ({ canvasElement }: { canvasElement: HTMLElement }) => () => destroyOwned(canvasElement),
} satisfies Meta

export default meta
type Story = StoryObj

export const UserAccountMenu: Story = {
  render: (_args, context) => {
    const mount = context.canvasElement
    const root = document.createElement('div')
    root.style.display = 'grid'
    root.style.gap = '16px'
    root.style.maxWidth = '360px'
    root.innerHTML = `
      <p class="y2-overline">Signed in</p>
      <div style="display: flex; align-items: center; gap: 8px">
        ${avatar('ZA')}
        <div>
          <p class="y2-text" data-y2-size="sm">Zorica Alisic</p>
          <p class="y2-text" data-y2-size="xs" data-y2-tone="muted">zorica@example.com</p>
        </div>
      </div>
      <button type="button" class="y2-button" data-y2-variant="ghost"
              popovertarget="account-menu" aria-haspopup="menu" id="account-trigger">
        ${avatar('ZA')} <span>Zorica</span>
      </button>
      <div popover class="y2-chrome y2-menu" id="account-menu" role="menu" tabindex="-1" aria-label="Account">
        <button type="button" class="y2-menu-item" role="menuitem" id="menu-settings">Account settings</button>
        <button type="button" class="y2-menu-item" role="menuitem" id="menu-profile">Author profile</button>
        <div class="y2-menu-separator" role="separator"></div>
        <button type="button" class="y2-menu-item" role="menuitem" id="menu-signout">Sign out</button>
      </div>

      <p class="y2-overline">Icon-only trigger</p>
      <button type="button" class="y2-button" data-y2-variant="ghost"
              popovertarget="account-menu-icon" aria-haspopup="menu" aria-label="Account menu ZA" id="account-trigger-icon">
        <span class="y2-avatar" data-y2-size="sm" aria-hidden="true">
          <span class="y2-avatar-fallback" aria-hidden="true">ZA</span>
        </span>
      </button>
      <div popover class="y2-chrome y2-menu" id="account-menu-icon" role="menu" tabindex="-1" aria-label="Account">
        <button type="button" class="y2-menu-item" role="menuitem">Account settings</button>
      </div>

      <p class="y2-overline">Signed out</p>
      <div style="display: flex; align-items: center; gap: 8px">
        ${avatar('?')}
        <span class="y2-text" data-y2-size="sm" data-y2-tone="muted">Not signed in</span>
      </div>
      <a class="y2-button" data-y2-variant="primary" href="/auth/signin">Sign in</a>
    `
    own(mount, createDropdownMenu(root.querySelector<HTMLButtonElement>('#account-trigger')!))
    own(mount, createDropdownMenu(root.querySelector<HTMLButtonElement>('#account-trigger-icon')!))
    return root
  },
  play: async ({ canvas, step }) => {
    const trigger = canvas.getByRole('button', { name: /Zorica/ })
    await step('menu-opens: clicking the trigger opens the account menu', async () => {
      await userEvent.click(trigger)
      await waitFor(() => expect(screen.getByRole('menu', { name: 'Account' })).toBeVisible())
    })
    await step('menu-keyboard: ArrowDown moves focus between items', async () => {
      await expect(screen.getByRole('menuitem', { name: 'Account settings' })).toHaveFocus()
      await userEvent.keyboard('{ArrowDown}')
      await expect(screen.getByRole('menuitem', { name: 'Author profile' })).toHaveFocus()
    })
    await step('menu-escape: Escape closes and returns focus to the trigger', async () => {
      await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())
      await expect(trigger).toHaveFocus()
    })
    const iconTrigger = document.getElementById('account-trigger-icon') as HTMLElement
    await expect(iconTrigger).toHaveAccessibleName('Account menu ZA')
  },
}

export const SignOutConfirmation: Story = {
  render: (_args, context) => {
    const mount = context.canvasElement
    const root = document.createElement('div')
    root.style.display = 'grid'
    root.style.gap = '16px'
    root.style.maxWidth = '360px'
    root.innerHTML = `
      <p class="y2-overline">Sign out</p>
      <button type="button" class="y2-button" data-y2-variant="danger"
              commandfor="signout-dialog" command="show-modal" id="signout-trigger">Sign out</button>
      <dialog role="alertdialog" class="y2-chrome y2-alert-dialog" id="signout-dialog"
              aria-labelledby="signout-title" aria-describedby="signout-description">
        <div class="y2-chrome-titlebar y2-alert-dialog-header">
          <h2 class="y2-chrome-title" id="signout-title">Sign out?</h2>
        </div>
        <p class="y2-alert-dialog-description" id="signout-description">You will need to sign in again to continue.</p>
        <form method="dialog">
          <div class="y2-alert-dialog-footer">
            <button class="y2-button" data-y2-variant="secondary" value="cancel" id="signout-cancel">Cancel</button>
            <button class="y2-button" data-y2-variant="danger" value="confirm" id="signout-confirm">Sign out</button>
          </div>
        </form>
      </dialog>

      <p class="y2-overline">Loading / error (app-owned)</p>
      <button type="button" class="y2-button" data-y2-variant="danger" disabled aria-busy="true">
        <span class="y2-spinner" aria-hidden="true"></span> Signing out…
      </button>
      <div class="y2-alert" data-y2-variant="danger" role="alert">
        <div>
          <p class="y2-alert-title">Could not sign out</p>
          <p class="y2-alert-description">Check your connection and try again.</p>
        </div>
      </div>
    `
    const dialog = root.querySelector<HTMLDialogElement>('#signout-dialog')!
    own(mount, createAlertDialog(dialog))
    return root
  },
  play: async ({ canvas, step }) => {
    const trigger = document.getElementById('signout-trigger') as HTMLElement
    await step('dialog-opens: clicking the trigger opens the confirmation', async () => {
      await userEvent.click(trigger)
      await waitFor(() => expect(screen.getByRole('alertdialog', { name: 'Sign out?' })).toBeVisible())
    })
    await step('safe-focus: Cancel has focus on open', async () => {
      await expect(canvas.getByRole('button', { name: 'Cancel' })).toHaveFocus()
    })
    await step('cancel-returns-focus: Cancel closes and returns focus to the trigger', async () => {
      await userEvent.click(canvas.getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      await expect(trigger).toHaveFocus()
    })
    await step('confirm-closes: Sign out closes with returnValue confirm', async () => {
      await userEvent.click(trigger)
      const dialog = (await screen.findByRole('alertdialog', { name: 'Sign out?' })) as HTMLDialogElement
      await userEvent.click(document.getElementById('signout-confirm') as HTMLElement)
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      await expect(dialog.returnValue).toBe('confirm')
      await expect(trigger).toHaveFocus()
    })
  },
}

export const SessionStates: Story = {
  render: () => `
    <div style="max-width: 360px; display: grid; gap: 16px">
      <p class="y2-overline">Loading</p>
      <div style="display: flex; align-items: center; gap: 8px" role="status" aria-live="polite">
        <span class="y2-avatar" data-y2-size="sm"><span class="y2-avatar-fallback" aria-hidden="true">ZA</span></span>
        <span class="y2-text" data-y2-size="sm" data-y2-tone="muted">Loading session…</span>
        <span class="y2-spinner" aria-hidden="true"></span>
      </div>

      <p class="y2-overline">Expired / offline</p>
      <div class="y2-alert" data-y2-variant="danger" role="alert">
        <div>
          <p class="y2-alert-title">Session expired</p>
          <p class="y2-alert-description">Sign in again to continue.</p>
        </div>
      </div>
      <button type="button" class="y2-button" data-y2-variant="secondary">Retry</button>

      <p class="y2-overline">Offline</p>
      <div class="y2-alert" data-y2-variant="warning" role="status">
        <div>
          <p class="y2-alert-title">You are offline</p>
          <p class="y2-alert-description">Reconnect to load your session.</p>
        </div>
      </div>

      <p class="y2-overline">Signed out</p>
      <div style="display: flex; align-items: center; gap: 8px">
        <span class="y2-avatar" data-y2-size="sm"><span class="y2-avatar-fallback" aria-hidden="true">?</span></span>
        <span class="y2-text" data-y2-size="sm" data-y2-tone="muted">Not signed in</span>
      </div>
      <button type="button" class="y2-button" data-y2-variant="primary">Sign in</button>
    </div>`,
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole('status').length).toBeGreaterThan(0)
    const alert = canvas.getByRole('alert')
    await expect(alert).not.toBeNull()
    const retry = canvas.getByRole('button', { name: 'Retry' })
    await expect(retry).not.toBeNull()
  },
}
