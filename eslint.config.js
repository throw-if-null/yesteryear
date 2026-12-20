import { readdirSync } from 'node:fs'
import js from '@eslint/js'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'
import { CROSSCUTS } from './scripts/architecture-check.mjs'

// Every folder of src/ that is not a crosscut is a component family (scripts/architecture-check.mjs
// holds the list of crosscuts). A module may import another folder only when it is a crosscut.
const families = readdirSync(new URL('./src/', import.meta.url), { withFileTypes: true })
  .filter(entry => entry.isDirectory() && !CROSSCUTS.has(entry.name))
  .map(entry => entry.name)
  .sort()

const noFamilyImports = families.flatMap(family => [`../${family}`, `../${family}/*`])

// A relative import written without the emitted .js extension breaks the package's module
// resolution in dist/ (AGENTS.md).
const relativeImport = 'ImportDeclaration[source.value=/^\\.\\.?\\//]'
const relativeExport = direction => `${direction}[source.value=/^\\.\\.?\\//]`

const syntaxRules = [
  {
    selector: "MemberExpression[object.name='process'][property.name=/^(stdout|stderr)$/]",
    message: 'The package never writes to stdout or stderr; the default diagnostic is silence (LIB-5).',
  },
  {
    selector: "MemberExpression[object.name='process'][property.value=/^(stdout|stderr)$/]",
    message: 'The package never writes to stdout or stderr; the default diagnostic is silence (LIB-5).',
  },
  {
    selector: `${relativeImport}:not([source.value=/\\.js$/])`,
    message: 'A relative import ends in .js, the extension of the emitted module (AGENTS.md).',
  },
  {
    selector: `${relativeExport('ExportNamedDeclaration')}:not([source.value=/\\.js$/])`,
    message: 'A relative export ends in .js, the extension of the emitted module (AGENTS.md).',
  },
  {
    selector: `${relativeExport('ExportAllDeclaration')}:not([source.value=/\\.js$/])`,
    message: 'A relative export ends in .js, the extension of the emitted module (AGENTS.md).',
  },
  {
    selector: 'ImportExpression[source.value=/^\\.\\.?\\//]:not([source.value=/\\.js$/])',
    message: 'A relative dynamic import ends in .js, the extension of the emitted module (AGENTS.md).',
  },
  {
    selector: "ImportDeclaration:not([source.value=/^\\./]):not([source.value=/^storybook\\//]):not([source.value=/^@storybook\\//]):not([source.value=/^react/]):not([source.value=/^@base-ui/])",
    message: 'The package core imports no runtime dependency (D-04): only its own modules, and a story its test tooling.',
  },
]

// A story imports the package only through ../index: never a family, a crosscut or an internal
// module (AGENTS.md).
const storySyntax = {
  selector: `${relativeImport}:not([source.value=/^\\.\\.\\/index\\.js$/])`,
  message: 'A story imports the package only through ../index (AGENTS.md).',
}

const realmMessage = "Resolve the element's realm with controllerRealm and use its document or window (D-42)."

export default defineConfig([
  globalIgnores(['dist', 'storybook-static', 'storybook-native-static']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    files: ['src/**/*.ts'],
    rules: {
      'no-console': 'error',
      'no-restricted-imports': ['error', {
        patterns: [
          {
            group: ['react', 'react/*', 'react-dom', 'react-dom/*', '@base-ui', '@base-ui/*'],
            message: 'The package is framework-free: no React and no Base UI (D-04).',
          },
          {
            group: noFamilyImports,
            message: 'A component family imports only a crosscut, and a crosscut imports no family (COMPOSE-1, D-28).',
          },
        ],
      }],
      'no-restricted-syntax': ['error', ...syntaxRules],
    },
  },
  {
    files: ['src/**/*.ts'],
    ignores: ['src/**/*.stories.ts', 'src/realm/**'],
    rules: {
      'no-restricted-globals': ['error',
        { name: 'document', message: realmMessage },
        { name: 'window', message: realmMessage },
      ],
    },
  },
  {
    files: ['src/**/*.stories.ts'],
    rules: {
      'no-restricted-syntax': ['error', ...syntaxRules, storySyntax],
    },
  },
])
