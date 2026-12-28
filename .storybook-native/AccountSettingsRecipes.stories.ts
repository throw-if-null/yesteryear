import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, screen, userEvent, waitFor } from 'storybook/test'
import { createAlertDialog, createPasswordInput } from '../src/index.js'

const owned = new WeakMap<Element, { destroy(): void }[]>()
function own<T extends { destroy(): void }>(mount: Element, handle: T): T {
  owned.set(mount, [...(owned.get(mount) ?? []), handle])
  return handle
}
function destroyOwned(mount: Element): void {
  for (const handle of owned.get(mount) ?? []) handle.destroy()
  owned.delete(mount)
}

const passwordField = (id: string, name: string, label: string, autocomplete: string) => `
  <div class="y2-field">
    <label class="y2-label" for="${id}">${label}</label>
    <div class="y2-input-group y2-password-input" id="${id}-field">
      <input type="password" class="y2-input" name="${name}" id="${id}" autocomplete="${autocomplete}" required>
      <button type="button" class="y2-password-input-toggle" aria-pressed="false" aria-label="Show password">
        <svg class="y2-icon" data-y2-icon="show" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3.5 12C3.5 12 7 6.5 12 6.5C17 6.5 20.5 12 20.5 12C20.5 12 17 17.5 12 17.5C7 17.5 3.5 12 3.5 12ZM14.5 12A2.5 2.5 0 1 1 9.5 12A2.5 2.5 0 1 1 14.5 12"></path></svg>
        <svg class="y2-icon" data-y2-icon="hide" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 4L20 20M9.3 5.6C10.1 5.5 11 5.5 12 5.5C17 5.5 20.5 12 20.5 12C20.5 12 19 14.4 16.6 16.2M7.2 7.3C4.9 9 3.5 12 3.5 12C3.5 12 7 18.5 12 18.5C13.9 18.5 15.6 17.7 17 16.6M10.2 10.2A2.5 2.5 0 0 0 13.8 13.8"></path></svg>
      </button>
    </div>
  </div>`

const meta = {
  title: 'Recipes/AccountSettings',
  beforeEach: ({ canvasElement }: { canvasElement: HTMLElement }) => () => destroyOwned(canvasElement),
} satisfies Meta

export default meta
type Story = StoryObj

export const ProfileForm: Story = {
  render: () => `
    <div style="max-width: 480px; display: grid; gap: 16px">
      <p class="y2-overline">Profile details</p>
      <form method="post" action="/account/profile" id="profile-form">
        <div class="y2-field">
          <label class="y2-label" for="profile-name">Display name</label>
          <input class="y2-input" id="profile-name" name="name" type="text" autocomplete="name" required>
        </div>
        <div class="y2-field">
          <label class="y2-label" for="profile-bio">Bio</label>
          <textarea class="y2-textarea" id="profile-bio" name="bio" rows="4"></textarea>
        </div>
        <div class="y2-field">
          <label class="y2-label" for="profile-avatar">Avatar image URL</label>
          <input class="y2-input" id="profile-avatar" name="avatar" type="url" autocomplete="photo">
        </div>
        <div style="display: flex; align-items: center; gap: 12px">
          <span class="y2-avatar" data-y2-size="md" role="img" aria-label="Zorica Alisic">
            <img class="y2-avatar-image" src="data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2248%22%20height%3D%2248%22%3E%3Crect%20width%3D%2248%22%20height%3D%2248%22%20fill%3D%22%23ccc%22%2F%3E%3C%2Fsvg%3E" alt="">
          </span>
          <span class="y2-text" data-y2-size="sm" data-y2-tone="muted">Preview</span>
        </div>
        <button type="submit" class="y2-button" data-y2-variant="primary">Save profile</button>
      </form>
    </div>`,
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText('Display name')).not.toBeNull()
    await expect(canvas.getByLabelText('Bio')).not.toBeNull()
    await expect(canvas.getByRole('button', { name: 'Save profile' })).not.toBeNull()
    const form = document.getElementById('profile-form') as HTMLFormElement
    await expect(form.checkValidity()).toBe(false)
  },
}

export const EmailChange: Story = {
  render: () => `
    <div style="max-width: 480px; display: grid; gap: 16px">
      <p class="y2-overline">Email change</p>
      <form method="post" action="/account/email" id="email-form">
        <div class="y2-field">
          <label class="y2-label" for="current-email">Current email</label>
          <input class="y2-input" id="current-email" name="current_email" type="email" autocomplete="email" disabled value="zorica@example.com">
        </div>
        <div class="y2-field">
          <label class="y2-label" for="new-email">New email</label>
          <input class="y2-input" id="new-email" name="email" type="email" autocomplete="email" required>
        </div>
        <button type="submit" class="y2-button" data-y2-variant="primary">Change email</button>
      </form>
      <div class="y2-alert" data-y2-variant="info" role="status" id="email-pending">
        <div>
          <p class="y2-alert-title">Verification pending</p>
          <p class="y2-alert-description">Check your new inbox and confirm the change.</p>
        </div>
      </div>
      <div class="y2-alert" data-y2-variant="danger" role="alert" id="email-error">
        <div>
          <p class="y2-alert-title">Could not change email</p>
          <p class="y2-alert-description">Check your connection and try again.</p>
        </div>
      </div>
    </div>`,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('status')).not.toBeNull()
    await expect(canvas.getByRole('alert')).not.toBeNull()
    const form = document.getElementById('email-form') as HTMLFormElement
    await expect(form.checkValidity()).toBe(false)
  },
}

export const PasswordChange: Story = {
  render: (_args, context) => {
    const mount = context.canvasElement
    const root = document.createElement('div')
    root.style.maxWidth = '480px'
    root.style.display = 'grid'
    root.style.gap = '16px'
    root.innerHTML = `
      <p class="y2-overline">Password change</p>
      <form method="post" action="/account/password" id="password-form">
        ${passwordField('current-password', 'current_password', 'Current password', 'current-password')}
        ${passwordField('new-password', 'new_password', 'New password', 'new-password')}
        ${passwordField('confirm-password', 'confirm_password', 'Confirm new password', 'new-password')}
        <button type="submit" class="y2-button" data-y2-variant="primary">Change password</button>
      </form>
      <div class="y2-field">
        <p class="y2-field-error" id="password-error">Passwords do not match.</p>
      </div>
      <div class="y2-alert" data-y2-variant="success" role="status" id="password-success">
        <div>
          <p class="y2-alert-title">Password changed</p>
          <p class="y2-alert-description">Your other sessions have been signed out.</p>
        </div>
      </div>`
    own(mount, createPasswordInput(root.querySelector<HTMLElement>('#current-password-field')!))
    own(mount, createPasswordInput(root.querySelector<HTMLElement>('#new-password-field')!))
    own(mount, createPasswordInput(root.querySelector<HTMLElement>('#confirm-password-field')!))
    return root
  },
  play: async ({ step }) => {
    const toggle = document.getElementById('current-password-field')!.querySelector('.y2-password-input-toggle') as HTMLElement
    const input = document.getElementById('current-password') as HTMLInputElement
    await step('password-toggle-flips: clicking reveals the password', async () => {
      await userEvent.click(toggle)
      await expect(input.type).toBe('text')
    })
    await step('password-toggle-flips: clicking again masks it', async () => {
      await userEvent.click(toggle)
      await expect(input.type).toBe('password')
    })
    await step('required-blocks: empty required fields fail validity', async () => {
      const form = document.getElementById('password-form') as HTMLFormElement
      await expect(form.checkValidity()).toBe(false)
    })
  },
}

export const DangerousAction: Story = {
  render: (_args, context) => {
    const mount = context.canvasElement
    const root = document.createElement('div')
    root.style.maxWidth = '480px'
    root.style.display = 'grid'
    root.style.gap = '16px'
    root.innerHTML = `
      <p class="y2-overline">Dangerous action</p>
      <button type="button" class="y2-button" data-y2-variant="danger"
              commandfor="signout-all-dialog" command="show-modal" id="signout-all-trigger">
        Sign out of all sessions
      </button>
      <dialog role="alertdialog" class="y2-chrome y2-alert-dialog" id="signout-all-dialog"
              aria-labelledby="signout-all-title" aria-describedby="signout-all-description">
        <div class="y2-chrome-titlebar y2-alert-dialog-header">
          <h2 class="y2-chrome-title" id="signout-all-title">Sign out of all sessions?</h2>
        </div>
        <p class="y2-alert-dialog-description" id="signout-all-description">
          Every device will be signed out, including this one. You will need to sign in again.
        </p>
        <form method="dialog">
          <div class="y2-alert-dialog-footer">
            <button class="y2-button" data-y2-variant="secondary" value="cancel" id="signout-all-cancel">Cancel</button>
            <button class="y2-button" data-y2-variant="danger" value="confirm" id="signout-all-confirm">Sign out all</button>
          </div>
        </form>
      </dialog>`
    const dialog = root.querySelector<HTMLDialogElement>('#signout-all-dialog')!
    own(mount, createAlertDialog(dialog))
    return root
  },
  play: async ({ canvas, step }) => {
    const trigger = document.getElementById('signout-all-trigger') as HTMLElement
    await step('dialog-opens: clicking the trigger opens the confirmation', async () => {
      await userEvent.click(trigger)
      await waitFor(() => expect(screen.getByRole('alertdialog', { name: 'Sign out of all sessions?' })).toBeVisible())
    })
    await step('safe-focus: Cancel has focus on open', async () => {
      await expect(canvas.getByRole('button', { name: 'Cancel' })).toHaveFocus()
    })
    await step('cancel-returns-focus: Cancel closes and returns focus to the trigger', async () => {
      await userEvent.click(canvas.getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      await expect(trigger).toHaveFocus()
    })
    await step('confirm-closes: Sign out all closes with returnValue confirm', async () => {
      await userEvent.click(trigger)
      const dialog = (await screen.findByRole('alertdialog', { name: 'Sign out of all sessions?' })) as HTMLDialogElement
      await userEvent.click(document.getElementById('signout-all-confirm') as HTMLElement)
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      await expect(dialog.returnValue).toBe('confirm')
      await expect(trigger).toHaveFocus()
    })
  },
}

export const LoadingSavingState: Story = {
  render: () => `
    <div style="max-width: 480px; display: grid; gap: 16px">
      <p class="y2-overline">Loading / saving</p>
      <button type="button" class="y2-button" data-y2-variant="primary" disabled aria-busy="true">
        <span class="y2-spinner" aria-hidden="true"></span> Saving…
      </button>
      <div class="y2-alert" data-y2-variant="info" role="status" id="saving-status">
        <div>
          <p class="y2-alert-title">Saving</p>
          <p class="y2-alert-description">Your changes are being saved.</p>
        </div>
      </div>
    </div>`,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('status')).not.toBeNull()
    await expect(document.querySelector('.y2-spinner')).not.toBeNull()
  },
}
