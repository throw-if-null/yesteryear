import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const css = readFileSync(join(here, '..', 'progress.css'), 'utf8')

test('progress css: the fill resolves to the accent token', () => {
  assert.match(css, /background-color:\s*var\(--y2-color-accent\);/)
})

test('progress css: the webkit progress bar is neutralized', () => {
  assert.match(css, /\.y2-progress::-webkit-progress-bar\s*\{[^}]*background-color:\s*transparent;/)
})