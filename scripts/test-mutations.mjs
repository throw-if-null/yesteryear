// Runs a mutation list: a component's `src/components/<component>/<name>.mutations.json`, or a
// fixture folder's `*.mutations.json`, such as `examples/htmx/htmx.mutations.json` or
// `testing/consumer.mutations.json`. For each entry it
// changes one place in the source, runs the one test that must notice, and expects that test to
// fail. A test that still passes does not check the behavior its criterion names (D-22).
//
//   npm run test:mutations -- <component|fixture-folder> [options]
//
// Options:
//   --only <id>          run one entry; repeatable
//   --all                ignore the manifest and run every selected entry
//   --concurrency <n>    entries run at once (default: half the cores, at most 4)
//   --manifest <path>    the manifest file (default: .cache/mutations.json, never committed)
//
// A run that ends green writes the manifest: one fingerprint per entry, over the source file it
// changes, its edits, the test that must notice and that test's file. The next run reports an
// entry whose fingerprint is unchanged as `cached` and skips it; a changed entry runs again. A
// survivor, a build failure or a test that did not run exits non-zero and leaves the manifest
// without that entry, so the next run repeats it. `--all` forces a full run, and rewrites the
// manifest from it.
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
//   `dist/`, so the runner rebuilds what the change touches first: the built stylesheets for a
//   `.css` file or `vite.styles.config.ts`, the JS modules for any other file.
//
// Every entry runs in a temporary copy of the working tree (tracked and untracked files that git
// does not ignore, with `node_modules` linked), so the working tree itself is never written, and an
// interrupted run leaves nothing in it. One copy per worker lets several entries run at once; each
// entry prints its own result, in list order, however the entries finish. The runner removes the
// copies when it ends, and on SIGINT, SIGTERM or SIGHUP. Each distinct test also runs once without
// a change: a test that fails or runs no test there cannot show that a change kills it.
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const VITEST_CONFIG = 'vitest.mutation.config.ts'

// The default manifest: a cache under the ignored .cache/ directory, never committed.
export const MANIFEST = join(ROOT, '.cache', 'mutations.json')

// Bumped when a change to the runner makes an old manifest's verdicts unreliable.
const MANIFEST_VERSION = 1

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
 *  src/components/, or a path with a separator, such as examples/htmx or testing, from
 *  the repository root. */
export function listFolder(name) {
  return join(ROOT, name.includes('/') ? name : join('src', 'components', name))
}

const escapeRegExp = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The manifest key of one entry: its list and its id. */
export function entryKey(listPath, entry) {
  return `${relative(ROOT, listPath).split('\\').join('/')}#${entry.id}`
}

/**
 * The fingerprint of one entry: the content of the source file it changes, its edits, the test
 * that must notice, and the content of that test's file. An entry is cached only when all of them
 * are unchanged, so a changed assertion or a changed edit runs the entry again.
 */
export function entryFingerprint(entry, test, source, testSource) {
  return createHash('sha256').update(JSON.stringify({
    file: entry.file,
    edits: entry.edits,
    test,
    source,
    testSource,
  })).digest('hex')
}

/** Reads a manifest. A missing, unreadable or older-version file is an empty one: the cache is
 *  never a source of truth, and every entry runs without it. */
export function loadManifest(path) {
  try {
    const manifest = JSON.parse(readFileSync(path, 'utf8'))
    return manifest.version === MANIFEST_VERSION && manifest.entries ? manifest.entries : {}
  } catch {
    return {}
  }
}

/** Writes a manifest, sorted, through a temporary file, so an interrupted write keeps the old one. */
export function saveManifest(path, entries) {
  mkdirSync(dirname(path), { recursive: true })
  const sorted = Object.fromEntries(Object.entries(entries).sort(([left], [right]) => left.localeCompare(right)))
  const temporary = `${path}.${process.pid}.tmp`
  writeFileSync(temporary, `${JSON.stringify({ version: MANIFEST_VERSION, entries: sorted }, null, 2)}\n`)
  renameSync(temporary, path)
}

/** Splits the entries of a list into the ones the manifest holds and the ones to run, in order.
 *  `all` ignores the manifest and returns every entry as pending. */
export function partitionCached(entries, manifest, all = false) {
  if (all) return { cached: [], pending: entries }
  const cached = []
  const pending = []
  for (const entry of entries) (manifest[entry.key] === entry.fingerprint ? cached : pending).push(entry)
  return { cached, pending }
}

/** The manifest after a run: an entry that was killed or cached keeps its fingerprint, and any
 *  other result removes it, so the next run repeats it. */
export function nextManifest(manifest, results) {
  const next = { ...manifest }
  for (const result of results) {
    if (result.status === 'killed' || result.status === 'cached') next[result.key] = result.fingerprint
    else delete next[result.key]
  }
  return next
}

/** Runs `fn` over `items`, at most `concurrency` at a time, and returns the results in the order of
 *  `items`, whatever order they finish in. A failure stops new tasks, waits for the running ones,
 *  and then throws: a caller's cleanup never runs under a task that is still running. */
export async function runPool(items, concurrency, fn) {
  const results = new Array(items.length)
  let next = 0
  let failure = null
  const lanes = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (failure === null) {
      const index = next
      next += 1
      if (index >= items.length) return
      try {
        results[index] = await fn(items[index], index)
      } catch (error) {
        failure = error
      }
    }
  })
  await Promise.all(lanes)
  if (failure !== null) throw failure
  return results
}

/** The default number of entries at once: half the cores, at most 4. */
export function defaultConcurrency() {
  return Math.min(4, Math.max(1, Math.floor(availableParallelism() / 2)))
}

const children = new Set()
const workers = []

function cleanup() {
  for (const worker of workers) {
    if (process.env.UI_MUTATIONS_KEEP) console.error(`Kept ${worker.workdir}`)
    // Retries: a just-killed child may still be writing into the copy.
    else rmSync(worker.workdir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  }
  workers.length = 0
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    for (const child of children) try { process.kill(-child.pid, 'SIGKILL') } catch { /* already gone */ }
    // The cleanup never changes the outcome of the signal.
    try { cleanup() } catch (error) { console.error(error.message) }
    console.error(`\nInterrupted (${signal}). The temporary copies are removed; the working tree was not changed.`)
    process.exit(signal === 'SIGINT' ? 130 : 143)
  })
}

/** Runs a shell command in `cwd`, collecting its output. Resolves with the exit code and the output. */
function run(command, cwd, env = {}) {
  return new Promise(resolvePromise => {
    const child = spawn(command, { cwd, shell: true, detached: true, env: { ...process.env, ...env, FORCE_COLOR: '0' } })
    children.add(child)
    let output = ''
    child.stdout.on('data', chunk => { output += chunk })
    child.stderr.on('data', chunk => { output += chunk })
    child.on('close', code => {
      children.delete(child)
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
  // is outside the root of the copy. Vite resolves the link, so the allowed path is the real one.
  writeFileSync(join(target, VITEST_CONFIG), [
    "import { mergeConfig } from 'vitest/config'",
    "import base from './vitest.config.ts'",
    `export default mergeConfig(base, { server: { fs: { allow: ['.', ${JSON.stringify(realpathSync(join(ROOT, 'node_modules')))}] } } })`,
    '',
  ].join('\n'))
}

/** Creates one working copy, and returns the worker that runs entries in it. */
function createWorker() {
  const workdir = mkdtempSync(join(tmpdir(), 'y2-mutations-'))
  copyWorkingTree(workdir)
  const worker = { workdir, built: false }
  workers.push(worker)
  return worker
}

/** Builds the whole dist/ in a worker once, before its first node test. */
async function ensureBuilt(worker) {
  if (worker.built) return
  const result = await run('npm run build', worker.workdir)
  if (result.code !== 0) throw new Error(`npm run build failed in the copy:\n${result.output}`)
  worker.built = true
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
  const styles = file.endsWith('.css') || file === 'vite.styles.config.ts'
  for (const command of BUILDS[styles ? 'css' : 'core']) {
    const result = await run(command, cwd)
    if (result.code !== 0) return result.output
  }
  return null
}

/** Runs one entry in a worker, and returns its row. */
async function runEntry(entry, test, worker) {
  const row = { id: entry.id, criterion: entry.criterion, status: '', key: entry.key, fingerprint: entry.fingerprint }
  const target = join(worker.workdir, entry.file)
  if (!existsSync(target)) {
    row.status = 'not applied: file not found'
    return row
  }
  const original = readFileSync(target, 'utf8')
  try {
    writeFileSync(target, entry.edits.reduce((text, edit) => applyEdit(text, edit.find, edit.replace), original))
  } catch (error) {
    row.status = `not applied: ${error.message}`
    return row
  }
  try {
    if (test.runner === 'node') await ensureBuilt(worker)
    const buildError = await build(entry.file, test, worker.workdir)
    if (buildError !== null) {
      row.status = 'error: the build failed'
      row.detail = buildError.slice(-1500)
      return row
    }
    const result = await runTest(test, worker.workdir)
    row.status = classify(result)
    if (row.status.startsWith('error')) row.detail = result.output.slice(-1500)
  } finally {
    writeFileSync(target, original)
    // dist/ must not keep this change for the next entry.
    if (test.runner === 'node') await build(entry.file, test, worker.workdir)
  }
  return row
}

/** Runs one list: the baselines of its selected entries, then the entries themselves, in the
 *  workers, and returns its rows in list order. Cached entries get a row without running. */
async function runList(path, only, options, manifest) {
  const { tests, mutations: all } = parseList(path)
  const mutations = only.length > 0 ? all.filter(entry => only.includes(entry.id)) : all
  // With --only, a list that has no matching entry is skipped: the flag selects entries across
  // the folder's lists, and main() fails only when no list has one.
  if (mutations.length === 0) return []
  const entries = mutations.map(entry => {
    const target = join(ROOT, entry.file)
    const test = tests[entry.test]
    const testFile = join(ROOT, test.file)
    return {
      ...entry,
      key: entryKey(path, entry),
      fingerprint: entryFingerprint(
        entry,
        test,
        existsSync(target) ? readFileSync(target, 'utf8') : '',
        existsSync(testFile) ? readFileSync(testFile, 'utf8') : '',
      ),
    }
  })
  const { cached, pending } = partitionCached(entries, manifest, options.all)
  const rows = new Map()
  for (const entry of cached) rows.set(entry.id, { id: entry.id, criterion: entry.criterion, status: 'cached', key: entry.key, fingerprint: entry.fingerprint })

  if (pending.length > 0) {
    // One working copy per concurrent entry, created on the first list that needs one and shared
    // by the lists after it.
    while (options.workers.length < Math.min(options.concurrency, pending.length)) options.workers.push(createWorker())
    const pool = options.workers
    const free = [...pool]
    const first = pool[0]

    // The baseline: each distinct test of the pending entries passes on the unchanged copy. One
    // copy checks it for every worker: all copies start equal to the working tree.
    for (const key of new Set(pending.map(entry => entry.test))) {
      const test = tests[key]
      if (test.runner === 'node') await ensureBuilt(first)
      const result = await runTest(test, first.workdir)
      const matched = result.passed + result.failed
      if (result.failed > 0 || result.passed === 0) {
        throw new Error(`Test "${key}" must pass without a change, and run at least one test (passed ${result.passed}, failed ${result.failed}):\n${result.output.slice(-2000)}`)
      }
      // A declared match count keeps a group selector from silently widening.
      if (test.matches !== undefined && matched !== test.matches) {
        throw new Error(`Test "${key}" must run exactly ${test.matches} tests, but ran ${matched}:\n${result.output.slice(-2000)}`)
      }
    }

    // Entries stream their lines in list order, however the workers finish them.
    const done = new Array(pending.length)
    let printed = 0
    const printDone = () => {
      while (printed < done.length && done[printed]) {
        const row = done[printed]
        console.error(`  ${row.id}: ${row.status}`)
        printed += 1
      }
    }
    const results = await runPool(pending, pool.length, async (entry, index) => {
      // One entry per worker at a time; the worker returns to the pool when the entry ends.
      const worker = free.shift()
      let row
      try {
        row = await runEntry(entry, tests[entry.test], worker)
      } finally {
        free.push(worker)
      }
      done[index] = row
      printDone()
      return row
    })
    for (const row of results) rows.set(row.id, row)
  }
  return mutations.map(entry => rows.get(entry.id))
}

function printTable(rows) {
  const columns = ['id', 'criterion', 'status']
  const widths = columns.map(column => Math.max(column.length, ...rows.map(row => row[column].length)))
  const line = row => columns.map((column, index) => row[column].padEnd(widths[index])).join('  ').trimEnd()
  console.log(line({ id: 'id', criterion: 'criterion', status: 'result' }))
  console.log(widths.map(width => '-'.repeat(width)).join('  '))
  for (const row of rows) console.log(line(row))
}

export async function main(argv) {
  const only = []
  const names = []
  const options = { all: false, concurrency: defaultConcurrency(), manifest: MANIFEST, workers: [] }
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]
    if (argument === '--only') only.push(argv[(index += 1)])
    else if (argument === '--all') options.all = true
    else if (argument === '--concurrency') {
      const value = argv[(index += 1)]
      if (!/^[1-9]\d*$/.test(value ?? '')) {
        console.error('--concurrency takes a positive integer')
        return 2
      }
      options.concurrency = Number(value)
    } else if (argument === '--manifest') options.manifest = resolve(argv[(index += 1)] ?? '')
    else names.push(argument)
  }
  if (names.length !== 1) {
    console.error('Usage: npm run test:mutations -- <component|fixture-folder> [--only <id>]... [--all] [--concurrency <n>] [--manifest <path>]')
    return 2
  }
  const folder = listFolder(names[0])
  // A component keeps its lists in its test/ folder beside the entry; a fixture folder keeps them at its root.
  const listDirs = [folder, join(folder, 'test')]
  const files = listDirs
    .filter(dir => existsSync(dir))
    .flatMap(dir => readdirSync(dir).filter(name => name.endsWith('.mutations.json')).map(name => join(dir, name)))
  if (files.length === 0) {
    console.error(`No ${relative(ROOT, folder)}/**/*.mutations.json found.`)
    return 2
  }

  const started = Date.now()
  const manifest = loadManifest(options.manifest)
  let next = manifest
  let failures = 0
  let ran = 0
  try {
    for (const file of files) {
      const path = file
      console.error(`${relative(ROOT, file)}`)
      const rows = await runList(path, only, options, next)
      if (rows.length === 0) continue
      ran += rows.length
      next = nextManifest(next, rows)
      console.log()
      printTable(rows)
      for (const row of rows) if (row.detail) console.error(`\n${row.id}:\n${row.detail}`)
      const bad = rows.filter(row => row.status !== 'killed' && row.status !== 'cached')
      failures += bad.length
      const cached = rows.filter(row => row.status === 'cached').length
      console.log(`\n${rows.length - bad.length - cached} of ${rows.length - cached} killed${cached > 0 ? ` (${cached} cached)` : ''} in ${Math.round((Date.now() - started) / 1000)} s`)
    }
    if (only.length > 0 && ran === 0) throw new Error('No entry matches --only')
  } catch (error) {
    console.error(error.message)
    return 1
  } finally {
    cleanup()
  }
  // Only a green run updates the manifest: a survivor stays out of it and runs again next time.
  if (failures === 0) saveManifest(options.manifest, next)
  return failures === 0 ? 0 : 1
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main(process.argv.slice(2))
}
