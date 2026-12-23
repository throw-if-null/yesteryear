import { YesteryearError } from '../yesteryear-error/yesteryear-error.js'

/**
 * The eight role colors a palette defines (D-46): `bg`, `surface`, `border`, `muted`, `text`,
 * `primary`, `accent` and `danger`. A custom palette supplies all eight; the other palette tokens
 * derive from them in `src/tokens/tokens.css`, and the mapping from palette tokens to the
 * `--y2-color-*` semantic tokens stays the package's (D-45).
 */
export const PALETTE_TOKENS = ['bg', 'surface', 'border', 'muted', 'text', 'primary', 'accent', 'danger'] as const

export type PaletteToken = (typeof PALETTE_TOKENS)[number]

/**
 * The palette tokens that derive from the eight roles in `src/tokens/tokens.css` (D-46), with
 * `color-mix(in oklab, ...)`:
 *
 * - `neutral-0` = `bg`
 * - `neutral-50` = 50% `bg` + 50% `surface`
 * - `neutral-100` = `surface`
 * - `neutral-200` = 50% `surface` + 50% `border`
 * - `neutral-300` = `border`
 * - `neutral-400` = 50% `border` + 50% `muted`
 * - `neutral-600` = `muted`
 * - `neutral-700` = 50% `muted` + 50% `text`
 * - `neutral-800` = `text`
 * - `primary-light` = 20% `primary` + 80% `bg`
 * - `accent-hover` = 85% `accent` + 15% `text`
 * - `red-200` = 60% `danger` + 40% `bg`
 * - `red-300` = `danger`
 * - `paper` = `bg`
 * - `purple-600` = 50% `primary` + 50% `accent`
 *
 * `on-primary` is also derived: it is the palette's `text` unless the palette authors the optional
 * `on-primary` key, as Vaporwave does with its `bg`.
 */
export const DERIVED_TOKENS = [
  'neutral-0',
  'neutral-50',
  'neutral-100',
  'neutral-200',
  'neutral-300',
  'neutral-400',
  'neutral-600',
  'neutral-700',
  'neutral-800',
  'primary-light',
  'accent-hover',
  'red-200',
  'red-300',
  'paper',
  'purple-600',
] as const

export type DerivedPaletteToken = (typeof DERIVED_TOKENS)[number]

/**
 * A complete color scheme: a CSS color for each of the eight palette roles, plus an optional
 * `on-primary` color for text on `primary`. When `on-primary` is omitted, it defaults to `text`.
 */
export type Palette = Record<PaletteToken, string> & { 'on-primary'?: string }

const property = (token: string) => `--y2-palette-${token}`

/**
 * Checks a value as a palette and returns a copy holding the eight palette roles and, when
 * present, `on-primary`. Raises a `YesteryearError`, `invalid-argument`, with one of:
 *
 * - `palette/not-an-object`: the value is not an object.
 * - `palette/missing-token`: a palette role has no value.
 * - `palette/invalid-color`: a role or `on-primary` value is not a CSS color.
 * - `palette/unknown-token`: the object has a key that is not a palette role or `on-primary`.
 */
function checked(value: unknown): Palette {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new YesteryearError('invalid-argument', 'palette/not-an-object', 'A palette is an object of palette tokens.')
  }
  const record = value as Record<string, unknown>
  const palette = {} as Palette
  for (const token of PALETTE_TOKENS) {
    const color = record[token]
    if (color === undefined) {
      throw new YesteryearError('invalid-argument', 'palette/missing-token', `The palette has no "${token}" color.`)
    }
    if (typeof color !== 'string' || !CSS.supports('color', color)) {
      throw new YesteryearError('invalid-argument', 'palette/invalid-color', `The palette's "${token}" is not a CSS color.`)
    }
    palette[token] = color
  }
  if (record['on-primary'] !== undefined) {
    const color = record['on-primary']
    if (typeof color !== 'string' || !CSS.supports('color', color)) {
      throw new YesteryearError('invalid-argument', 'palette/invalid-color', `The palette's "on-primary" is not a CSS color.`)
    }
    palette['on-primary'] = color
  }
  for (const key of Object.keys(record)) {
    if (key === 'on-primary') continue
    if (!(PALETTE_TOKENS as readonly string[]).includes(key)) {
      throw new YesteryearError('invalid-argument', 'palette/unknown-token', `"${key}" is not a palette token.`)
    }
  }
  return palette
}

/**
 * Applies a palette to an element by setting its eight role tokens as custom properties, and
 * `on-primary` when the palette authors it, so the element and its subtree render with it. The
 * derived palette tokens resolve on the root and on an element that carries `data-palette`
 * (`src/tokens/tokens.css`, D-46), so apply a palette to `document.documentElement` or such an
 * element. It stores nothing: a consumer that wants to keep the palette saves the text of
 * `serializePalette` wherever it decides.
 *
 * Raises a `YesteryearError` as `checked` documents, before it changes the element.
 */
export function applyPalette(root: HTMLElement, palette: Palette): void {
  const valid = checked(palette)
  for (const token of PALETTE_TOKENS) root.style.setProperty(property(token), valid[token])
  if (valid['on-primary'] === undefined) root.style.removeProperty(property('on-primary'))
  else root.style.setProperty(property('on-primary'), valid['on-primary'])
}

/**
 * Reads the eight palette roles that apply to an element, as its computed style reports them,
 * plus `on-primary` when the element authors it explicitly (including a value equal to `text`)
 * or when it differs from `text`. An element with no applied palette returns the roles in force
 * there, from the stylesheet or a palette on an ancestor.
 */
export function readPalette(root: Element): Palette {
  const style = getComputedStyle(root)
  const palette = {} as Palette
  for (const token of PALETTE_TOKENS) palette[token] = style.getPropertyValue(property(token)).trim()
  const onPrimary = style.getPropertyValue(property('on-primary')).trim()
  const inlineOnPrimary = (root as HTMLElement).style?.getPropertyValue(property('on-primary')).trim() ?? ''
  if (inlineOnPrimary !== '' || (onPrimary !== '' && onPrimary !== palette.text)) {
    palette['on-primary'] = onPrimary || inlineOnPrimary
  }
  return palette
}

/**
 * The stable text of a palette: one JSON object with the eight roles in their declared order and
 * `on-primary` when present, so the same palette always serializes to the same string, whatever
 * order its keys were written in. Raises a `YesteryearError` as `checked` documents.
 */
export function serializePalette(palette: Palette): string {
  const valid = checked(palette)
  const entries: Array<[string, string]> = PALETTE_TOKENS.map(token => [token, valid[token]])
  if (valid['on-primary'] !== undefined) entries.push(['on-primary', valid['on-primary']])
  return JSON.stringify(Object.fromEntries(entries))
}

/**
 * Parses the text `serializePalette` writes (or any JSON object of the same shape) into a checked
 * palette. Raises a `YesteryearError`, `invalid-argument` `palette/invalid-json`, when the text is
 * not JSON, and the errors of `checked` for a JSON value that is not a complete palette.
 */
export function parsePalette(json: string): Palette {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    throw new YesteryearError('invalid-argument', 'palette/invalid-json', 'A serialized palette is JSON.')
  }
  return checked(parsed)
}
