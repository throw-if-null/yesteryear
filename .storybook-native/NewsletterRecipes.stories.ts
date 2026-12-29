import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect } from 'storybook/test'

const spinner = `<span class="y2-spinner" aria-hidden="true"></span>`

const meta = {
  title: 'Recipes/Newsletter',
} satisfies Meta

export default meta
type Story = StoryObj

export const Inline: Story = {
  render: () => `
    <div style="max-width: 480px">
      <form method="post" action="/newsletter/subscribe" novalidate style="display: flex; flex-wrap: wrap; gap: 8px; align-items: end">
        <div class="y2-field" style="flex: 1 1 240px">
          <label class="y2-label" for="nl-inline-email">Email</label>
          <input class="y2-input" id="nl-inline-email" name="email" type="email" autocomplete="email" required>
        </div>
        <button type="submit" class="y2-button" data-y2-variant="primary">Subscribe</button>
      </form>
    </div>`,
  play: async ({ canvas }) => {
    const form = document.querySelector('form') as HTMLFormElement
    await expect(form).not.toBeNull()
    const input = canvas.getByLabelText('Email') as unknown as HTMLInputElement
    await expect(input.type).toBe('email')
    await expect(input.required).toBe(true)
    await expect(input.autocomplete).toBe('email')
    const button = canvas.getByRole('button', { name: 'Subscribe' })
    await expect(button).not.toBeNull()
  },
}

export const Footer: Story = {
  render: () => `
    <div style="max-width: 420px; margin-inline: auto; display: grid; gap: 8px">
      <p class="y2-overline">Newsletter</p>
      <p class="y2-text" data-y2-size="sm" data-y2-tone="muted">Get the latest posts in your inbox.</p>
      <form method="post" action="/newsletter/subscribe" novalidate style="display: grid; gap: 8px">
        <div class="y2-field">
          <label class="y2-label" for="nl-footer-email">Email</label>
          <input class="y2-input" id="nl-footer-email" name="email" type="email" autocomplete="email" required
                 aria-describedby="nl-footer-error">
          <p class="y2-field-error" id="nl-footer-error">Enter an email address, like name@example.com.</p>
        </div>
        <div style="position: absolute; left: -9999px" aria-hidden="true">
          <label for="nl-footer-website">Website</label>
          <input type="text" id="nl-footer-website" name="website" tabindex="-1" autocomplete="off">
        </div>
        <button type="submit" class="y2-button" data-y2-variant="primary">Subscribe</button>
      </form>
      <p class="y2-text" data-y2-size="xs" data-y2-tone="muted">
        We only email you about new posts. Unsubscribe any time. See our privacy policy.
      </p>
    </div>`,
  play: async ({ canvas }) => {
    const input = canvas.getByLabelText('Email') as unknown as HTMLInputElement
    await expect(input.type).toBe('email')
    await expect(input.required).toBe(true)
    const honeypot = document.getElementById('nl-footer-website') as HTMLInputElement
    await expect(honeypot).not.toBeNull()
    await expect(honeypot.tabIndex).toBe(-1)
  },
}

export const InvalidEmail: Story = {
  render: () => `
    <div style="max-width: 360px; display: grid; gap: 8px">
      <form method="post" action="/newsletter/subscribe" novalidate style="display: grid; gap: 8px">
        <div class="y2-field">
          <label class="y2-label" for="nl-invalid-email">Email</label>
          <input class="y2-input" id="nl-invalid-email" name="email" type="email" autocomplete="email" required
                 aria-invalid="true" aria-describedby="nl-invalid-error">
          <p class="y2-field-error" id="nl-invalid-error">Enter a valid email address.</p>
        </div>
        <button type="submit" class="y2-button" data-y2-variant="primary">Subscribe</button>
      </form>
    </div>`,
  play: async ({ canvas }) => {
    const input = canvas.getByLabelText('Email') as unknown as HTMLInputElement
    await expect(input.getAttribute('aria-invalid')).toBe('true')
    const error = canvas.getByText('Enter a valid email address.')
    await expect(error).not.toBeNull()
    const form = document.querySelector('form') as HTMLFormElement
    await expect(form.checkValidity()).toBe(false)
  },
}

export const Submitting: Story = {
  render: () => `
    <div style="max-width: 360px; display: grid; gap: 8px">
      <form method="post" action="/newsletter/subscribe" novalidate style="display: grid; gap: 8px">
        <div class="y2-field">
          <label class="y2-label" for="nl-submitting-email">Email</label>
          <input class="y2-input" id="nl-submitting-email" name="email" type="email" autocomplete="email" required value="reader@example.com">
        </div>
        <button type="submit" class="y2-button" data-y2-variant="primary" disabled aria-busy="true">
          ${spinner} Subscribing…
        </button>
      </form>
    </div>`,
  play: async ({ canvas }) => {
    const button = canvas.getByRole('button', { name: /Subscribing/ }) as unknown as HTMLButtonElement
    await expect(button.disabled).toBe(true)
    await expect(button.getAttribute('aria-busy')).toBe('true')
    const spinnerEl = document.querySelector('.y2-spinner')
    await expect(spinnerEl).not.toBeNull()
  },
}

export const Success: Story = {
  render: () => `
    <div style="max-width: 360px; display: grid; gap: 8px">
      <div class="y2-alert" data-y2-variant="success" role="status">
        <div>
          <p class="y2-alert-title">Check your inbox</p>
          <p class="y2-alert-description">We sent a confirmation link. Confirm to finish subscribing.</p>
        </div>
      </div>
    </div>`,
  play: async ({ canvas }) => {
    const alert = canvas.getByRole('status')
    await expect(alert).not.toBeNull()
    await expect(canvas.getByText('Check your inbox')).not.toBeNull()
  },
}

export const ErrorWithRetry: Story = {
  render: () => `
    <div style="max-width: 360px; display: grid; gap: 8px">
      <div class="y2-alert" data-y2-variant="danger" role="alert">
        <div>
          <p class="y2-alert-title">Could not subscribe</p>
          <p class="y2-alert-description">Check your connection and try again.</p>
        </div>
      </div>
      <button type="button" class="y2-button" data-y2-variant="secondary">Retry</button>
    </div>`,
  play: async ({ canvas }) => {
    const alert = canvas.getByRole('alert')
    await expect(alert).not.toBeNull()
    await expect(canvas.getByText('Could not subscribe')).not.toBeNull()
    const retry = canvas.getByRole('button', { name: 'Retry' })
    await expect(retry).not.toBeNull()
  },
}

export const ConsentCheckbox: Story = {
  render: () => `
    <div style="max-width: 360px; display: grid; gap: 8px">
      <form method="post" action="/newsletter/subscribe" novalidate style="display: grid; gap: 8px">
        <div class="y2-field">
          <label class="y2-label" for="nl-consent-email">Email</label>
          <input class="y2-input" id="nl-consent-email" name="email" type="email" autocomplete="email" required>
        </div>
        <label class="y2-checkbox">
          <input type="checkbox" class="y2-checkbox-input" name="consent" required>
          <span>I agree to receive the newsletter and accept the privacy policy.</span>
        </label>
        <button type="submit" class="y2-button" data-y2-variant="primary">Subscribe</button>
      </form>
    </div>`,
  play: async ({ canvas }) => {
    const checkbox = canvas.getByRole('checkbox') as unknown as HTMLInputElement
    await expect(checkbox.required).toBe(true)
    const form = document.querySelector('form') as HTMLFormElement
    await expect(form.checkValidity()).toBe(false)
    checkbox.checked = true
    checkbox.dispatchEvent(new Event('change', { bubbles: true }))
    // email still empty, so invalid
    await expect(form.checkValidity()).toBe(false)
  },
}

export const Idle: Story = {
  render: () => `
    <div style="max-width: 360px; display: grid; gap: 8px">
      <p class="y2-overline">Newsletter</p>
      <form method="post" action="/newsletter/subscribe" novalidate style="display: grid; gap: 8px">
        <div class="y2-field">
          <label class="y2-label" for="nl-idle-email">Email</label>
          <input class="y2-input" id="nl-idle-email" name="email" type="email" autocomplete="email" required>
        </div>
        <button type="submit" class="y2-button" data-y2-variant="primary">Subscribe</button>
      </form>
    </div>`,
  play: async ({ canvas }) => {
    const input = canvas.getByLabelText('Email') as unknown as HTMLInputElement
    await expect(input.value).toBe('')
    const button = canvas.getByRole('button', { name: 'Subscribe' })
    await expect(button).not.toBeNull()
  },
}