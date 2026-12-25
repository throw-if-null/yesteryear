import type { Meta, StoryObj } from '@storybook/html-vite'
import { composeStory } from 'storybook/preview-api'
import { describe, expect, inject, test } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { retroPalettes, type RetroPalette } from '../src/index.js'

declare module 'vitest' {
  export interface ProvidedContext {
    nativeVisualEnabled: boolean
  }
}

interface ThemeGlobals {
  palette: RetroPalette
}

type CsfModule = { default: Meta } & Record<string, StoryObj>

// The stories that .storybook-native/main.ts loads.
const storyModules = import.meta.glob<CsfModule>(['../src/**/*.stories.ts', '../.storybook-native/*.stories.ts'], {
  eager: true,
})

// The three retro palettes. Retro is the only theme (D-39) and a palette is its only color axis
// (D-45): its 80s pastel values are the root tokens (D-46), so the capture names keep their retro-
// prefix and the baselines stay continuous.
const themes: Array<{ name: string; globals: ThemeGlobals }> = retroPalettes.map(palette => ({
  name: `retro-${palette}`,
  globals: { palette },
}))

// Every story, rendered without its play function: the play function is the story's test.
const stories = Object.keys(storyModules).sort().flatMap(path => {
  const { default: meta, ...exports } = storyModules[path]
  return Object.entries(exports)
    .filter(([exportName]) => exportName !== '__namedExportsOrder')
    .map(([exportName, story]) => {
      const compose = (globals?: ThemeGlobals) =>
        composeStory({ ...story, play: undefined }, { ...meta, play: undefined }, { initialGlobals: globals }, undefined, exportName)
      return { id: compose().id, render: (globals: ThemeGlobals) => compose(globals).run() }
    })
})

// Stories left out of the visual matrix on purpose (UI-076): each one's pre-play render is
// byte-identical, in every theme, to another story's, so their baselines would repeat one image
// per theme and add no static evidence. Their behavior stays tested by their play functions in
// `npm test`. Re-including one needs a fresh baseline from CI.
const EXCLUDED_STORIES: Record<string, string> = {
  'components-dropdownmenu-dismiss-returns-focus': 'identical pre-play render to components-dropdownmenu-trigger-state',
  'components-dropdownmenu-item-runs-and-closes': 'identical pre-play render to components-dropdownmenu-trigger-state',
  'components-dropdownmenu-keyboard-navigates': 'identical pre-play render to components-dropdownmenu-trigger-state',
  'components-dropdownmenu-keyboard-opens': 'identical pre-play render to components-dropdownmenu-trigger-state',
  'components-scrollarea-bounded-scroll': 'identical pre-play render to components-scrollarea-long-list',
  'components-scrollarea-scrollbar-approved': 'identical pre-play render to components-scrollarea-long-list',
  'components-slider-keyboard-step': 'identical pre-play render to components-slider-fill-shown',
  'components-toast-error-stays-until-closed': 'identical pre-play render to components-toast-shows-and-closes',
  'components-toast-two-managers': 'identical pre-play render to components-toast-shows-and-closes',
  'components-toolbar-arrow-keys-toggles-and-tooltips': 'identical pre-play render to components-toolbar-horizontal',
  'components-toolbar-composed-tooltip': 'identical pre-play render to components-toolbar-horizontal',
  'components-tooltip-adjacent-opens-instantly': 'identical pre-play render to components-tooltip-group-shows-without-delay',
  'components-tooltip-escape-hides': 'identical pre-play render to components-tooltip-describes-the-trigger',
  'components-tooltip-shows-on-hover-and-focus': 'identical pre-play render to components-tooltip-describes-the-trigger',
  'components-tooltip-stays-while-hovered': 'identical pre-play render to components-tooltip-describes-the-trigger',
  'foundations-palettes-palettes-differ': 'identical pre-play render to foundations-palettes-all-palettes',
}

// Every opening transition, popover toggle and animation finishes before the capture, so the
// screenshot shows the settled state and repeated runs render the same pixels (UI-076). Infinite
// animations have no end and are left running. The Toast's non-visual timeout animation (UI-068)
// is excluded: it runs for the toast's whole lifetime, paints nothing, and waiting for it would
// delay the capture until the toast closed.
async function settleAnimations() {
  const running = document
    .getAnimations()
    .filter(animation => animation.playState === 'running' && Number.isFinite(animation.effect?.getComputedTiming().endTime))
    .filter(animation => (animation as CSSAnimation).animationName !== 'y2-__toast-timeout')
  await Promise.all(running.map(animation => animation.finished.catch(() => {})))
  // Animations with no end (a Spinner's rotation, an indeterminate Progress's stripe) are left
  // running by the wait above; a live capture would catch them at a random phase, so a baseline
  // would never match. Paused and rewound to their authored first frame, every capture is the
  // same frame, and only the stories that run such animations are affected.
  document
    .getAnimations()
    .filter(animation => animation.playState === 'running' && !Number.isFinite(animation.effect?.getComputedTiming().endTime))
    .forEach(animation => {
      animation.pause()
      animation.currentTime = 0
    })
}

describe.skipIf(!inject('nativeVisualEnabled'))('native stories look as in their baselines', () => {
  // The map is keyed by the screenshot folder form of the id; the check below fails loudly if an
  // entry ever stops matching, instead of silently re-including its story.
  const excluded = new Set(stories.filter(({ id }) => EXCLUDED_STORIES[id.replaceAll('--', '-')] !== undefined))
  const entries = Object.keys(EXCLUDED_STORIES).length
  if (excluded.size !== entries) throw new Error(`the visual exclusion list has ${entries} entries but ${excluded.size} stories matched`)

  for (const story of stories.filter(story => !excluded.has(story))) {
    describe(story.id, () => {
      for (const theme of themes) {
        test(theme.name, async () => {
          // Stories render at the top-left corner, where the pointer starts, so it could hover a
          // story: a hovered label also hovers its control. Move it just outside the page, as the
          // legacy screenshots do.
          await userEvent.hover(page.elementLocator(document.documentElement), { position: { x: -1, y: -1 }, force: true })
          await story.render(theme.globals)
          // One frame, so that a story that opens its popup after insertion (requestAnimationFrame)
          // has done it before the capture.
          await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
          await document.fonts.ready
          await settleAnimations()
          // The whole <body>, so elements outside the story's root are in the screenshot.
          await expect.element(page.elementLocator(document.body)).toMatchScreenshot(`${story.id}/${theme.name}`)
        })
      }
    })
  }
})
