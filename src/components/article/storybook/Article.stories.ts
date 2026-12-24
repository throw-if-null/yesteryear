import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect } from 'storybook/test'
import { retroPalettes } from '../../../index.js'

const themes = retroPalettes.map(palette => ({ theme: 'retro', palette }))

function resolve(element: HTMLElement, property: string, value: string): string {
  const probe = document.createElement('span')
  probe.style.setProperty(property, value)
  element.after(probe)
  const resolved = getComputedStyle(probe).getPropertyValue(property)
  probe.remove()
  return resolved
}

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

const SVG = 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22100%22%20height%3D%2260%22%3E%3Crect%20width%3D%22100%22%20height%3D%2260%22%20fill%3D%22%23ccc%22%2F%3E%3C%2Fsvg%3E'

const meta = {
  title: 'Components/Article',
} satisfies Meta

export default meta
type Story = StoryObj

export const RenderedMarkdown: Story = {
  render: () => `
    <article class="y2-article">
      <h2>Rendered Markdown</h2>
      <p>A paragraph with a <a href="#x">link</a>, <strong>strong</strong>, <em>em</em>, <code>inline code</code>, <kbd>Ctrl</kbd>, <mark>mark</mark> and <abbr title="abbreviation">abbr</abbr>.</p>
      <ul>
        <li>first item
          <ul>
            <li>nested item</li>
          </ul>
        </li>
        <li>second item</li>
      </ul>
      <ol>
        <li>one</li>
        <li>two</li>
      </ol>
      <blockquote>
        <p>A quoted paragraph.</p>
      </blockquote>
      <table>
        <caption>Table caption</caption>
        <thead>
          <tr><th>Head</th></tr>
        </thead>
        <tbody>
          <tr><td>Cell</td></tr>
        </tbody>
      </table>
      <pre><code>const x = 1;
  indented</code></pre>
      <p><img src="${SVG}" alt="diagram"></p>
      <p>
        <picture>
          <source srcset="${SVG}">
          <img src="${SVG}" alt="picture">
        </picture>
      </p>
      <figure>
        <img src="${SVG}" alt="figure">
        <figcaption>Figure caption</figcaption>
      </figure>
      <details>
        <summary>Summary</summary>
        <p>Details body.</p>
      </details>
      <hr>
    </article>`,
  play: async ({ canvasElement, step }) => {
    const article = canvasElement.querySelector('.y2-article') as HTMLElement
    await step('root styles', async () => {
      const s = getComputedStyle(article)
      await expect(s.fontSize).toBe('16px')
      await expect(s.lineHeight).toBe('26.4px')
      await expect(s.overflowWrap).toBe('break-word')
    })
    await step('heading scale', async () => {
      const h2 = article.querySelector('h2') as HTMLElement
      const s = getComputedStyle(h2)
      await expect(s.fontSize).toBe('28px')
      await expect(s.fontFamily.toLowerCase()).toContain('space mono')
    })
    await step('paragraph rhythm', async () => {
      const p = article.querySelector('p') as HTMLElement
      await expect(getComputedStyle(p).marginBottom).toBe('16px')
    })
    await step('first/last child margins', async () => {
      const first = article.firstElementChild as HTMLElement
      const last = article.lastElementChild as HTMLElement
      await expect(getComputedStyle(first).marginTop).toBe('0px')
      await expect(getComputedStyle(last).marginBottom).toBe('0px')
    })
    await step('nested list margin', async () => {
      const nested = article.querySelector('ul ul') as HTMLElement
      await expect(getComputedStyle(nested).marginTop).toBe('8px')
      await expect(getComputedStyle(nested).marginBottom).toBe('0px')
    })
    await step('list marker color', async () => {
      const li = article.querySelector('li') as HTMLElement
      const marker = getComputedStyle(li, '::marker')
      await expect(marker.color).toBe(resolve(li, 'color', 'var(--y2-color-text-muted)'))
    })
    await step('link underline', async () => {
      const a = article.querySelector('a') as HTMLElement
      const s = getComputedStyle(a)
      await expect(s.textDecorationLine).toBe('underline')
      await expect(s.textDecorationThickness).toBe('2px')
      await expect(s.textDecorationColor).toBe(resolve(a, 'text-decoration-color', 'var(--y2-color-focus)'))
    })
    await step('link focus ring', async () => {
      const a = article.querySelector('a') as HTMLElement
      a.focus()
      const s = getComputedStyle(a)
      await expect(s.outlineStyle).toBe('solid')
      await expect(s.outlineWidth).toBe('2px')
      await expect(s.outlineOffset).toBe('2px')
      await expect(s.borderRadius).toBe('4px')
    })
    await step('inline code chip', async () => {
      const code = article.querySelector('p code') as HTMLElement
      const s = getComputedStyle(code)
      await expect(s.fontSize).toBe('14.4px')
      await expect(s.backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
      await expect(s.borderRadius).toBe('4px')
    })
    await step('pre overflow and code reset', async () => {
      const pre = article.querySelector('pre') as HTMLElement
      const code = pre.querySelector('code') as HTMLElement
      await expect(getComputedStyle(pre).overflowX).toBe('auto')
      await expect(getComputedStyle(code).fontSize).toBe(getComputedStyle(pre).fontSize)
      await expect(getComputedStyle(code).backgroundColor).toBe('rgba(0, 0, 0, 0)')
      await expect(getComputedStyle(code).paddingTop).toBe('0px')
    })
    await step('table cell wrap', async () => {
      const td = article.querySelector('td') as HTMLElement
      const th = article.querySelector('th') as HTMLElement
      await expect(getComputedStyle(td).padding).toBe('8px 12px')
      await expect(getComputedStyle(td).overflowWrap).toBe('anywhere')
      await expect(getComputedStyle(th).backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
      await expect(getComputedStyle(th).fontWeight).toBe('600')
    })
    await step('figcaption style', async () => {
      const fc = article.querySelector('figcaption') as HTMLElement
      await expect(getComputedStyle(fc).fontSize).toBe('14px')
      await expect(getComputedStyle(fc).marginTop).toBe('8px')
    })
    await step('summary focus ring', async () => {
      const summary = article.querySelector('summary') as HTMLElement
      summary.focus()
      const s = getComputedStyle(summary)
      await expect(s.cursor).toBe('pointer')
      await expect(s.fontWeight).toBe('600')
      await expect(s.outlineStyle).toBe('solid')
      await expect(s.outlineWidth).toBe('2px')
    })
    await step('mark colors', async () => {
      const mark = article.querySelector('mark') as HTMLElement
      const s = getComputedStyle(mark)
      await expect(s.backgroundColor).toBe(resolve(mark, 'background-color', 'var(--y2-color-highlight)'))
      await expect(s.color).toBe(resolve(mark, 'color', 'var(--y2-color-highlight-text)'))
    })
    await step('kbd chip', async () => {
      const kbd = article.querySelector('kbd') as HTMLElement
      const s = getComputedStyle(kbd)
      await expect(s.fontSize).toBe('12px')
      await expect(s.borderWidth).toBe('2px')
      await expect(s.borderRadius).toBe('4px')
    })
    await step('abbr dotted', async () => {
      const abbr = article.querySelector('abbr') as HTMLElement
      await expect(getComputedStyle(abbr).textDecorationLine).toBe('underline')
      await expect(getComputedStyle(abbr).textDecorationStyle).toBe('dotted')
    })
    await step('blockquote', async () => {
      const bq = article.querySelector('blockquote') as HTMLElement
      const s = getComputedStyle(bq)
      await expect(s.borderLeftWidth).toBe('4px')
      await expect(s.paddingLeft).toBe('16px')
    })
    await step('hr', async () => {
      const hr = article.querySelector('hr') as HTMLElement
      const s = getComputedStyle(hr)
      await expect(s.borderTopWidth).toBe('1px')
      await expect(s.marginTop).toBe('24px')
    })
    await step('details open summary', async () => {
      const details = article.querySelector('details') as HTMLElement
      const summary = details.querySelector('summary') as HTMLElement
      details.setAttribute('open', '')
      await expect(getComputedStyle(summary).marginBottom).toBe('8px')
    })
    await step('img responsive', async () => {
      const img = article.querySelector('img') as HTMLElement
      await expect(getComputedStyle(img).display).toBe('block')
      await expect(getComputedStyle(img).maxWidth).toBe('100%')
    })
  },
}

export const WideContent: Story = {
  render: () => `
    <article class="y2-article" style="width: 320px">
      <p>https://example.com/very/long/path/that/should/wrap/instead/of/overflowing/the/containing/block</p>
      <table>
        <tr><td>SupercalifragilisticexpialidociousSupercalifragilisticexpialidocious</td></tr>
      </table>
      <pre tabindex="0"><code>const veryLongLine = "this is a very long line that should scroll inside the pre element and never overflow the page layout horizontally at all";</code></pre>
    </article>`,
  play: async ({ canvasElement }) => {
    const article = canvasElement.querySelector('.y2-article') as HTMLElement
    await expect(article.scrollWidth).toBeLessThanOrEqual(article.clientWidth)
    const pre = article.querySelector('pre') as HTMLElement
    await expect(pre.scrollWidth).toBeGreaterThan(pre.clientWidth)
  },
}

export const Composition: Story = {
  render: () => `
    <article class="y2-article">
      <figure>
        <img src="${SVG}" alt="raw">
        <figcaption>Raw figure caption</figcaption>
      </figure>
      <figure class="y2-figure">
        <img src="${SVG}" alt="composed">
        <figcaption>Composed figure caption</figcaption>
      </figure>
      <pre><code>raw code</code></pre>
      <pre class="y2-code-block"><code>composed code</code></pre>
      <p>tail</p>
    </article>`,
  play: async ({ canvasElement, step }) => {
    const article = canvasElement.querySelector('.y2-article') as HTMLElement
    await step('composition roots bottom margin only', async () => {
      const composedFigure = article.querySelector('figure.y2-figure') as HTMLElement
      await expect(getComputedStyle(composedFigure).marginBottom).toBe('16px')
      const composedPre = article.querySelector('pre.y2-code-block') as HTMLElement
      await expect(getComputedStyle(composedPre).marginBottom).toBe('16px')
    })
    await step('composed figcaption unstyled', async () => {
      const fc = article.querySelector('figure.y2-figure figcaption') as HTMLElement
      await expect(getComputedStyle(fc).marginTop).toBe('0px')
    })
    await step('composed code unstyled', async () => {
      const code = article.querySelector('pre.y2-code-block code') as HTMLElement
      const s = getComputedStyle(code)
      await expect(s.backgroundColor).toBe('rgba(0, 0, 0, 0)')
      await expect(s.borderTopWidth).toBe('0px')
      await expect(s.paddingTop).toBe('0px')
    })
    await step('raw siblings styled', async () => {
      const fc = article.querySelector('figure:not(.y2-figure) figcaption') as HTMLElement
      await expect(getComputedStyle(fc).marginTop).toBe('8px')
      const code = article.querySelector('pre:not(.y2-code-block) code') as HTMLElement
      await expect(getComputedStyle(code).whiteSpace).toBe('pre')
    })
    await inEachTheme(article, async (copy, theme) => {
      await expect(getComputedStyle(copy).fontSize, theme).toBe('16px')
    })
  },
}