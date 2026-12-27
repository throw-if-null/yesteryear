import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect } from 'storybook/test'
import { retroPalettes } from '../../../index.js'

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

const SVG = 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22100%22%20height%3D%2260%22%3E%3Crect%20width%3D%22100%22%20height%3D%2260%22%20fill%3D%22%23e5e7e9%22%2F%3E%3Ccircle%20cx%3D%2279%22%20cy%3D%2217%22%20r%3D%226%22%20fill%3D%22%239aa0a6%22%2F%3E%3Cpath%20d%3D%22M0%2060%20L30%2026%20L53%2047%20L70%2031%20L100%2060%20Z%22%20fill%3D%22%239aa0a6%22%2F%3E%3C%2Fsvg%3E'
const WIDE = 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22320%22%20height%3D%2260%22%3E%3Crect%20width%3D%22320%22%20height%3D%2260%22%20fill%3D%22%23e5e7e9%22%2F%3E%3Ccircle%20cx%3D%22252%22%20cy%3D%2217%22%20r%3D%226%22%20fill%3D%22%239aa0a6%22%2F%3E%3Cpath%20d%3D%22M0%2060%20L96%2026%20L168%2047%20L224%2031%20L320%2060%20Z%22%20fill%3D%22%239aa0a6%22%2F%3E%3C%2Fsvg%3E'
const TALL = 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2260%22%20height%3D%22320%22%3E%3Crect%20width%3D%2260%22%20height%3D%22320%22%20fill%3D%22%23e5e7e9%22%2F%3E%3Ccircle%20cx%3D%2230%22%20cy%3D%2248%22%20r%3D%2210%22%20fill%3D%22%239aa0a6%22%2F%3E%3Cpath%20d%3D%22M0%20320%20L12%20272%20L24%20296%20L36%20262%20L48%20290%20L60%20320%20Z%22%20fill%3D%22%239aa0a6%22%2F%3E%3C%2Fsvg%3E'
const SVG_B64 = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="60"><rect width="100" height="60" fill="#e5e7e9"/><circle cx="79" cy="17" r="6" fill="#9aa0a6"/><path d="M0 60 L30 26 L53 47 L70 31 L100 60 Z" fill="#9aa0a6"/></svg>')

const meta = {
  title: 'Components/Figure',
} satisfies Meta

export default meta
type Story = StoryObj

export const PlainImage: Story = {
  render: () => `
    <figure class="y2-figure">
      <img src="${SVG}" alt="A placeholder image with a mountain and sun">
      <figcaption class="y2-figure-caption">
        A caption that complements the alt text.
        <span class="y2-figure-credit">Photo: roach</span>
      </figcaption>
    </figure>`,
  play: async ({ canvasElement, step }) => {
    const figure = canvasElement.querySelector('.y2-figure') as HTMLElement
    const img = figure.querySelector('img') as HTMLElement
    await step('img responsive', async () => {
      const s = getComputedStyle(img)
      await expect(s.display).toBe('block')
      await expect(s.inlineSize ?? s.width).toBeTruthy()
      await expect(s.maxWidth).toBe('100%')
    })
    await step('display and width computed', async () => {
      const s = getComputedStyle(img)
      await expect(s.display).toBe('block')
      await expect(s.width).toBe(getComputedStyle(figure).width)
    })
    await step('standalone margins reset', async () => {
      const s = getComputedStyle(figure)
      await expect(s.marginTop).toBe('0px')
      await expect(s.marginBottom).toBe('0px')
      await expect(s.marginLeft).toBe('0px')
      await expect(s.marginRight).toBe('0px')
    })
    await step('aspect ratio preserved', async () => {
      const rect = img.getBoundingClientRect()
      const ratio = rect.width / rect.height
      await expect(Math.abs(ratio - 100 / 60)).toBeLessThan(0.05)
    })
    await step('intrinsic block size', async () => {
      let value = ''
      const collect = (rs: CSSRuleList) => {
        for (const r of Array.from(rs)) {
          if (r instanceof CSSStyleRule && r.selectorText === '.y2-figure img') {
            value = r.style.getPropertyValue('block-size')
          }
          if ((r as CSSGroupingRule).cssRules) collect((r as CSSGroupingRule).cssRules)
        }
      }
      for (const sheet of Array.from(document.styleSheets)) {
        try { collect(sheet.cssRules) } catch { /* cross-origin */ }
      }
      await expect(value).toBe('auto')
    })
    await step('caption styles', async () => {
      const caption = figure.querySelector('.y2-figure-caption') as HTMLElement
      const s = getComputedStyle(caption)
      await expect(s.marginTop).toBe('8px')
      await expect(s.fontSize).toBe('14px')
      await expect(s.color).not.toBe('')
    })
    await step('credit styles', async () => {
      const credit = figure.querySelector('.y2-figure-credit') as HTMLElement
      const s = getComputedStyle(credit)
      await expect(s.display).toBe('block')
      await expect(s.marginTop).toBe('4px')
      await expect(s.fontSize).toBe('12px')
    })
  },
}

export const PictureAndSrcset: Story = {
  render: () => `
    <figure class="y2-figure">
      <picture>
        <source srcset="${SVG_B64} 1x, ${SVG_B64} 2x">
        <img src="${SVG}" alt="A placeholder image with a mountain and sun">
      </picture>
      <figcaption class="y2-figure-caption">Caption for the picture.</figcaption>
    </figure>`,
  play: async ({ canvasElement, step }) => {
    const figure = canvasElement.querySelector('.y2-figure') as HTMLElement
    const picture = figure.querySelector('picture') as HTMLElement
    const img = picture.querySelector('img') as HTMLElement
    await step('picture behaves', async () => {
      const s = getComputedStyle(picture)
      await expect(s.display).toBe('block')
      await expect(s.width).toBe(getComputedStyle(figure).width)
    })
    await step('img responsive through picture', async () => {
      const s = getComputedStyle(img)
      await expect(s.display).toBe('block')
      await expect(s.width).toBe(getComputedStyle(picture).width)
      await expect(s.maxWidth).toBe('100%')
    })
    await step('aspect ratio preserved', async () => {
      const rect = img.getBoundingClientRect()
      const ratio = rect.width / rect.height
      await expect(Math.abs(ratio - 100 / 60)).toBeLessThan(0.05)
    })
  },
}

export const FocalPoint: Story = {
  render: () => `
    <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px">
      <figure class="y2-figure" data-y2-variant="frame" style="aspect-ratio: 1; --y2-figure-focal-point: 20% 30%">
        <img src="${SVG}" alt="A placeholder image with a mountain and sun">
      </figure>
      <figure class="y2-figure" data-y2-variant="frame" style="aspect-ratio: 1; --y2-figure-focal-point: 80% 70%">
        <img src="${SVG}" alt="A placeholder image with a mountain and sun">
      </figure>
      <figure class="y2-figure" data-y2-variant="frame" style="aspect-ratio: 1">
        <img src="${SVG}" alt="A placeholder image with a mountain and sun">
      </figure>
    </div>`,
  play: async ({ canvasElement, step }) => {
    const figures = Array.from(canvasElement.querySelectorAll('.y2-figure')) as HTMLElement[]
    const imgs = figures.map(f => f.querySelector('img') as HTMLElement)
    await step('first focal point', async () => {
      await expect(getComputedStyle(imgs[0]).objectPosition).toBe('20% 30%')
      await expect(getComputedStyle(imgs[0]).objectFit).toBe('cover')
    })
    await step('second focal point', async () => {
      await expect(getComputedStyle(imgs[1]).objectPosition).toBe('80% 70%')
      await expect(getComputedStyle(imgs[1]).objectFit).toBe('cover')
    })
    await step('default focal point', async () => {
      await expect(getComputedStyle(imgs[2]).objectPosition).toBe('50% 50%')
    })
    await step('frame border', async () => {
      const s = getComputedStyle(figures[0])
      await expect(s.borderTopWidth).toBe('2px')
      await expect(s.borderRadius).not.toBe('0px')
      await expect(s.overflow).toBe('hidden')
    })
  },
}

export const Frame: Story = {
  render: () => `
    <div style="display: grid; gap: 16px">
      <figure class="y2-figure" data-y2-variant="frame" style="aspect-ratio: 16 / 9">
        <img src="${SVG}" alt="A placeholder image with a mountain and sun">
        <figcaption class="y2-figure-caption">Wide frame caption.</figcaption>
      </figure>
      <figure class="y2-figure" data-y2-variant="frame" style="aspect-ratio: 9 / 16; width: 120px">
        <img src="${SVG}" alt="A placeholder image with a mountain and sun">
        <figcaption class="y2-figure-caption">Tall frame caption.</figcaption>
      </figure>
      <figure class="y2-figure" data-y2-variant="frame">
        <img src="${SVG}" alt="A placeholder image with a mountain and sun">
        <figcaption class="y2-figure-caption">Natural frame caption.</figcaption>
      </figure>
    </div>`,
  play: async ({ canvasElement, step }) => {
    const figures = Array.from(canvasElement.querySelectorAll('.y2-figure')) as HTMLElement[]
    for (const figure of figures) {
      const img = figure.querySelector('img') as HTMLElement
      await step('frame img covers', async () => {
        const s = getComputedStyle(img)
        await expect(s.height).not.toBe('0px')
        await expect(s.objectFit).toBe('cover')
      })
    }
    await step('wide frame border/radius/overflow', async () => {
      const s = getComputedStyle(figures[0])
      await expect(s.borderTopWidth).toBe('2px')
      await expect(s.borderRadius).not.toBe('0px')
      await expect(s.overflow).toBe('hidden')
    })
    await step('wide frame caption not clipped', async () => {
      const frame = figures[0]
      const caption = frame.querySelector('.y2-figure-caption') as HTMLElement
      const img = frame.querySelector('img') as HTMLElement
      const frameRect = frame.getBoundingClientRect()
      const captionRect = caption.getBoundingClientRect()
      const imgRect = img.getBoundingClientRect()
      await expect(captionRect.bottom).toBeLessThanOrEqual(frameRect.bottom + 0.5)
      await expect(imgRect.height).toBeGreaterThan(0)
      await expect(Math.abs(imgRect.bottom - captionRect.top)).toBeLessThanOrEqual(0.5)
    })
    await step('tall frame caption not clipped', async () => {
      const frame = figures[1]
      const caption = frame.querySelector('.y2-figure-caption') as HTMLElement
      const img = frame.querySelector('img') as HTMLElement
      const frameRect = frame.getBoundingClientRect()
      const captionRect = caption.getBoundingClientRect()
      const imgRect = img.getBoundingClientRect()
      await expect(captionRect.bottom).toBeLessThanOrEqual(frameRect.bottom + 0.5)
      await expect(imgRect.height).toBeGreaterThan(0)
      await expect(Math.abs(imgRect.bottom - captionRect.top)).toBeLessThanOrEqual(0.5)
    })
    await step('natural frame caption not clipped', async () => {
      const frame = figures[2]
      const caption = frame.querySelector('.y2-figure-caption') as HTMLElement
      const frameRect = frame.getBoundingClientRect()
      const captionRect = caption.getBoundingClientRect()
      await expect(captionRect.bottom).toBeLessThanOrEqual(frameRect.bottom + 0.5)
    })
    await step('frame caption in-frame', async () => {
      const caption = figures[0].querySelector('.y2-figure-caption') as HTMLElement
      const s = getComputedStyle(caption)
      await expect(s.marginTop).toBe('0px')
      await expect(s.paddingTop).toBe('8px')
      await expect(s.paddingRight).toBe('12px')
      await expect(s.borderTopWidth).toBe('2px')
    })
  },
}

// The tall figure sits in a narrow column so the story stays a digestible height: at 120px wide
// the 60x320 intrinsic renders 640px tall - unmistakably tall, and the ratio assertions below hold
// at any width. The tall placeholder is a vertical landscape in the wide one's language, so the
// same graphic family demonstrates both extremes.
export const WideAndTall: Story = {
  render: () => `
    <div style="width: 320px; display: grid; gap: 16px" id="wrap">
      <figure class="y2-figure">
        <img src="${WIDE}" alt="A wide placeholder image with a mountain and sun">
      </figure>
      <div style="width: 120px">
        <figure class="y2-figure">
          <img src="${TALL}" alt="A tall placeholder image with a mountain and sun">
        </figure>
      </div>
    </div>`,
  play: async ({ canvasElement, step }) => {
    const wrap = canvasElement.querySelector('#wrap') as HTMLElement
    await step('no horizontal overflow', async () => {
      await expect(wrap.scrollWidth).toBeLessThanOrEqual(wrap.clientWidth)
    })
    const imgs = Array.from(wrap.querySelectorAll('img')) as HTMLElement[]
    await step('wide not distorted', async () => {
      const rect = imgs[0].getBoundingClientRect()
      await expect(Math.abs(rect.width / rect.height - 320 / 60)).toBeLessThan(0.05)
    })
    await step('tall not distorted', async () => {
      const rect = imgs[1].getBoundingClientRect()
      // intrinsic 60x320 at 120px width => 640px tall; the ratio is preserved at any width
      await expect(Math.abs(rect.width / rect.height - 60 / 320)).toBeLessThan(0.05)
    })
    await step('wide img fills wrapper', async () => {
      await expect(imgs[0].getBoundingClientRect().width).toBeLessThanOrEqual(321)
    })
  },
}

export const InArticle: Story = {
  render: () => `
    <article class="y2-article">
      <figure>
        <img src="${SVG}" alt="raw">
        <figcaption>Raw figure caption</figcaption>
      </figure>
      <figure class="y2-figure">
        <img src="${SVG}" alt="composed">
        <figcaption class="y2-figure-caption">Composed figure caption</figcaption>
      </figure>
      <p>tail</p>
    </article>`,
  play: async ({ canvasElement, step }) => {
    const article = canvasElement.querySelector('.y2-article') as HTMLElement
    await step('composition roots bottom margin only', async () => {
      const composedFigure = article.querySelector('figure.y2-figure') as HTMLElement
      const rawFigure = article.querySelector('figure:not(.y2-figure)') as HTMLElement
      await expect(getComputedStyle(composedFigure).marginBottom).toBe('16px')
      await expect(getComputedStyle(rawFigure).marginBottom).toBe('16px')
    })
    await step('composed figcaption keeps figure family spacing', async () => {
      const fc = article.querySelector('figure.y2-figure .y2-figure-caption') as HTMLElement
      await expect(getComputedStyle(fc).marginTop).toBe('8px')
    })
    await step('raw figcaption styled by article', async () => {
      const fc = article.querySelector('figure:not(.y2-figure) figcaption') as HTMLElement
      await expect(getComputedStyle(fc).marginTop).toBe('8px')
    })
    await step('figure family styles its own caption', async () => {
      const fc = article.querySelector('figure.y2-figure .y2-figure-caption') as HTMLElement
      const s = getComputedStyle(fc)
      await expect(s.fontSize).toBe('14px')
      await expect(s.color).not.toBe('')
    })
    await inEachTheme(article, async (copy, theme) => {
      const fc = copy.querySelector('figure.y2-figure .y2-figure-caption') as HTMLElement
      await expect(getComputedStyle(fc).fontSize, theme).toBe('14px')
    })
  },
}