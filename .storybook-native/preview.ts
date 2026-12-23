import type { Decorator, Preview } from '@storybook/html-vite'
import '../src/styles.css'
import { retroPalettes } from '../src/index.js'

// The palette goes on <html>, as README tells consumers to put it, so that the root
// styling of tokens.css (page background, text color and font) and every element in <body> follow
// it.
const withPalette: Decorator = (story, context) => {
  const root = document.documentElement
  root.dataset.palette = context.globals.palette as string
  return story()
}

const preview: Preview = {
  decorators: [withPalette],
  globalTypes: {
    palette: {
      description: 'Palette of the retro theme',
      toolbar: {
        title: 'Palette',
        icon: 'circlehollow',
        items: retroPalettes.map(p => ({ value: p, title: p[0].toUpperCase() + p.slice(1) })),
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { palette: 'pastel' },
  parameters: {
    layout: 'centered',
    // Accessibility violations fail the story's test. The check covers <body>, so elements outside
    // the story's root are checked too.
    a11y: { test: 'error', context: 'body' },
  },
}

export default preview
