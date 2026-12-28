import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect } from 'storybook/test'
import { retroPalettes } from '../src/index.js'

const cover = (alt = '') => `
  <figure class="y2-cover-image" data-y2-variant="thumbnail">
    <img src="data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22320%22%20height%3D%22180%22%3E%3Crect%20width%3D%22320%22%20height%3D%22180%22%20fill%3D%22%23ccc%22%2F%3E%3C%2Fsvg%3E" alt="${alt}">
  </figure>`

const card = (title: string, href: string, excerpt: string, tags: string[]) => `
<article class="y2-card">
  <div class="y2-card-media">
    ${cover('')}
  </div>
  <div class="y2-card-body">
    <p class="y2-overline">Engineering</p>
    <h3 class="y2-card-title"><a href="${href}">${title}</a></h3>
    <p class="y2-text" data-y2-size="sm" data-y2-tone="muted">${excerpt}</p>
    <p class="y2-text" data-y2-size="xs" data-y2-tone="muted">
      <time datetime="2026-12-26">2026-12-26</time> · 5 min read
    </p>
    <ul class="y2-tag-list">
      ${tags.map(t => `<li><a class="y2-tag" href="/tags/${t.toLowerCase()}">${t}</a></li>`).join('')}
    </ul>
  </div>
</article>`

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

const githubIcon = `<svg class="y2-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path fill-rule="evenodd" d="M12 6L7 3.5L5.8 8.8C5 14 8 18 12 18C16 18 19 14 18.2 8.8L17 3.5ZM9.2 11.5A1.2 1.2 0 1 0 11.6 11.5A1.2 1.2 0 0 0 9.2 11.5M12.4 11.5A1.2 1.2 0 1 0 14.8 11.5A1.2 1.2 0 0 0 12.4 11.5"></path></svg>`
const mailIcon = `<svg class="y2-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 6H19A2 2 0 0 1 21 8V16A2 2 0 0 1 19 18H5A2 2 0 0 1 3 16V8A2 2 0 0 1 5 6ZM3.5 8.5L12 13.5 20.5 8.5"></path></svg>`
const linkIcon = `<svg class="y2-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M7 8.5H11A3.5 3.5 0 0 1 14.5 12A3.5 3.5 0 0 1 11 15.5H7A3.5 3.5 0 0 1 3.5 12A3.5 3.5 0 0 1 7 8.5ZM13.5 8.5H17.5A3.5 3.5 0 0 1 21 12A3.5 3.5 0 0 1 17.5 15.5H13.5A3.5 3.5 0 0 1 10 12A3.5 3.5 0 0 1 13.5 8.5Z"></path></svg>`

const meta = {
  title: 'Recipes/AuthorProfile',
} satisfies Meta

export default meta
type Story = StoryObj

export const AuthorHeader: Story = {
  render: () => `
    <main style="max-width: 720px; margin: 0 auto; padding: 24px">
      <section aria-labelledby="author-name">
        <div style="display: flex; gap: 16px; align-items: flex-start">
          <span class="y2-avatar" data-y2-size="lg">
            <span class="y2-avatar-fallback" aria-hidden="true">ZA</span>
          </span>
          <div style="min-width: 0">
            <p class="y2-overline">Author</p>
            <h1 class="y2-text" data-y2-size="xl" id="author-name">Zorica Alisic</h1>
            <p class="y2-text" data-y2-size="sm" data-y2-tone="muted">Staff engineer · Berlin</p>
            <p class="y2-text">Zorica writes about design systems, CSS and the small decisions that keep a component library honest.</p>
            <nav aria-label="Social links" style="display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px">
              <a class="y2-button" data-y2-variant="ghost" data-y2-size="sm" href="https://github.com/example" rel="me noopener noreferrer" target="_blank">
                ${githubIcon}
                <span>GitHub</span>
              </a>
              <a class="y2-button" data-y2-variant="ghost" data-y2-size="sm" href="mailto:zorica@example.com" rel="me">
                ${mailIcon}
                <span>Email</span>
              </a>
              <a class="y2-button" data-y2-variant="ghost" data-y2-size="sm" href="https://example.com" rel="me noopener noreferrer" target="_blank">
                ${linkIcon}
                <span>Website</span>
              </a>
            </nav>
          </div>
        </div>
      </section>
    </main>`,
  play: async ({ canvasElement }) => {
    const heading = canvasElement.querySelector('#author-name') as HTMLElement
    await expect(heading).not.toBeNull()
    const github = canvasElement.querySelector('a[href^="https://github.com"]') as HTMLAnchorElement
    await expect(github.getAttribute('rel')).toContain('me')
    await expect(github.getAttribute('rel')).toContain('noopener')
    const links = canvasElement.querySelectorAll('nav[aria-label="Social links"] a')
    await expect(links.length).toBe(3)
    for (const link of Array.from(links)) {
      await expect((link as HTMLElement).textContent?.trim().length).toBeGreaterThan(0)
    }
  },
}

export const AuthorPostList: Story = {
  render: () => `
    <main style="max-width: 720px; margin: 0 auto; padding: 24px">
      <section aria-labelledby="author-name">
        <h1 class="y2-text" data-y2-size="xl" id="author-name">Zorica Alisic</h1>
      </section>
      <section aria-labelledby="author-posts-heading" style="margin-top: 24px">
        <h2 id="author-posts-heading">Posts</h2>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px">
          ${card('How we ship a design system', '/posts/1', 'A short excerpt of the post.', ['TypeScript', 'CSS'])}
          ${card('Color and contrast notes', '/posts/2', 'Another excerpt.', ['Color'])}
        </div>
      </section>
    </main>`,
  play: async ({ canvasElement }) => {
    const titleLink = canvasElement.querySelector('.y2-card-title a') as HTMLAnchorElement
    await expect(titleLink.getAttribute('href')).toBe('/posts/1')
    const tagLinks = canvasElement.querySelectorAll('.y2-tag-list a')
    await expect(tagLinks.length).toBeGreaterThanOrEqual(3)
    const cards = canvasElement.querySelectorAll('.y2-card')
    await expect(cards.length).toBe(2)
  },
}

export const NoPosts: Story = {
  render: () => `
    <main style="max-width: 720px; margin: 0 auto; padding: 24px">
      <section aria-labelledby="author-name">
        <h1 class="y2-text" data-y2-size="xl" id="author-name">Zorica Alisic</h1>
      </section>
      <section aria-labelledby="author-empty-heading" style="margin-top: 24px">
        <h2 id="author-empty-heading" class="y2-sr-only">Posts</h2>
        <section class="y2-empty-state" aria-labelledby="no-posts-title">
          <h2 class="y2-empty-state-title" id="no-posts-title">No posts yet</h2>
          <p class="y2-empty-state-description">This author has not published anything yet.</p>
        </section>
      </section>
    </main>`,
  play: async ({ canvasElement }) => {
    const empty = canvasElement.querySelector('.y2-empty-state') as HTMLElement
    await expect(empty).not.toBeNull()
    const title = canvasElement.querySelector('#no-posts-title') as HTMLElement
    await expect(title).not.toBeNull()
  },
}

export const LongBio: Story = {
  render: () => `
    <main style="max-width: 720px; margin: 0 auto; padding: 24px">
      <section aria-labelledby="author-name-long">
        <div style="display: flex; gap: 16px; align-items: flex-start; max-width: 320px">
          <span class="y2-avatar" data-y2-size="lg">
            <span class="y2-avatar-fallback" aria-hidden="true">ZA</span>
          </span>
          <div style="min-width: 0">
            <h1 class="y2-text" data-y2-size="xl" id="author-name-long">Zorica Alisic</h1>
            <p class="y2-text" style="overflow-wrap: break-word">Thisisaverylongunbrokenwordthatmustwrapwithoutoverflowingthecontaineranditkeepsgoingandgoingandgoing.</p>
          </div>
        </div>
      </section>
    </main>`,
  play: async ({ canvasElement }) => {
    const container = canvasElement.querySelector('main') as HTMLElement
    await expect(container.scrollWidth).toBeLessThanOrEqual(container.clientWidth)
  },
}

export const Responsive: Story = {
  render: () => `
    <main style="max-width: 320px; margin: 0 auto; padding: 16px">
      <section aria-labelledby="author-name-responsive">
        <div style="display: flex; gap: 12px; align-items: flex-start; flex-wrap: wrap">
          <span class="y2-avatar" data-y2-size="lg">
            <span class="y2-avatar-fallback" aria-hidden="true">ZA</span>
          </span>
          <div style="min-width: 0; flex: 1 1 0">
            <h1 class="y2-text" data-y2-size="xl" id="author-name-responsive">Zorica Alisic</h1>
            <p class="y2-text" data-y2-size="sm" data-y2-tone="muted">Staff engineer · Berlin</p>
            <p class="y2-text">A bio that wraps cleanly on a narrow screen.</p>
          </div>
        </div>
      </section>
      <section aria-labelledby="author-posts-responsive" style="margin-top: 16px">
        <h2 id="author-posts-responsive">Posts</h2>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px">
          <article class="y2-card">
            <div class="y2-card-body">
              <h3 class="y2-card-title"><a href="/posts/1">A post</a></h3>
              <p class="y2-text" data-y2-size="sm" data-y2-tone="muted">Excerpt.</p>
            </div>
          </article>
        </div>
      </section>
    </main>`,
  play: async ({ canvasElement }) => {
    const main = canvasElement.querySelector('main') as HTMLElement
    const overflow = main.scrollWidth - main.clientWidth
    await expect(overflow).toBeLessThanOrEqual(0)
  },
}

export const AllPalettes: Story = {
  render: () => `
    <main style="max-width: 720px; margin: 0 auto; padding: 24px">
      <section aria-labelledby="author-name-palette">
        <div style="display: flex; gap: 16px; align-items: flex-start">
          <span class="y2-avatar" data-y2-size="lg">
            <span class="y2-avatar-fallback" aria-hidden="true">ZA</span>
          </span>
          <div style="min-width: 0">
            <h1 class="y2-text" data-y2-size="xl" id="author-name-palette">Zorica Alisic</h1>
            <p class="y2-text" data-y2-size="sm" data-y2-tone="muted">Staff engineer · Berlin</p>
            <nav aria-label="Social links" style="display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px">
              <a class="y2-button" data-y2-variant="ghost" data-y2-size="sm" href="https://github.com/example" rel="me noopener noreferrer" target="_blank">
                ${githubIcon}
                <span>GitHub</span>
              </a>
            </nav>
          </div>
        </div>
      </section>
    </main>`,
  play: async ({ canvasElement, step }) => {
    const heading = canvasElement.querySelector('#author-name-palette') as HTMLElement
    await step('one variant in every palette', async () => {
      await inEachTheme(heading, async (copy, theme) => {
        const look = getComputedStyle(copy)
        await expect(look.color, theme).toBe(resolve(copy, 'color', 'var(--y2-color-text)'))
      })
    })
  },
}
