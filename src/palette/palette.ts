import { YesteryearError } from '../yesteryear-error/yesteryear-error.js'

/**
 * The palette-scale tokens a palette defines: every palette value the semantic layer of
 * `src/tokens/tokens.css` reads. A custom palette supplies all of them; the mapping from them to
 * the `--y2-color-*` tokens stays the package's (D-45).
 */
export const PALETTE_TOKENS = [
  'accent',
  'accent-hover',
  'neutral-0',
  'neutral-50',
  'neutral-100',
  'neutral-200',
  'neutral-300',
  'neutral-400',
  'neutral-600',
  'neutral-700',
  'neutral-800',
  'on-primary',
  'paper',
  'primary',
  'primary-light',
  'purple-600',
  'red-200',
  'red-300',
] as const

export type PaletteToken = (typeof PALETTE_TOKENS)[number]

/** A complete color scheme: a CSS color for every palette token. */
export type Palette = Record<PaletteToken, string>

const property = (token: PaletteToken) => `--y2-palette-${token}`

/**
 * Checks a value as a palette and returns a copy holding exactly the palette tokens. Raises a
 * `YesteryearError`, `invalid-argument`, with one of:
 *
 * - `palette/not-an-object`: the value is not an object.
 * - `palette/missing-token`: a palette token has no value.
 * - `palette/invalid-color`: a value is not a CSS color.
 * - `palette/unknown-token`: the object has a key that is not a palette token.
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
  for (const key of Object.keys(record)) {
    if (!(PALETTE_TOKENS as readonly string[]).includes(key)) {
      throw new YesteryearError('invalid-argument', 'palette/unknown-token', `"${key}" is not a palette token.`)
    }
  }
  return palette
}

/**
 * Applies a palette to an element by setting its palette tokens as custom properties, so the
 * element and its subtree render with it. It stores nothing: a consumer that wants to keep the
 * palette saves the text of `serializePalette` wherever it decides.
 *
 * Raises a `YesteryearError` as `checked` documents, before it changes the element.
 */
export function applyPalette(root: HTMLElement, palette: Palette): void {
  const valid = checked(palette)
  for (const token of PALETTE_TOKENS) root.style.setProperty(property(token), valid[token])
}

/**
 * Reads the palette tokens that apply to an element, as its computed style reports them. An
 * element with no applied palette returns the tokens in force there, from the stylesheet or a
 * palette on an ancestor.
 */
export function readPalette(root: Element): Palette {
  const style = getComputedStyle(root)
  const palette = {} as Palette
  for (const token of PALETTE_TOKENS) palette[token] = style.getPropertyValue(property(token)).trim()
  return palette
}

/**
 * The stable text of a palette: one JSON object with the palette tokens in their declared order,
 * so the same palette always serializes to the same string, whatever order its keys were written
 * in. Raises a `YesteryearError` as `checked` documents.
 */
export function serializePalette(palette: Palette): string {
  const valid = checked(palette)
  return JSON.stringify(Object.fromEntries(PALETTE_TOKENS.map(token => [token, valid[token]])))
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
