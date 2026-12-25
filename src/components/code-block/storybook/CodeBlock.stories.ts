import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect, userEvent } from 'storybook/test'
import { createCodeBlock, retroPalettes } from '../../../index.js'

const codeSample = `<span class="y2-code-block-line"><span data-y2-token="keyword">const</span> x = <span data-y2-token="number">1</span></span>
<span class="y2-code-block-line"><span data-y2-token="keyword">const</span> y = <span data-y2-token="number">2</span></span>`

function block(extra = '', body = codeSample) {
  return `<div class="y2-code-block" ${extra}>
  <pre class="y2-code-block-pre"><code class="y2-code-block-code">${body}</code></pre>
</div>`
}

const owned = new WeakMap<Element, { destroy(): void }[]>()
function own<T extends { destroy(): void }>(mount: Element, handle: T): T {
  owned.set(mount, [...(owned.get(mount) ?? []), handle])
  return handle
}
function destroyOwned(mount: Element): void {
  for (const handle of owned.get(mount) ?? []) handle.destroy()
  owned.delete(mount)
}
function enhance(mount: Element, root: HTMLElement): ReturnType<typeof createCodeBlock> {
  return own(mount, createCodeBlock(root))
}
function resolve(element: HTMLElement, property: string, value: string): string {
  const probe = document.createElement('span')
  probe.style.setProperty(property, value)
  element.after(probe)
  const resolved = getComputedStyle(probe).getPropertyValue(property)
  probe.remove()
  return resolved
}
const themes = retroPalettes.map(palette => ({ theme: 'retro', palette }))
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

const copyIcon = `<svg class="y2-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true" focusable="false"><path d="M11 9H17A2 2 0 0 1 19 11V17A2 2 0 0 1 17 19H11A2 2 0 0 1 9 17V11A2 2 0 0 1 11 9ZM5 15V7A2 2 0 0 1 7 5H15"></path></svg>`
const checkIcon = `<svg class="y2-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true" focusable="false"><path d="M5 12.5L9.5 17 19 7.5"></path></svg>`

const meta = {
  title: 'Components/CodeBlock',
  beforeEach: ({ canvasElement }) => () => destroyOwned(canvasElement),
} satisfies Meta

export default meta
type Story = StoryObj

export const Plain: Story = {
  render: () => block(),
}

export const LanguageLabel: Story = {
  render: () => `<div class="y2-code-block">
  <div class="y2-code-block-header">
    <span class="y2-code-block-language">TypeScript</span>
  </div>
  <pre class="y2-code-block-pre"><code class="y2-code-block-code">${codeSample}</code></pre>
</div>`,
  play: async ({ canvasElement, step }) => {
    await step('code-block-language: quiet label style', async () => {
      const label = canvasElement.querySelector('.y2-code-block-language') as HTMLElement
      const style = getComputedStyle(label)
      await expect(style.fontFamily).toMatch(/Space Mono/)
      await expect(style.color).toBe(resolve(label, 'color', 'var(--y2-color-text-muted)'))
    })
  },
}

export const TitleBar: Story = {
  render: () => `<div class="y2-code-block">
  <div class="y2-code-block-header">
    <span class="y2-code-block-title">example.ts</span>
    <span class="y2-code-block-language">TypeScript</span>
  </div>
  <pre class="y2-code-block-pre"><code class="y2-code-block-code">${codeSample}</code></pre>
</div>`,
}

export const LongFilename: Story = {
  render: () => `<div class="y2-code-block" style="width: 200px">
  <div class="y2-code-block-header">
    <span class="y2-code-block-title">a-very-long-filename-that-should-truncate-with-an-ellipsis-because-it-does-not-fit.ts</span>
  </div>
  <pre class="y2-code-block-pre"><code class="y2-code-block-code">${codeSample}</code></pre>
</div>`,
  play: async ({ canvasElement, step }) => {
    await step('code-block-title: a long filename truncates with an ellipsis', async () => {
      const title = canvasElement.querySelector('.y2-code-block-title') as HTMLElement
      const style = getComputedStyle(title)
      await expect(style.fontFamily).toMatch(/Space Mono/)
      await expect(style.fontWeight).toBe('600')
      await expect(style.textOverflow).toBe('ellipsis')
      await expect(title.scrollWidth).toBeGreaterThan(title.clientWidth)
    })
  },
}

export const LineNumbers: Story = {
  render: () => block('data-y2-line-numbers'),
  play: async ({ canvasElement, step }) => {
    await step('code-block-line-numbers: the gutter shows numbers', async () => {
      const line = canvasElement.querySelector('.y2-code-block-line') as HTMLElement
      const content = getComputedStyle(line, '::before').content
      await expect(content).not.toBe('none')
      await expect(content).not.toBe('""')
    })
  },
}

export const HighlightedLines: Story = {
  render: () => `<div class="y2-code-block">
  <pre class="y2-code-block-pre"><code class="y2-code-block-code"><span class="y2-code-block-line" data-y2-highlight><span data-y2-token="keyword">const</span> x = <span data-y2-token="number">1</span></span>
<span class="y2-code-block-line"><span data-y2-token="keyword">const</span> y = <span data-y2-token="number">2</span></span></code></pre>
</div>`,
  play: async ({ canvasElement, step }) => {
    await step('code-block-highlight: a highlighted line shows the highlight tokens', async () => {
      const line = canvasElement.querySelector('.y2-code-block-line[data-y2-highlight]') as HTMLElement
      const look = getComputedStyle(line)
      await expect(look.backgroundColor).toBe(resolve(line, 'background-color', 'var(--y2-color-highlight)'))
      await expect(look.color).toBe(resolve(line, 'color', 'var(--y2-color-highlight-text)'))
    })
  },
}

export const SyntaxTokens: Story = {
  render: () => block('', `<span class="y2-code-block-line"><span data-y2-token="keyword">const</span> s = <span data-y2-token="string">"hi"</span> <span data-y2-token="comment">// note</span></span>`),
  play: async ({ canvasElement, step }) => {
    await step('code-block-tokens: token colors resolve to semantic tokens', async () => {
      const keyword = canvasElement.querySelector('[data-y2-token="keyword"]') as HTMLElement
      await inEachTheme(keyword.parentElement!, async (copy, theme) => {
        const kw = copy.querySelector('[data-y2-token="keyword"]') as HTMLElement
        await expect(getComputedStyle(kw).color, theme).toBe(resolve(kw, 'color', 'var(--y2-color-code-keyword)'))
      })
      const comment = canvasElement.querySelector('[data-y2-token="comment"]') as HTMLElement
      await inEachTheme(comment.parentElement!, async (copy, theme) => {
        const c = copy.querySelector('[data-y2-token="comment"]') as HTMLElement
        await expect(getComputedStyle(c).fontStyle, theme).toBe('italic')
      })
    })
  },
}

export const UnknownToken: Story = {
  render: () => block('', `<span class="y2-code-block-line"><span data-y2-token="foo">bar</span></span>`),
  play: async ({ canvasElement, step }) => {
    await step('code-block-unknown-token: unknown token inherits the code color', async () => {
      const span = canvasElement.querySelector('[data-y2-token="foo"]') as HTMLElement
      await expect(getComputedStyle(span).color).toBe(resolve(span, 'color', 'var(--y2-color-text)'))
    })
  },
}

export const WrapToggle: Story = {
  render: () => `<div class="y2-code-block">
  <div class="y2-code-block-header">
    <div class="y2-code-block-actions">
      <button type="button" class="y2-button y2-code-block-wrap" data-y2-variant="ghost" data-y2-size="sm" aria-pressed="false">Wrap</button>
    </div>
  </div>
  <pre class="y2-code-block-pre"><code class="y2-code-block-code">${codeSample}</code></pre>
</div>`,
  play: async ({ canvas, canvasElement, context, step }) => {
    const root = canvasElement.querySelector('.y2-code-block') as HTMLElement
    const wrap = canvas.getByRole('button', { name: 'Wrap' })
    const pre = canvasElement.querySelector('.y2-code-block-pre') as HTMLElement
    enhance(context.canvasElement, root)
    await step('code-block-wrap: click flips aria-pressed, data-y2-wrap and white-space', async () => {
      await expect(getComputedStyle(wrap).flexShrink).toBe('0')
      await expect(wrap).toHaveAttribute('aria-pressed', 'false')
      await userEvent.click(wrap)
      await expect(wrap).toHaveAttribute('aria-pressed', 'true')
      await expect(root).toHaveAttribute('data-y2-wrap', '')
      await expect(getComputedStyle(pre).whiteSpace).toBe('pre-wrap')
    })
  },
}

export const WrapPreset: Story = {
  render: () => `<div class="y2-code-block" data-y2-wrap>
  <pre class="y2-code-block-pre"><code class="y2-code-block-code">${codeSample}</code></pre>
</div>`,
}

export const CopySuccess: Story = {
  render: () => `<div class="y2-code-block">
  <div class="y2-code-block-header">
    <div class="y2-code-block-actions">
      <button type="button" class="y2-button y2-code-block-copy" data-y2-variant="ghost" data-y2-size="sm">Copy</button>
      <span class="y2-code-block-status" role="status" aria-live="polite" aria-atomic="true"></span>
    </div>
  </div>
  <pre class="y2-code-block-pre"><code class="y2-code-block-code"><span class="y2-code-block-line"><span data-y2-token="keyword">const</span> x = <span data-y2-token="number">1</span></span></code></pre>
</div>`,
  play: async ({ canvas, canvasElement, context, step }) => {
    const root = canvasElement.querySelector('.y2-code-block') as HTMLElement
    const copy = canvas.getByRole('button', { name: 'Copy' })
    const status = canvas.getByRole('status')
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { (window as unknown as { __copied?: string }).__copied = text } }, configurable: true, writable: true })
    enhance(context.canvasElement, root)
    await step('code-block-copy-success: click writes Copied to the status region', async () => {
      await expect(getComputedStyle(copy).flexShrink).toBe('0')
      await expect(getComputedStyle(status).color).toBe(resolve(status, 'color', 'var(--y2-color-text-muted)'))
      await userEvent.click(copy)
      await expect(status).toHaveTextContent('Copied')
    })
  },
}

export const CopyFailure: Story = {
  render: () => `<div class="y2-code-block">
  <div class="y2-code-block-header">
    <div class="y2-code-block-actions">
      <button type="button" class="y2-button y2-code-block-copy" data-y2-variant="ghost" data-y2-size="sm">Copy</button>
      <span class="y2-code-block-status" role="status" aria-live="polite" aria-atomic="true"></span>
    </div>
  </div>
  <pre class="y2-code-block-pre"><code class="y2-code-block-code"><span class="y2-code-block-line"><span data-y2-token="keyword">const</span> x = <span data-y2-token="number">1</span></span></code></pre>
</div>`,
  play: async ({ canvas, canvasElement, context, step }) => {
    const root = canvasElement.querySelector('.y2-code-block') as HTMLElement
    const copy = canvas.getByRole('button', { name: 'Copy' })
    const status = canvas.getByRole('status')
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { throw new Error('denied') } }, configurable: true, writable: true })
    enhance(context.canvasElement, root)
    await step('code-block-copy-failure: a rejected write writes Copy failed', async () => {
      await userEvent.click(copy)
      await expect(status).toHaveTextContent('Copy failed')
    })
  },
}

export const Unenhanced: Story = {
  render: () => `<div class="y2-code-block">
  <div class="y2-code-block-header">
    <span class="y2-code-block-title">example.ts</span>
    <div class="y2-code-block-actions">
      <button type="button" class="y2-button y2-code-block-wrap" data-y2-variant="ghost" data-y2-size="sm" aria-pressed="false">Wrap</button>
      <button type="button" class="y2-button y2-code-block-copy" data-y2-variant="ghost" data-y2-size="sm">Copy</button>
      <span class="y2-code-block-status" role="status" aria-live="polite" aria-atomic="true"></span>
    </div>
  </div>
  <pre class="y2-code-block-pre"><code class="y2-code-block-code">${codeSample}</code></pre>
</div>`,
}

export const IconActions: Story = {
  render: () => `<div class="y2-code-block">
  <div class="y2-code-block-header">
    <div class="y2-code-block-actions">
      <button type="button" class="y2-button y2-code-block-wrap" data-y2-variant="ghost" data-y2-size="icon-sm" aria-pressed="false" aria-label="Wrap lines">${copyIcon}</button>
      <button type="button" class="y2-button y2-code-block-copy" data-y2-variant="ghost" data-y2-size="icon-sm" aria-label="Copy code">${checkIcon}</button>
      <span class="y2-code-block-status" role="status" aria-live="polite" aria-atomic="true"></span>
    </div>
  </div>
  <pre class="y2-code-block-pre"><code class="y2-code-block-code">${codeSample}</code></pre>
</div>`,
}

export const Canonical: Story = {
  render: () => `<div class="y2-code-block" data-y2-line-numbers>
  <div class="y2-code-block-header">
    <span class="y2-code-block-title">example.ts</span>
    <span class="y2-code-block-language">TypeScript</span>
    <div class="y2-code-block-actions">
      <button type="button" class="y2-button y2-code-block-wrap" data-y2-variant="ghost" data-y2-size="sm" aria-pressed="false">Wrap</button>
      <button type="button" class="y2-button y2-code-block-copy" data-y2-variant="ghost" data-y2-size="sm">Copy</button>
      <span class="y2-code-block-status" role="status" aria-live="polite" aria-atomic="true"></span>
    </div>
  </div>
  <pre class="y2-code-block-pre"><code class="y2-code-block-code">${codeSample}</code></pre>
</div>`,
}
