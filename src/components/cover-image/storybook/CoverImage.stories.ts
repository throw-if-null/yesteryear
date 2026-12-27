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

const SVG = 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22100%22%20height%3D%2260%22%3E%3Crect%20width%3D%22100%22%20height%3D%2260%22%20fill%3D%22%23e5e7e9%22%2F%3E%3Ccircle%20cx%3D%2279%22%20cy%3D%2217%22%20r%3D%226%22%20fill%3D%22%239aa0a6%22%2F%3E%3Cpath%20d%3D%22M0%2060%20L30%2026%20L53%2047%20L70%2031%20L100%2060%20Z%22%20fill%3D%22%239aa0a6%22%2F%3E%3C%2Fsvg%3E'
const WIDE = 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22320%22%20height%3D%2260%22%3E%3Crect%20width%3D%22320%22%20height%3D%2260%22%20fill%3D%22%23e5e7e9%22%2F%3E%3Ccircle%20cx%3D%22252%22%20cy%3D%2217%22%20r%3D%226%22%20fill%3D%22%239aa0a6%22%2F%3E%3Cpath%20d%3D%22M0%2060%20L96%2026%20L168%2047%20L224%2031%20L320%2060%20Z%22%20fill%3D%22%239aa0a6%22%2F%3E%3C%2Fsvg%3E'
// The focal-point demo needs landmarks at both ends — a sun on the left, a tall peak on the right —
// so a square crop visibly keeps one and cuts the other. The shared fixtures' one small sun crops
// to squares a reader cannot tell apart.
const FOCAL = 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22120%22%20height%3D%2260%22%3E%3Crect%20width%3D%22120%22%20height%3D%2260%22%20fill%3D%22%23e5e7e9%22%2F%3E%3Ccircle%20cx%3D%2227%22%20cy%3D%2215%22%20r%3D%229%22%20fill%3D%22%239aa0a6%22%2F%3E%3Cpath%20d%3D%22M0%2060%20L16%2046%20L30%2052%20L46%2042%20L60%2050%20L76%2044%20L92%2052%20L108%2042%20L120%2050%20L120%2060%20Z%22%20fill%3D%22%239aa0a6%22%2F%3E%3Cpath%20d%3D%22M80%2060%20L96%2012%20L112%2060%20Z%22%20fill%3D%22%239aa0a6%22%2F%3E%3C%2Fsvg%3E'
// The portrait row's fixture: a sun at the top and a peak at the bottom, so the vertical half of
// the token gets the same visible keep-and-cut.
const PORTRAIT = 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2260%22%20height%3D%22120%22%3E%3Crect%20width%3D%2260%22%20height%3D%22120%22%20fill%3D%22%23e5e7e9%22%2F%3E%3Ccircle%20cx%3D%2230%22%20cy%3D%2221%22%20r%3D%229%22%20fill%3D%22%239aa0a6%22%2F%3E%3Cpath%20d%3D%22M14%20108%20L30%2078%20L46%20108%20Z%22%20fill%3D%22%239aa0a6%22%2F%3E%3C%2Fsvg%3E'
const SVG_B64 = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="60"><rect width="100" height="60" fill="#e5e7e9"/><circle cx="79" cy="17" r="6" fill="#9aa0a6"/><path d="M0 60 L30 26 L53 47 L70 31 L100 60 Z" fill="#9aa0a6"/></svg>')

const meta = {
  title: 'Components/CoverImage',
} satisfies Meta

export default meta
type Story = StoryObj

export const Hero: Story = {
  render: () => `
    <figure class="y2-cover-image">
      <img src="${SVG}" alt="A placeholder image with a mountain and sun">
    </figure>
    <figure class="y2-cover-image" data-y2-variant="hero">
      <img src="${SVG}" alt="A placeholder image with a mountain and sun">
    </figure>`,
  play: async ({ canvasElement, step }) => {
    const figures = Array.from(canvasElement.querySelectorAll('.y2-cover-image')) as HTMLElement[]
    await step('bare and explicit hero compute identically', async () => {
      const a = getComputedStyle(figures[0])
      const b = getComputedStyle(figures[1])
      await expect(a.aspectRatio).toBe(b.aspectRatio)
    })
    await step('hero aspect ratio', async () => {
      const s = getComputedStyle(figures[0])
      await expect(s.aspectRatio).toBe('21 / 9')
    })
    await step('img covers', async () => {
      const img = figures[0].querySelector('img') as HTMLElement
      const s = getComputedStyle(img)
      await expect(s.display).toBe('block')
      await expect(s.height).toBe(getComputedStyle(figures[0]).height)
      await expect(s.objectFit).toBe('cover')
    })
    await step('img block size fill', async () => {
      let value = ''
      const collect = (rs: CSSRuleList) => {
        for (const r of Array.from(rs)) {
          if (r instanceof CSSStyleRule && r.selectorText === '.y2-cover-image img') {
            value = r.style.getPropertyValue('block-size')
          }
          if ((r as CSSGroupingRule).cssRules) collect((r as CSSGroupingRule).cssRules)
        }
      }
      for (const sheet of Array.from(document.styleSheets)) {
        try { collect(sheet.cssRules) } catch { /* cross-origin */ }
      }
      await expect(value).toBe('100%')
    })
    await step('root margins reset', async () => {
      const s = getComputedStyle(figures[0])
      await expect(s.marginTop).toBe('0px')
      await expect(s.marginBottom).toBe('0px')
      await expect(s.marginLeft).toBe('0px')
      await expect(s.marginRight).toBe('0px')
    })
  },
}

export const HeroWithCaptionAndCredit: Story = {
  render: () => `
    <figure class="y2-cover-image">
      <img src="${SVG}" alt="A placeholder image with a mountain and sun">
      <figcaption class="y2-cover-image-caption">
        Optional caption
        <span class="y2-cover-image-credit">Photo: roach</span>
      </figcaption>
    </figure>`,
  play: async ({ canvasElement, step }) => {
    const figure = canvasElement.querySelector('.y2-cover-image') as HTMLElement
    const caption = figure.querySelector('.y2-cover-image-caption') as HTMLElement
    const credit = figure.querySelector('.y2-cover-image-credit') as HTMLElement
    await step('caption styles', async () => {
      const s = getComputedStyle(caption)
      await expect(s.marginTop).toBe('8px')
      await expect(s.fontSize).toBe('14px')
      await expect(s.color).not.toBe('')
    })
    await step('credit styles', async () => {
      const s = getComputedStyle(credit)
      await expect(s.display).toBe('block')
      await expect(s.marginTop).toBe('4px')
      await expect(s.fontSize).toBe('12px')
    })
  },
}

export const Thumbnail: Story = {
  render: () => `
    <div style="width: 320px" id="wrap">
      <figure class="y2-cover-image" data-y2-variant="thumbnail">
        <img src="${SVG}" alt="A placeholder image with a mountain and sun">
      </figure>
    </div>`,
  play: async ({ canvasElement, step }) => {
    const wrap = canvasElement.querySelector('#wrap') as HTMLElement
    const figure = wrap.querySelector('.y2-cover-image') as HTMLElement
    await step('thumbnail aspect ratio', async () => {
      const s = getComputedStyle(figure)
      await expect(s.aspectRatio).toBe('16 / 9')
    })
    await step('no overflow', async () => {
      await expect(wrap.scrollWidth).toBeLessThanOrEqual(wrap.clientWidth)
    })
  },
}

export const PictureAndSrcset: Story = {
  render: () => `
    <figure class="y2-cover-image">
      <picture>
        <source srcset="${SVG_B64} 1x, ${SVG_B64} 2x" sizes="100vw">
        <img src="${SVG}" alt="A placeholder image with a mountain and sun">
      </picture>
    </figure>`,
  play: async ({ canvasElement, step }) => {
    const figure = canvasElement.querySelector('.y2-cover-image') as HTMLElement
    const picture = figure.querySelector('picture') as HTMLElement
    const img = picture.querySelector('img') as HTMLElement
    await step('picture behaves', async () => {
      const s = getComputedStyle(picture)
      await expect(s.display).toBe('block')
      await expect(parseFloat(s.width)).toBeCloseTo(parseFloat(getComputedStyle(figure).width), 1)
    })
    await step('img covers through picture', async () => {
      const s = getComputedStyle(img)
      await expect(s.display).toBe('block')
      await expect(s.height).toBe(getComputedStyle(picture).height)
      await expect(s.objectFit).toBe('cover')
    })
    await step('aspect ratio', async () => {
      const s = getComputedStyle(figure)
      await expect(s.aspectRatio).toBe('21 / 9')
    })
  },
}

export const FocalPoint: Story = {
  render: () => `
    <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px">
      <figure class="y2-cover-image" style="--y2-cover-image-ratio: 1; --y2-cover-image-focal-point: 25% 75%">
        <img src="${FOCAL}" alt="A wide placeholder image with a sun on the left and a tall peak on the right">
      </figure>
      <figure class="y2-cover-image" style="--y2-cover-image-ratio: 1; --y2-cover-image-focal-point: 75% 25%">
        <img src="${FOCAL}" alt="A wide placeholder image with a sun on the left and a tall peak on the right">
      </figure>
      <figure class="y2-cover-image" style="--y2-cover-image-ratio: 1">
        <img src="${FOCAL}" alt="A wide placeholder image with a sun on the left and a tall peak on the right">
      </figure>
      <figure class="y2-cover-image" style="--y2-cover-image-ratio: 1; --y2-cover-image-focal-point: 50% 25%">
        <img src="${PORTRAIT}" alt="A tall placeholder image with a sun at the top and a peak at the bottom">
      </figure>
      <figure class="y2-cover-image" style="--y2-cover-image-ratio: 1; --y2-cover-image-focal-point: 50% 75%">
        <img src="${PORTRAIT}" alt="A tall placeholder image with a sun at the top and a peak at the bottom">
      </figure>
      <figure class="y2-cover-image" style="--y2-cover-image-ratio: 1">
        <img src="${PORTRAIT}" alt="A tall placeholder image with a sun at the top and a peak at the bottom">
      </figure>
    </div>`,
  play: async ({ canvasElement, step }) => {
    const figures = Array.from(canvasElement.querySelectorAll('.y2-cover-image')) as HTMLElement[]
    const imgs = figures.map(f => f.querySelector('img') as HTMLElement)
    await step('first focal point', async () => {
      await expect(getComputedStyle(imgs[0]).objectPosition).toBe('25% 75%')
    })
    await step('second focal point', async () => {
      await expect(getComputedStyle(imgs[1]).objectPosition).toBe('75% 25%')
    })
    await step('default focal point', async () => {
      await expect(getComputedStyle(imgs[2]).objectPosition).toBe('50% 50%')
    })
    await step('portrait focal point keeps the top', async () => {
      await expect(getComputedStyle(imgs[3]).objectPosition).toBe('50% 25%')
    })
    await step('portrait focal point keeps the bottom', async () => {
      await expect(getComputedStyle(imgs[4]).objectPosition).toBe('50% 75%')
    })
    await step('portrait default focal point', async () => {
      await expect(getComputedStyle(imgs[5]).objectPosition).toBe('50% 50%')
    })
  },
}

export const CustomRatio: Story = {
  render: () => `
    <figure class="y2-cover-image" style="--y2-cover-image-ratio: 3 / 1">
      <img src="${SVG}" alt="A placeholder image with a mountain and sun">
    </figure>
    <figure class="y2-cover-image" data-y2-variant="thumbnail" style="--y2-cover-image-ratio: 9 / 16">
      <img src="${SVG}" alt="A placeholder image with a mountain and sun">
    </figure>`,
  play: async ({ canvasElement, step }) => {
    const figures = Array.from(canvasElement.querySelectorAll('.y2-cover-image')) as HTMLElement[]
    await step('hero custom ratio', async () => {
      await expect(getComputedStyle(figures[0]).aspectRatio).toBe('3 / 1')
    })
    await step('thumbnail custom ratio', async () => {
      await expect(getComputedStyle(figures[1]).aspectRatio).toBe('9 / 16')
    })
  },
}

export const NarrowAndWide: Story = {
  render: () => `
    <div style="display: grid; gap: 16px">
      <div style="width: 320px" id="narrow">
        <figure class="y2-cover-image">
          <img src="${WIDE}" alt="A wide placeholder image with a mountain and sun">
        </figure>
      </div>
      <div style="width: 100%" id="wide">
        <figure class="y2-cover-image">
          <img src="${WIDE}" alt="A wide placeholder image with a mountain and sun">
        </figure>
      </div>
    </div>`,
  play: async ({ canvasElement, step }) => {
    const narrow = canvasElement.querySelector('#narrow') as HTMLElement
    const wide = canvasElement.querySelector('#wide') as HTMLElement
    await step('no overflow narrow', async () => {
      await expect(narrow.scrollWidth).toBeLessThanOrEqual(narrow.clientWidth)
    })
    await step('no overflow wide', async () => {
      await expect(wide.scrollWidth).toBeLessThanOrEqual(wide.clientWidth)
    })
    await step('aspect ratio holds narrow', async () => {
      const figure = narrow.querySelector('.y2-cover-image') as HTMLElement
      const rect = figure.getBoundingClientRect()
      await expect(Math.abs(rect.width / rect.height - 21 / 9)).toBeLessThan(0.05)
    })
    await step('aspect ratio holds wide', async () => {
      const figure = wide.querySelector('.y2-cover-image') as HTMLElement
      const rect = figure.getBoundingClientRect()
      await expect(Math.abs(rect.width / rect.height - 21 / 9)).toBeLessThan(0.05)
    })
  },
}

export const EachPalette: Story = {
  render: () => `
    <figure class="y2-cover-image">
      <img src="${SVG}" alt="A placeholder image with a mountain and sun">
      <figcaption class="y2-cover-image-caption">
        Optional caption
        <span class="y2-cover-image-credit">Photo: roach</span>
      </figcaption>
    </figure>`,
  play: async ({ canvasElement, step }) => {
    const figure = canvasElement.querySelector('.y2-cover-image') as HTMLElement
    const caption = figure.querySelector('.y2-cover-image-caption') as HTMLElement
    await step('caption color in each theme', async () => {
      await inEachTheme(caption, async (copy, theme) => {
        const s = getComputedStyle(copy)
        await expect(s.color, theme).toBe(resolve(copy, 'color', 'var(--y2-color-text-muted)'))
      })
    })
  },
}
