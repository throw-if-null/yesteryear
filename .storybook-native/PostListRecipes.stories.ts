import type { Meta, StoryObj } from '@storybook/html-vite'
import { expect } from 'storybook/test'

const cover = (alt = '') => `
  <figure class="y2-cover-image" data-y2-variant="thumbnail">
    <img src="data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22320%22%20height%3D%22180%22%3E%3Crect%20width%3D%22320%22%20height%3D%22180%22%20fill%3D%22%23ccc%22%2F%3E%3C%2Fsvg%3E" alt="${alt}">
  </figure>`

const card = (title: string, href: string, excerpt: string, tags: string[], orientation = '') => `
<article class="y2-card"${orientation ? ` data-y2-orientation="${orientation}"` : ''}>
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

const meta = {
  title: 'Recipes/PostList',
} satisfies Meta

export default meta
type Story = StoryObj

export const PostCardVertical: Story = {
  render: () => `
    <div style="max-width: 320px">
      ${card('How we ship a design system', '/posts/1', 'A short excerpt of the post.', ['TypeScript', 'CSS'])}
    </div>`,
  play: async ({ canvasElement }) => {
    const link = canvasElement.querySelector('.y2-card-title a') as HTMLAnchorElement
    await expect(link.getAttribute('href')).toBe('/posts/1')
    const tagLinks = canvasElement.querySelectorAll('.y2-tag-list a')
    await expect(tagLinks.length).toBe(2)
  },
}

export const PostCardHorizontal: Story = {
  render: () => `
    <div style="max-width: 640px">
      ${card('How we ship a design system', '/posts/1', 'A short excerpt of the post.', ['TypeScript', 'CSS'], 'horizontal')}
    </div>`,
  play: async ({ canvasElement }) => {
    const link = canvasElement.querySelector('.y2-card-title a') as HTMLAnchorElement
    await expect(link.getAttribute('href')).toBe('/posts/1')
  },
}

export const PostListSingleColumn: Story = {
  render: () => `
    <div style="display: grid; gap: 16px; max-width: 480px">
      ${card('First post', '/posts/1', 'Excerpt one.', ['CSS'])}
      ${card('Second post', '/posts/2', 'Excerpt two.', ['Tag'])}
    </div>`,
  play: async ({ canvasElement }) => {
    const cards = canvasElement.querySelectorAll('.y2-card')
    await expect(cards.length).toBe(2)
  },
}

export const PostListResponsiveGrid: Story = {
  render: () => `
    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px">
      ${card('First post', '/posts/1', 'Excerpt one.', ['CSS'])}
      ${card('Second post', '/posts/2', 'Excerpt two.', ['Tag'])}
      ${card('Third post', '/posts/3', 'Excerpt three.', ['TypeScript'])}
    </div>`,
  play: async ({ canvasElement }) => {
    const cards = canvasElement.querySelectorAll('.y2-card')
    await expect(cards.length).toBe(3)
    const overflow = canvasElement.scrollWidth - canvasElement.clientWidth
    await expect(overflow).toBeLessThanOrEqual(0)
  },
}

export const EmptyAndLoadingStates: Story = {
  render: () => `
    <div style="display: grid; gap: 12px; max-width: 320px">
      <p class="y2-text" data-y2-tone="muted">No posts yet.</p>
      <div style="display: flex; align-items: center; gap: 8px">
        <span class="y2-spinner" aria-hidden="true"></span>
        <span class="y2-text" data-y2-tone="muted">Loading posts…</span>
      </div>
    </div>`,
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('.y2-spinner')).not.toBeNull()
  },
}