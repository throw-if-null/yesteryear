import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, userEvent } from 'storybook/test'
import { createPasswordInput } from '../src/index.js'

const owned = new WeakMap<Element, { destroy(): void }[]>()
function destroyOwned(mount: Element): void {
  for (const handle of owned.get(mount) ?? []) handle.destroy()
  owned.delete(mount)
}
function enhance(mount: Element, root: HTMLElement) {
  const handle = createPasswordInput(root)
  owned.set(mount, [...(owned.get(mount) ?? []), handle])
  return handle
}

const eye = `<svg class="y2-icon" data-y2-icon="show" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3.5 12C3.5 12 7 6.5 12 6.5C17 6.5 20.5 12 20.5 12C20.5 12 17 17.5 12 17.5C7 17.5 3.5 12 3.5 12ZM14.5 12A2.5 2.5 0 1 1 9.5 12A2.5 2.5 0 1 1 14.5 12"></path></svg>`
const eyeOff = `<svg class="y2-icon" data-y2-icon="hide" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 4L20 20M9.3 5.6C10.1 5.5 11 5.5 12 5.5C17 5.5 20.5 12 20.5 12C20.5 12 19 14.4 16.6 16.2M7.2 7.3C4.9 9 3.5 12 3.5 12C3.5 12 7 18.5 12 18.5C13.9 18.5 15.6 17.7 17 16.6M10.2 10.2A2.5 2.5 0 0 0 13.8 13.8"></path></svg>`
const github = `<svg class="y2-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path fill-rule="evenodd" d="M12 6L7 3.5L5.8 8.8C5 14 8 18 12 18C16 18 19 14 18.2 8.8L17 3.5ZM9.2 11.5A1.2 1.2 0 1 0 11.6 11.5A1.2 1.2 0 1 0 9.2 11.5M12.4 11.5A1.2 1.2 0 1 0 14.8 11.5A1.2 1.2 0 1 0 12.4 11.5"></path></svg>`
const google = `<svg class="y2-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M20.97 12.78A9 9 0 1 1 18.36 5.64L15.18 8.82A4.5 4.5 0 1 0 16.48 12.39Z"></path><path d="M11.5 10.5H20V14.5H11.5Z"></path></svg>`
const key = `<svg class="y2-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M10 14a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM14 10l7-7M21 3l-2 2M18 6l-2 2"></path></svg>`
const spinner = `<span class="y2-spinner" aria-hidden="true"></span>`

const passwordField = (id: string, name: string, autocomplete: string, label: string) => `
  <div class="y2-field">
    <label class="y2-label" for="${id}">${label}</label>
    <div class="y2-input-group y2-password-input">
      <input type="password" class="y2-input" id="${id}" name="${name}" autocomplete="${autocomplete}" required>
      <button type="button" class="y2-password-input-toggle" aria-pressed="false" aria-label="Show password">
        ${eye}
        ${eyeOff}
      </button>
    </div>
  </div>`

const meta = {
  title: 'Recipes/Auth',
  beforeEach: ({ canvasElement }: { canvasElement: HTMLElement }) => () => destroyOwned(canvasElement),
} satisfies Meta

export default meta
type Story = StoryObj

export const SignIn: Story = {
  render: () => `
    <div style="max-width: 360px; display: grid; gap: 16px">
      <p class="y2-overline">Sign in</p>
      <form method="post" action="/auth/signin" novalidate style="display: grid; gap: 12px">
        <div class="y2-field">
          <label class="y2-label" for="si-email">Email</label>
          <input class="y2-input" id="si-email" name="email" type="email" autocomplete="email" required>
        </div>
        ${passwordField('si-password', 'password', 'current-password', 'Password')}
        <label class="y2-checkbox">
          <input type="checkbox" class="y2-checkbox-input" name="remember">
          <span>Remember me</span>
        </label>
        <button type="submit" class="y2-button" data-y2-variant="primary">Sign in</button>
      </form>
      <div class="y2-alert" data-y2-variant="danger" role="alert" id="si-error">
        <div>
          <p class="y2-alert-title">Could not sign in</p>
          <p class="y2-alert-description">Check your email and password and try again.</p>
        </div>
      </div>
      <form method="post" action="/auth/signin" style="display: grid; gap: 12px">
        <button type="submit" class="y2-button" data-y2-variant="primary" disabled aria-busy="true">
          ${spinner} Signing in…
        </button>
      </form>
    </div>`,
  play: async ({ canvasElement, step }) => {
    const root = canvasElement.querySelector('.y2-password-input') as HTMLElement
    const input = root.querySelector('input') as HTMLInputElement
    enhance(canvasElement, root)
    await step('password masked by default', async () => {
      await expect(input.type).toBe('password')
    })
    await step('toggle reveals password', async () => {
      const toggle = root.querySelector('.y2-password-input-toggle') as HTMLElement
      await userEvent.click(toggle)
      await expect(input.type).toBe('text')
      await expect(toggle.getAttribute('aria-pressed')).toBe('true')
    })
    await step('empty required field fails validity', async () => {
      const form = canvasElement.querySelector('form') as HTMLFormElement
      await expect(form.checkValidity()).toBe(false)
    })
    await step('error alert visible', async () => {
      const alert = canvasElement.querySelector('#si-error') as HTMLElement
      await expect(alert).not.toBeNull()
    })
  },
}

export const SignUp: Story = {
  render: () => `
    <div style="max-width: 360px; display: grid; gap: 16px">
      <p class="y2-overline">Create account</p>
      <form method="post" action="/auth/signup" novalidate style="display: grid; gap: 12px">
        <div class="y2-field">
          <label class="y2-label" for="su-name">Name</label>
          <input class="y2-input" id="su-name" name="name" type="text" autocomplete="name" required>
        </div>
        <div class="y2-field">
          <label class="y2-label" for="su-email">Email</label>
          <input class="y2-input" id="su-email" name="email" type="email" autocomplete="email" required>
        </div>
        ${passwordField('su-password', 'password', 'new-password', 'Password')}
        ${passwordField('su-confirm', 'passwordConfirm', 'new-password', 'Confirm password')}
        <label class="y2-checkbox">
          <input type="checkbox" class="y2-checkbox-input" name="terms" required aria-invalid="false">
          <span>I accept the terms</span>
        </label>
        <button type="submit" class="y2-button" data-y2-variant="primary">Create account</button>
      </form>
      <div class="y2-alert" data-y2-variant="danger" role="alert">
        <div>
          <p class="y2-alert-title">Could not create account</p>
          <p class="y2-alert-description">Check the highlighted fields and try again.</p>
        </div>
      </div>
      <div class="y2-alert" data-y2-variant="success" role="status">
        <div>
          <p class="y2-alert-title">Account created</p>
          <p class="y2-alert-description">Check your email to confirm your address.</p>
        </div>
      </div>
    </div>`,
  play: async ({ canvasElement }) => {
    const roots = Array.from(canvasElement.querySelectorAll('.y2-password-input')) as HTMLElement[]
    for (const root of roots) enhance(canvasElement, root)
    await expect(roots.length).toBe(2)
    const form = canvasElement.querySelector('form') as HTMLFormElement
    await expect(form.checkValidity()).toBe(false)
  },
}

export const MagicLink: Story = {
  render: () => `
    <div style="max-width: 360px; display: grid; gap: 16px">
      <p class="y2-overline">Magic link</p>
      <form method="post" action="/auth/magic-link" novalidate style="display: grid; gap: 12px">
        <div class="y2-field">
          <label class="y2-label" for="ml-email">Email</label>
          <input class="y2-input" id="ml-email" name="email" type="email" autocomplete="email" required>
        </div>
        <button type="submit" class="y2-button" data-y2-variant="primary">Send sign-in link</button>
      </form>
      <div class="y2-alert" data-y2-variant="info" role="status">
        <div>
          <p class="y2-alert-title">Check your email</p>
          <p class="y2-alert-description">We sent a sign-in link. It expires in 15 minutes.</p>
        </div>
      </div>
      <div class="y2-alert" data-y2-variant="danger" role="alert">
        <div>
          <p class="y2-alert-title">Link expired</p>
          <p class="y2-alert-description">Request a new sign-in link.</p>
        </div>
      </div>
    </div>`,
  play: async ({ canvasElement }) => {
    const form = canvasElement.querySelector('form') as HTMLFormElement
    await expect(form.checkValidity()).toBe(false)
  },
}

export const OAuth: Story = {
  render: () => `
    <div style="max-width: 360px; display: grid; gap: 12px">
      <p class="y2-overline">OAuth</p>
      <button type="button" class="y2-button" data-y2-variant="secondary" style="justify-content: center; gap: 8px">
        ${github} Continue with GitHub
      </button>
      <button type="button" class="y2-button" data-y2-variant="secondary" style="justify-content: center; gap: 8px">
        ${google} Continue with Google
      </button>
      <button type="button" class="y2-button" data-y2-variant="secondary" disabled aria-busy="true" style="justify-content: center; gap: 8px">
        ${spinner} Connecting to GitHub…
      </button>
      <div class="y2-alert" data-y2-variant="danger" role="alert">
        <div>
          <p class="y2-alert-title">Could not sign in</p>
          <p class="y2-alert-description">The provider did not return a valid account.</p>
        </div>
      </div>
    </div>`,
  play: async ({ canvasElement }) => {
    const buttons = Array.from(canvasElement.querySelectorAll('button')) as HTMLElement[]
    await expect(buttons.length).toBe(3)
  },
}

export const Passkeys: Story = {
  render: () => `
    <div style="max-width: 360px; display: grid; gap: 12px">
      <p class="y2-overline">Passkeys</p>
      <button type="button" class="y2-button" data-y2-variant="primary" style="justify-content: center; gap: 8px">
        ${key} Sign in with a passkey
      </button>
      <div class="y2-alert" data-y2-variant="info" role="status">
        <div>
          <p class="y2-alert-title">Passkeys not supported</p>
          <p class="y2-alert-description">Your browser or device does not support passkeys. Use email and password instead.</p>
        </div>
      </div>
      <div class="y2-alert" data-y2-variant="warning" role="status">
        <div>
          <p class="y2-alert-title">Cancelled</p>
          <p class="y2-alert-description">Passkey sign-in was cancelled. Try again.</p>
        </div>
      </div>
      <div class="y2-alert" data-y2-variant="danger" role="alert">
        <div>
          <p class="y2-alert-title">Could not sign in</p>
          <p class="y2-alert-description">The passkey could not be verified.</p>
        </div>
      </div>
    </div>`,
  play: async ({ canvasElement }) => {
    const button = canvasElement.querySelector('button') as HTMLElement
    await expect(button.textContent).toContain('passkey')
  },
}

export const ForgotReset: Story = {
  render: () => `
    <div style="max-width: 360px; display: grid; gap: 16px">
      <p class="y2-overline">Forgot password</p>
      <form method="post" action="/auth/forgot" novalidate style="display: grid; gap: 12px">
        <div class="y2-field">
          <label class="y2-label" for="fr-email">Email</label>
          <input class="y2-input" id="fr-email" name="email" type="email" autocomplete="email" required>
        </div>
        <button type="submit" class="y2-button" data-y2-variant="primary">Send reset link</button>
      </form>
      <div class="y2-alert" data-y2-variant="info" role="status">
        <div>
          <p class="y2-alert-title">Check your email</p>
          <p class="y2-alert-description">If an account exists, a reset link was sent.</p>
        </div>
      </div>
      <p class="y2-overline">Reset password</p>
      <form method="post" action="/auth/reset" novalidate style="display: grid; gap: 12px">
        ${passwordField('rp-password', 'password', 'new-password', 'New password')}
        ${passwordField('rp-confirm', 'passwordConfirm', 'new-password', 'Confirm password')}
        <button type="submit" class="y2-button" data-y2-variant="primary">Reset password</button>
      </form>
      <div class="y2-alert" data-y2-variant="success" role="status">
        <div>
          <p class="y2-alert-title">Password reset</p>
          <p class="y2-alert-description">You can now sign in with your new password.</p>
        </div>
      </div>
      <div class="y2-alert" data-y2-variant="danger" role="alert">
        <div>
          <p class="y2-alert-title">Reset link expired</p>
          <p class="y2-alert-description">Request a new reset link.</p>
        </div>
      </div>
    </div>`,
  play: async ({ canvasElement }) => {
    const roots = Array.from(canvasElement.querySelectorAll('.y2-password-input')) as HTMLElement[]
    for (const root of roots) enhance(canvasElement, root)
    await expect(roots.length).toBe(2)
  },
}

export const SessionStates: Story = {
  render: () => `
    <div style="max-width: 360px; display: grid; gap: 16px">
      <p class="y2-overline">Signed in (loading)</p>
      <div style="display: flex; align-items: center; gap: 8px">
        <span class="y2-avatar" data-y2-size="sm"><span class="y2-avatar-fallback" aria-hidden="true">MM</span></span>
        <span class="y2-text" data-y2-size="sm" data-y2-tone="muted">Loading session…</span>
        ${spinner}
      </div>
      <p class="y2-overline">Session expired</p>
      <div class="y2-alert" data-y2-variant="danger" role="alert">
        <div>
          <p class="y2-alert-title">Session expired</p>
          <p class="y2-alert-description">Sign in again to continue.</p>
        </div>
      </div>
      <button type="button" class="y2-button" data-y2-variant="secondary">Retry</button>
      <p class="y2-overline">Signed out</p>
      <div style="display: flex; align-items: center; gap: 8px">
        <span class="y2-avatar" data-y2-size="sm"><span class="y2-avatar-fallback" aria-hidden="true">?</span></span>
        <span class="y2-text" data-y2-size="sm" data-y2-tone="muted">Not signed in</span>
      </div>
      <button type="button" class="y2-button" data-y2-variant="primary">Sign in</button>
    </div>`,
  play: async ({ canvasElement }) => {
    const avatar = canvasElement.querySelector('.y2-avatar') as HTMLElement
    await expect(avatar).not.toBeNull()
  },
}
