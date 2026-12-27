import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect } from 'storybook/test'
import { retroPalettes } from '../../../index.js'

// The attributes of the three retro palettes.
const themes = retroPalettes.map(palette => ({ theme: 'retro', palette }))

// The computed value of `property` for `value`, such as a token, in the theme of `element`.
function resolve(element: HTMLElement, property: string, value: string): string {
  const probe = document.createElement('span')
  probe.style.setProperty(property, value)
  element.after(probe)
  const resolved = getComputedStyle(probe).getPropertyValue(property)
  probe.remove()
  return resolved
}

// Runs `check` on a copy of `element` in each theme, inside a scope with the theme's attributes.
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

const line = (d: string) => `<svg class="y2-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
  <path d="${d}"></path>
</svg>`

const noteIcon = line('M12 8V12M12 16H12.01M21 12A9 9 0 1 1 3 12A9 9 0 0 1 21 12')
const tipIcon = line('M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.6.5 1 1.5 1 2.5h6c0-1 .4-2 1-2.5A6 6 0 0 0 12 3z')
const warningIcon = line('M10.3 4.3L2.8 17a2 2 0 0 0 1.7 3h15a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01')
const dangerIcon = line('M6 6L18 18M18 6L6 18')

const meta = {
  title: 'Components/Callout',
} satisfies Meta

export default meta
type Story = StoryObj

export const Note: Story = {
  render: () => `
    <div style="display: flex; gap: 8px; flex-wrap: wrap">
      <div class="y2-callout" style="max-width: 320px">
        <div>
          <p class="y2-callout-title">Note</p>
          <p>The bare class and the explicit info variant are the same callout.</p>
        </div>
      </div>
      <div class="y2-callout" data-y2-variant="info" style="max-width: 320px">
        <div>
          <p class="y2-callout-title">Note</p>
          <p>The bare class and the explicit info variant are the same callout.</p>
        </div>
      </div>
    </div>`,
  play: async ({ canvas }) => {
    const callouts = canvas.getAllByText('Note', { selector: '.y2-callout-title' }).map(title => title.closest('.y2-callout') as HTMLElement)
    const defined = [
      'background-color', 'color', 'border-top-width', 'border-top-style', 'border-top-color',
      'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'border-radius',
    ]
    const [bare, explicit] = callouts.map(callout => getComputedStyle(callout))
    const differences = defined.filter(property => bare.getPropertyValue(property) !== explicit.getPropertyValue(property))
    await expect(differences).toEqual([])
  },
}

export const Tip: Story = {
  render: () => `
    <div class="y2-callout" data-y2-variant="tip" style="max-width: 360px">
      <span class="y2-callout-icon" aria-hidden="true">${tipIcon}</span>
      <div>
        <p class="y2-callout-title">Tip</p>
        <p>Pass <code>--y2-figure-focal-point</code> to steer the crop of a tall image.</p>
      </div>
    </div>`,
}

export const Warning: Story = {
  render: () => `
    <div class="y2-callout" data-y2-variant="warning" style="max-width: 360px">
      <span class="y2-callout-icon" aria-hidden="true">${warningIcon}</span>
      <div>
        <p class="y2-callout-title">Warning</p>
        <p>The <code>data-palette</code> attribute must be on the root element before first paint.</p>
      </div>
    </div>`,
}

export const Danger: Story = {
  render: () => `
    <div class="y2-callout" data-y2-variant="danger" style="max-width: 360px">
      <span class="y2-callout-icon" aria-hidden="true">${dangerIcon}</span>
      <div>
        <p class="y2-callout-title">Danger</p>
        <p>Do not mount two controllers on the same root; the second create call throws.</p>
      </div>
    </div>`,
}

export const WithoutIcon: Story = {
  render: () => `
    <div class="y2-callout" style="max-width: 360px">
      <div>
        <p class="y2-callout-title">Note</p>
        <p>The content wrapper is the only child, so it spans both grid tracks.</p>
      </div>
    </div>`,
}

export const WithoutTitle: Story = {
  render: () => `
    <div class="y2-callout" data-y2-variant="warning" style="max-width: 360px">
      <span class="y2-callout-icon" aria-hidden="true">${warningIcon}</span>
      <p>The title is optional; the icon column keeps its width either way.</p>
    </div>`,
}

export const RichContent: Story = {
  render: () => `
    <div style="width: 360px">
      <div class="y2-callout" data-y2-variant="tip">
        <span class="y2-callout-icon" aria-hidden="true">${tipIcon}</span>
        <div>
          <p class="y2-callout-title">Editing tips</p>
          <p>Wrap a selection with <code>**bold**</code> or link the <a href="#rich">style guide</a>. Thisisaverylongunbrokenwordthatmustwrapwithoutoverflowingthecalloutanditkeepsgoing.</p>
          <ul>
            <li>one
              <ul>
                <li>nested</li>
              </ul>
            </li>
            <li>two</li>
          </ul>
          <pre tabindex="0"><code>const veryLongLine = "a long line of code that must scroll inside the pre instead of widening the callout"</code></pre>
        </div>
      </div>
    </div>`,
  play: async ({ canvasElement, step }) => {
    const callout = canvasElement.querySelector('.y2-callout') as HTMLElement
    const pre = callout.querySelector('pre') as HTMLElement
    const code = callout.querySelector('p code') as HTMLElement
    const link = callout.querySelector('a') as HTMLElement
    await step('rich content does not overflow', async () => {
      await expect(callout.scrollWidth).toBeLessThanOrEqual(callout.clientWidth)
    })
    await step('a raw pre scrolls its own long lines', async () => {
      await expect(getComputedStyle(pre).overflowX).toBe('auto')
    })
    await step('inline code chip', async () => {
      await expect(getComputedStyle(code).backgroundColor).toBe(resolve(code, 'background-color', 'var(--y2-color-surface-raised)'))
    })
    await step('link underline in the callout color', async () => {
      await expect(getComputedStyle(link).textDecorationLine).toBe('underline')
      await expect(getComputedStyle(link).color).toBe(getComputedStyle(callout).color)
    })
    await step('the last block leaves the padding as its bottom space', async () => {
      await expect(getComputedStyle(pre).marginBottom).toBe('0px')
    })
  },
}

export const InsideArticle: Story = {
  render: () => `
    <article class="y2-article" style="max-width: 560px">
      <h3>Publishing a post</h3>
      <p>The body text keeps the article rhythm above and below the callout.</p>
      <div class="y2-callout" data-y2-variant="warning">
        <span class="y2-callout-icon" aria-hidden="true">${warningIcon}</span>
        <div>
          <p class="y2-callout-title">Warning</p>
          <p>A published post is public. Check the <a href="#inside">copy once more</a> before you publish.</p>
          <p>The callout keeps its own rhythm for every body paragraph.</p>
        </div>
      </div>
      <p>After the callout the article rhythm continues unchanged.</p>
    </article>`,
  play: async ({ canvasElement, step }) => {
    const article = canvasElement.querySelector('.y2-article') as HTMLElement
    const callout = article.querySelector('.y2-callout') as HTMLElement
    const title = callout.querySelector('.y2-callout-title') as HTMLElement
    const firstBody = callout.querySelector('.y2-callout-title + p') as HTMLElement
    const lastBody = callout.querySelector('div > p:last-child') as HTMLElement
    const link = callout.querySelector('a') as HTMLElement
    await step('the article gives the callout its bottom block margin', async () => {
      await expect(getComputedStyle(callout).marginBottom).toBe('16px')
    })
    await step('the callout owns its internal rhythm, not the article', async () => {
      await expect(getComputedStyle(firstBody).marginBottom).toBe('12px')
      await expect(getComputedStyle(title).marginBottom).toBe('8px')
      await expect(getComputedStyle(lastBody).marginBottom).toBe('0px')
    })
    await step('the callout owns its link color, not the article', async () => {
      await expect(getComputedStyle(link).textDecorationColor).toBe(getComputedStyle(callout).color)
    })
  },
}

export const LongText: Story = {
  render: () => `
    <div style="width: 320px">
      <div class="y2-callout" data-y2-variant="danger">
        <span class="y2-callout-icon" aria-hidden="true">${dangerIcon}</span>
        <div>
          <p class="y2-callout-title">Danger</p>
          <p>Thisisaverylongunbrokenwordthatmustwrapwithoutoverflowingthecontaineranditkeepsgoingandgoingandgoing.</p>
        </div>
      </div>
    </div>`,
  play: async ({ canvasElement }) => {
    const callout = canvasElement.querySelector('.y2-callout') as HTMLElement
    await expect(callout.scrollWidth).toBeLessThanOrEqual(callout.clientWidth)
  },
}

export const Variants: Story = {
  render: () => `
    <div style="display: grid; gap: 12px; max-width: 360px">
      <div class="y2-callout" data-y2-variant="info">
        <span class="y2-callout-icon" aria-hidden="true">${noteIcon}</span>
        <div>
          <p class="y2-callout-title">Note</p>
          <p>The info callout keeps the raised surface and the border.</p>
          <p>Its body paragraphs keep the callout's own rhythm.</p>
        </div>
      </div>
      <div class="y2-callout" data-y2-variant="tip">
        <span class="y2-callout-icon" aria-hidden="true">${tipIcon}</span>
        <div>
          <p class="y2-callout-title">Tip</p>
          <p>The tip callout is the accent surface.</p>
        </div>
      </div>
      <div class="y2-callout" data-y2-variant="warning">
        <span class="y2-callout-icon" aria-hidden="true">${warningIcon}</span>
        <div>
          <p class="y2-callout-title">Warning</p>
          <p>The warning callout is the highlight surface.</p>
        </div>
      </div>
      <div class="y2-callout" data-y2-variant="danger">
        <span class="y2-callout-icon" aria-hidden="true">${dangerIcon}</span>
        <div>
          <p class="y2-callout-title">Danger</p>
          <p>The danger callout is the danger surface.</p>
        </div>
      </div>
    </div>`,
  play: async ({ canvasElement, step }) => {
    const callouts = Array.from(canvasElement.querySelectorAll('.y2-callout')) as HTMLElement[]
    await step('variant paints resolve to tokens', async () => {
      const pairs = [
        [callouts[0], '--y2-color-surface-raised', '--y2-color-text'],
        [callouts[1], '--y2-color-accent', '--y2-color-accent-text'],
        [callouts[2], '--y2-color-highlight', '--y2-color-highlight-text'],
        [callouts[3], '--y2-color-danger', '--y2-color-danger-text'],
      ] as const
      for (const [el, bg, fg] of pairs) {
        const look = getComputedStyle(el)
        await expect(look.backgroundColor).toBe(resolve(el, 'background-color', `var(${bg})`))
        await expect(look.color).toBe(resolve(el, 'color', `var(${fg})`))
      }
    })
    await step('variant borders', async () => {
      await expect(getComputedStyle(callouts[0]).borderTopWidth).not.toBe('0px')
      for (const el of callouts.slice(1)) {
        await expect(getComputedStyle(el).borderTopWidth).toBe('0px')
      }
    })
    await step('icon layout', async () => {
      for (const el of callouts) {
        const icon = el.querySelector('.y2-callout-icon') as HTMLElement
        await expect(getComputedStyle(icon).display).toBe('flex')
        await expect(getComputedStyle(icon).flexShrink).toBe('0')
      }
    })
    await step('icon inherits currentColor', async () => {
      for (const el of callouts) {
        const icon = el.querySelector('.y2-callout-icon') as HTMLElement
        await expect(getComputedStyle(icon).color).toBe(getComputedStyle(el).color)
      }
    })
    await step('title and body rhythm', async () => {
      const title = callouts[0].querySelector('.y2-callout-title') as HTMLElement
      const body = callouts[0].querySelector('.y2-callout-title + p') as HTMLElement
      const ts = getComputedStyle(title)
      await expect(ts.fontWeight).toBe('700')
      await expect(ts.fontSize).toBe('14px')
      await expect(ts.marginBottom).toBe('8px')
      await expect(getComputedStyle(body).marginBottom).toBe('12px')
    })
    await step('one variant in every palette', async () => {
      await inEachTheme(callouts[3], async (copy, theme) => {
        const look = getComputedStyle(copy)
        await expect(look.backgroundColor, theme).toBe(resolve(copy, 'background-color', 'var(--y2-color-danger)'))
        await expect(look.color, theme).toBe(resolve(copy, 'color', 'var(--y2-color-danger-text)'))
      })
    })
  },
}
