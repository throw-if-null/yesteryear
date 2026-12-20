// Runs a mutation list: a component's `src/<component>/<name>.mutations.json`, or a fixture
// folder's `*.mutations.json`, such as `examples/htmx/htmx.mutations.json`. For each entry it
// changes one place in the source, runs the one test that must notice, and expects that test to
// fail. A test that still passes does not check the behavior its criterion names (D-22).
//
//   npm run test:mutations -- <component|fixture-folder> [--only <id>]...
//
// Format of a list:
//
//   {
//     "tests": {
//       "<key>": { "runner": "story-native", "file": "src/x/X.stories.ts", "name": "Ghost" },
//       "<key>": { "runner": "node", "file": "src/x/x.test.mjs", "name": "regular expression" }
//     },
//     "mutations": [
//       { "id": "...", "criterion": "...", "file": "src/x/x.ts", "find": "...", "replace": "...", "test": "<key>" },
//       { "id": "...", "criterion": "...", "file": "src/x/x.ts", "edits": [{ "find": "...", "replace": "..." }], "test": "<key>" }
//     ]
//   }
//
// - `find` must occur exactly once in `file`, as written, spaces and line breaks included. An entry
//   with `edits` makes several changes to the one file, in order, each with its own `find`.
// - `story-native` runs the story `name` (its Vitest test name, such as
//   "Secondary Pressed") of `file` in the Vitest project `storybook`. Vite reads
//   the source, so nothing is rebuilt.
// - `node` runs the tests of `file` whose name matches the regular expression `name`. They read
//   `dist/`, so the runner rebuilds what the change touches first: dist/styles.css for a `.css`
//   file, dist/ for any other file.
//
// Every entry runs in a temporary copy of the working tree (tracked and untracked files that git
// does not ignore, with `node_modules` linked), so the working tree itself is never written, and an
// interrupted run leaves nothing in it. The runner removes the copy when it ends, and on SIGINT,
// SIGTERM or SIGHUP. Each distinct test also runs once without a change: a test that fails or runs no test
// there cannot show that a change kills it.
import { spawn, spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const VITEST_CONFIG = 'vitest.mutation.config.ts'

// The partial rebuilds keep the rest of dist/: `vite build` empties its outDir by default, and a
// mutation of one file must not delete the stylesheet or the fonts another test reads.
const BUILDS = {
  css: ['npx vite build --config vite.styles.config.ts --emptyOutDir false'],
  core: ['npx vite build --emptyOutDir false', 'npx tsc -p tsconfig.build.json'],
}

/** Returns `text` with the one occurrence of `find` replaced, or throws if there is not exactly one. */
export function applyEdit(text, find, replace) {
  if (typeof find !== 'string' || find === '') throw new Error('"find" must be a non-empty string')
  const first = text.indexOf(find)
  if (first === -1) throw new Error('find text not found')
  if (text.indexOf(find, first + 1) !== -1) throw new Error('find text occurs more than once')
  return text.slice(0, first) + replace + text.slice(first + find.length)
}

/** Reads and checks one list. Throws a message that names the entry at fault. */
export function parseList(path) {
  const list = JSON.parse(readFileSync(path, 'utf8'))
  const tests = list.tests ?? {}
  for (const [key, test] of Object.entries(tests)) {
    if (!['story-native', 'node'].includes(test.runner)) throw new Error(`${path}: tests.${key}: unknown runner "${test.runner}"`)
    if (!test.file || !test.name) throw new Error(`${path}: tests.${key}: "file" and "name" are required`)
    // Optional: the exact number of tests the selector must run, so a group cannot silently widen.
    if (test.matches !== undefined && !(Number.isInteger(test.matches) && test.matches > 0)) {
      throw new Error(`${path}: tests.${key}: "matches" must be a positive integer`)
    }
    // Optional: the environment the test needs (the packed-consumer test needs UI_PACK=1).
    for (const [name, value] of Object.entries(test.env ?? {})) {
      if (typeof value !== 'string') throw new Error(`${path}: tests.${key}: env.${name} must be a string`)
    }
  }
  const ids = new Set()
  for (const entry of list.mutations ?? []) {
    for (const field of ['id', 'criterion', 'file', 'test']) {
      if (typeof entry[field] !== 'string') throw new Error(`${path}: an entry has no string "${field}" (id: ${entry.id ?? '?'})`)
    }
    entry.edits ??= [{ find: entry.find, replace: entry.replace }]
    for (const edit of entry.edits) {
      if (typeof edit.find !== 'string' || typeof edit.replace !== 'string') throw new Error(`${path}: ${entry.id}: "find" and "replace" must be strings`)
    }
    if (ids.has(entry.id)) throw new Error(`${path}: duplicate id "${entry.id}"`)
    ids.add(entry.id)
    if (!tests[entry.test]) throw new Error(`${path}: ${entry.id}: unknown test "${entry.test}"`)
  }
  if (!list.mutations?.length) throw new Error(`${path}: no mutations`)
  return { tests, mutations: list.mutations }
}

/** Returns the folder whose `*.mutations.json` files an argument runs: a component folder under
 *  src/, or a path with a separator, such as examples/htmx, from the repository root. */
export function listFolder(name) {
  return join(ROOT, name.includes('/') ? name : join('src', name))
}

const escapeRegExp = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

let current = null
let workdir = null

function cleanup() {
  if (workdir && process.env.UI_MUTATIONS_KEEP) console.error(`Kept ${workdir}`)
  // Retries: a just-killed child may still be writing into the copy.
  else if (workdir) rmSync(workdir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  workdir = null
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    if (current) try { process.kill(-current.pid, 'SIGKILL') } catch { /* already gone */ }
    // The cleanup never changes the outcome of the signal.
    try { cleanup() } catch (error) { console.error(error.message) }
    console.error(`\nInterrupted (${signal}). The temporary copy is removed; the working tree was not changed.`)
    process.exit(signal === 'SIGINT' ? 130 : 143)
  })
}

/** Runs a shell command in `cwd`, collecting its output. Resolves with the exit code and the output. */
function run(command, cwd, env = {}) {
  return new Promise(resolvePromise => {
    const child = spawn(command, { cwd, shell: true, detached: true, env: { ...process.env, ...env, FORCE_COLOR: '0' } })
    current = child
    let output = ''
    child.stdout.on('data', chunk => { output += chunk })
    child.stderr.on('data', chunk => { output += chunk })
    child.on('close', code => {
      current = null
      resolvePromise({ code: code ?? 1, output })
    })
  })
}

function copyWorkingTree(target) {
  const listed = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, maxBuffer: 1 << 28 })
  if (listed.status !== 0) throw new Error('git ls-files failed')
  for (const file of listed.stdout.toString().split('\0')) {
    // The screenshots are 100s of files that no mutation test reads.
    if (!file || file.includes('__screenshots__/') || !existsSync(join(ROOT, file))) continue
    mkdirSync(dirname(join(target, file)), { recursive: true })
    copyFileSync(join(ROOT, file), join(target, file))
  }
  symlinkSync(join(ROOT, 'node_modules'), join(target, 'node_modules'), 'dir')
  // Vite serves a file outside its root only if its config allows it, and the linked node_modules
  // is outside the root of the copy.
  writeFileSync(join(target, VITEST_CONFIG), [
    "import { mergeConfig } from 'vitest/config'",
    "import base from './vitest.config.ts'",
    `export default mergeConfig(base, { server: { fs: { allow: ['.', ${JSON.stringify(join(ROOT, 'node_modules'))}] } } })`,
    '',
  ].join('\n'))
}

/** Classifies one test result: a failing test kills the mutation, a passing one survives it, and
 *  a run that executed no test proves nothing. */
export function classify({ failed, passed }) {
  if (failed > 0) return 'killed'
  if (passed > 0) return 'SURVIVED'
  return 'error: no test ran'
}

/** Runs one test in `cwd`. Resolves with { failed, passed, output }. */
async function runTest(test, cwd) {
  const env = test.env ?? {}
  if (test.runner === 'node') {
    const { output } = await run(`node --test --test-reporter=tap --test-name-pattern=${JSON.stringify(test.name)} ${JSON.stringify(test.file)}`, cwd, env)
    const count = label => Number(output.match(new RegExp(`^# ${label} (\\d+)`, 'm'))?.[1] ?? 0)
    return { failed: count('fail'), passed: count('pass'), output }
  }
  const project = 'storybook'
  const report = join(cwd, '.mutation-report.json')
  rmSync(report, { force: true })
  const { output } = await run(
    `npx vitest run --config ${VITEST_CONFIG} --project ${project} ${JSON.stringify(test.file)} -t ${JSON.stringify(`^${escapeRegExp(test.name)}$`)} --reporter=json --outputFile=${JSON.stringify(report)}`,
    cwd,
    env,
  )
  if (!existsSync(report)) return { failed: 0, passed: 0, output }
  const json = JSON.parse(readFileSync(report, 'utf8'))
  const messages = json.testResults.map(result => result.message).filter(Boolean).join('\n')
  return { failed: json.numFailedTests, passed: json.numPassedTests, output: output + messages }
}

async function build(file, test, cwd) {
  if (test.runner !== 'node') return null
  for (const command of BUILDS[file.endsWith('.css') ? 'css' : 'core']) {
    const result = await run(command, cwd)
    if (result.code !== 0) return result.output
  }
  return null
}

async function runList(path, only) {
  const { tests, mutations: all } = parseList(path)
  const mutations = only.length > 0 ? all.filter(entry => only.includes(entry.id)) : all
  // With --only, a list that has no matching entry is skipped: the flag selects entries across
  // the folder's lists, and main() fails only when no list has one.
  if (mutations.length === 0) return []
  const rows = []

  // The baseline: each distinct test passes on the unchanged copy.
  const baselines = new Map()
  if (Object.values(tests).some(test => test.runner === 'node')) {
    const result = await run('npm run build', workdir)
    if (result.code !== 0) throw new Error(`npm run build failed in the copy:\n${result.output}`)
  }
  for (const key of new Set(mutations.map(entry => entry.test))) {
    const test = tests[key]
    const result = await runTest(test, workdir)
    const matched = result.passed + result.failed
    if (result.failed > 0 || result.passed === 0) {
      throw new Error(`Test "${key}" must pass without a change, and run at least one test (passed ${result.passed}, failed ${result.failed}):\n${result.output.slice(-2000)}`)
    }
    // A declared match count keeps a group selector from silently widening.
    if (test.matches !== undefined && matched !== test.matches) {
      throw new Error(`Test "${key}" must run exactly ${test.matches} tests, but ran ${matched}:\n${result.output.slice(-2000)}`)
    }
    baselines.set(key, result.passed)
  }

  for (const entry of mutations) {
    const test = tests[entry.test]
    const target = join(workdir, entry.file)
    const row = { id: entry.id, criterion: entry.criterion, status: '' }
    rows.push(row)
    const original = existsSync(target) ? readFileSync(target, 'utf8') : null
    if (original === null) {
      row.status = 'not applied: file not found'
      continue
    }
    try {
      writeFileSync(target, entry.edits.reduce((text, edit) => applyEdit(text, edit.find, edit.replace), original))
    } catch (error) {
      row.status = `not applied: ${error.message}`
      continue
    }
    try {
      const buildError = await build(entry.file, test, workdir)
      if (buildError !== null) {
        row.status = 'error: the build failed'
        row.detail = buildError.slice(-1500)
        continue
      }
      const result = await runTest(test, workdir)
      row.status = classify(result)
      if (row.status.startsWith('error')) row.detail = result.output.slice(-1500)
    } finally {
      writeFileSync(target, original)
      // dist/ must not keep this change for the next entry.
      if (test.runner === 'node') await build(entry.file, test, workdir)
    }
    console.error(`  ${row.id}: ${row.status}`)
  }
  return rows
}

function printTable(rows) {
  const columns = ['id', 'criterion', 'status']
  const widths = columns.map(column => Math.max(column.length, ...rows.map(row => row[column].length)))
  const line = row => columns.map((column, index) => row[column].padEnd(widths[index])).join('  ').trimEnd()
  console.log(line({ id: 'id', criterion: 'criterion', status: 'result' }))
  console.log(widths.map(width => '-'.repeat(width)).join('  '))
  for (const row of rows) console.log(line(row))
}

async function main(argv) {
  const only = []
  const names = []
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === '--only') only.push(argv[(index += 1)])
    else names.push(argv[index])
  }
  if (names.length !== 1) {
    console.error('Usage: npm run test:mutations -- <component|fixture-folder> [--only <id>]...')
    return 2
  }
  const folder = listFolder(names[0])
  const files = existsSync(folder) ? readdirSync(folder).filter(name => name.endsWith('.mutations.json')) : []
  if (files.length === 0) {
    console.error(`No ${relative(ROOT, folder)}/*.mutations.json found.`)
    return 2
  }

  const started = Date.now()
  workdir = mkdtempSync(join(tmpdir(), 'y2-mutations-'))
  let failures = 0
  let ran = 0
  try {
    copyWorkingTree(workdir)
    for (const file of files) {
      const path = join(folder, file)
      console.error(`${file}`)
      const rows = await runList(path, only)
      if (rows.length === 0) continue
      ran += rows.length
      console.log()
      printTable(rows)
      for (const row of rows) if (row.detail) console.error(`\n${row.id}:\n${row.detail}`)
      const bad = rows.filter(row => row.status !== 'killed')
      failures += bad.length
      console.log(`\n${rows.length - bad.length} of ${rows.length} killed in ${Math.round((Date.now() - started) / 1000)} s`)
    }
    if (only.length > 0 && ran === 0) throw new Error('No entry matches --only')
  } catch (error) {
    console.error(error.message)
    return 1
  } finally {
    cleanup()
  }
  return failures === 0 ? 0 : 1
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main(process.argv.slice(2))
}
