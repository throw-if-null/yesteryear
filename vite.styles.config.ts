import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, posix, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const ROOT = dirname(fileURLToPath(import.meta.url))
const VIRTUAL_FOUNDATIONS = 'virtual:y2-foundations.css'
const RESOLVED_FOUNDATIONS = `\0${VIRTUAL_FOUNDATIONS}`

// Every family folder with its own stylesheet: the selective family entry set.
const families = readdirSync(resolve(ROOT, 'src/components'), { withFileTypes: true })
  .filter(entry => entry.isDirectory() && existsSync(resolve(ROOT, 'src/components', entry.name, `${entry.name}.css`)))
  .map(entry => entry.name)
  .sort()

// Builds dist/styles.css, the selective CSS files and the font files they reference. The complete
// stylesheet stays the one-import entry; each selective file is emitted in the layer `y2` so it
// composes with consumer layers without depending on load order (D-50).
export default defineConfig({
  // Relative font URLs, so the built stylesheets work wherever the consumer serves them from.
  base: './',
  plugins: [
    {
      name: 'y2-selective-css',
      resolveId(id) {
        if (id === VIRTUAL_FOUNDATIONS) return RESOLVED_FOUNDATIONS
      },
      load(id) {
        if (id !== RESOLVED_FOUNDATIONS) return
        return [
          `@import ${JSON.stringify(resolve(ROOT, 'src/tokens/tokens.css'))};`,
          `@import ${JSON.stringify(resolve(ROOT, 'src/themes/retro.css'))};`,
          '',
        ].join('\n')
      },
      generateBundle(_options, bundle) {
        for (const [fileName, item] of Object.entries(bundle)) {
          if (fileName === 'styles.css' || item.type !== 'asset' || !fileName.endsWith('.css')) continue
          // Vite resolves fonts against the package root for the complete stylesheet. A selective
          // file serves from its own folder, so point it at dist/fonts relative to that folder.
          const fontPath = posix.relative(posix.dirname(fileName), 'fonts')
          const source = String(item.source).replace(
            /url\((['"]?)\.\/fonts\//g,
            (_, quote) => `url(${quote}${fontPath}/`,
          )
          item.source = `@layer y2;@layer y2{${source}}`
        }
      },
    },
    {
      name: 'font-licenses',
      // The SIL Open Font License requires its text to ship with redistributed font files.
      generateBundle() {
        for (const font of ['space-mono', 'ibm-plex-sans']) {
          this.emitFile({
            type: 'asset',
            fileName: `fonts/${font}-LICENSE.txt`,
            source: readFileSync(new URL(`./node_modules/@fontsource/${font}/LICENSE`, import.meta.url), 'utf8'),
          })
        }
      },
    },
  ],
  build: {
    emptyOutDir: false,
    rolldownOptions: {
      input: {
        styles: resolve(ROOT, 'src/styles.css'),
        'styles/foundations': VIRTUAL_FOUNDATIONS,
        'styles/window-chrome': resolve(ROOT, 'src/window-chrome/window-chrome.css'),
        ...Object.fromEntries(families.map(family => [
          `components/${family}/style`,
          resolve(ROOT, `src/components/${family}/${family}.css`),
        ])),
      },
      output: {
        assetFileNames: asset => asset.names.some(name => name.endsWith('.css')) ? '[name].css' : 'fonts/[name][extname]',
      },
    },
  },
})
