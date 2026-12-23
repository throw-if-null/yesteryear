// The retro theme's palette values. src/themes/retro.test.mjs checks the exported values and types.

/** The `data-palette` values of the retro theme. The first one is the default. */
export const retroPalettes = ['teal', 'blue', 'lavender', 'orange', 'brown'] as const

export type RetroPalette = (typeof retroPalettes)[number]
