import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const built = join(here, '..', '..', '..', '..', 'dist', 'components', 'progress', 'style.css')

test('engine-fills: the shipped stylesheet paints the fill on both engines\' progress pseudos', () => {
  assert.ok(existsSync(built), `${built} is missing: run \`npm run build\` first.`)
  const css = readFileSync(built, 'utf8')
  assert.match(css, /\.y2-progress::-webkit-progress-value[^}]*background-color:\s*var\(--y2-color-accent\)/)
  assert.match(css, /\.y2-progress::-moz-progress-bar[^}]*background-color:\s*var\(--y2-color-accent\)/)
  assert.match(css, /\.y2-progress::-webkit-progress-bar\{[^}]*background-color:(transparent|#0000)/)
})