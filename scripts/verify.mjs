// Runs the steps of the `check` job of .github/workflows/ci.yml, in its order, in this checkout:
//
//   npm run verify
//
// It does not run `npm ci`, so install first. It stops at the first failing step and ends with one
// line per step: passed, failed or not run. See README, "Verify locally".
//
// - The Playwright step checks that the browsers are installed and says how to install them. It
//   installs nothing.
// - `npm run test:native` runs in each engine that starts here. WebKit needs Ubuntu libraries that
//   some distributions lack: then it runs in Playwright's container image if `podman` and the image
//   exist, and is reported as not run otherwise.
// - Screenshots are not compared (README, "Visual regression").
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const ENGINES = ['chromium', 'firefox', 'webkit']

/**
 * The `run` commands of the `check` job, in order. It reads the one-line form `- run: <command>`,
 * and throws on any other form of `run`, so a change to ci.yml that this does not understand fails
 * loudly instead of passing unnoticed.
 */
export function ciCheckCommands(yaml) {
  const lines = yaml.split('\n')
  const start = lines.findIndex(line => /^ {2}check:\s*$/.test(line))
  if (start === -1) throw new Error('ci.yml has no job "check"')
  const commands = []
  for (const line of lines.slice(start + 1)) {
    if (/^ {2}\S/.test(line)) break
    const run = line.match(/^\s*(?:- )?run:\s*(.*?)\s*$/)
    if (!run) continue
    if (run[1] === '' || /^[|>]/.test(run[1])) throw new Error(`ci.yml: a multi-line "run" in job "check" is not supported: ${line.trim()}`)
    commands.push(run[1])
  }
  return commands
}

// `ci` is the command of the step in ci.yml. A step that runs differently here (`checkBrowsers`,
// `nativeTests`) says how in its own function.
export const NOT_RUN_HERE = ['npm ci']
export const STEPS = [
  { name: 'lint', ci: 'npm run lint', run: () => command('npm run lint') },
  { name: 'typecheck', ci: 'npm run typecheck', run: () => command('npm run typecheck') },
  { name: 'script tests', ci: 'npm run test:scripts', run: () => command('npm run test:scripts') },
  { name: 'documentation', ci: 'npm run test:docs', run: () => command('npm run test:docs') },
  { name: 'architecture', ci: 'npm run arch-check', run: () => command('npm run arch-check') },
  { name: 'build', ci: 'npm run build', run: () => command('npm run build') },
  { name: 'size budgets', ci: 'npm run measure -- --check', run: () => command('npm run measure -- --check') },
  { name: 'browsers installed', ci: 'npx playwright install --with-deps chromium firefox webkit', run: checkBrowsers },
  { name: 'native tests', ci: 'npm run test:native', run: nativeTests },
  { name: 'packed consumer tests', ci: 'npm run test:pack', run: () => command('npm run test:pack') },
  { name: 'story tests', ci: 'npm test', run: () => command('npm test') },
  { name: 'deploy tests', ci: 'npm run test:deploy', run: () => command('npm run test:deploy') },
  { name: 'build storybook', ci: 'npm run build-storybook', run: () => command('npm run build-storybook') },
]

/** Throws if STEPS differ from the commands of the check job in ci.yml. */
export function assertStepsMatchCi(yaml = readFileSync(join(ROOT, '.github/workflows/ci.yml'), 'utf8')) {
  const expected = ciCheckCommands(yaml).filter(ci => !NOT_RUN_HERE.includes(ci))
  const actual = STEPS.map(step => step.ci)
  if (JSON.stringify(expected) !== JSON.stringify(actual)) {
    throw new Error(`scripts/verify.mjs and the check job of ci.yml differ.\n  ci.yml:  ${expected.join(' | ')}\n  verify:  ${actual.join(' | ')}`)
  }
}

/** Runs a shell command with its output on this terminal. Resolves with its exit code. */
function command(text, env = {}) {
  return new Promise(resolvePromise => {
    const child = spawn(text, { cwd: ROOT, shell: true, stdio: 'inherit', env: { ...process.env, ...env } })
    child.on('close', code => resolvePromise(code ?? 1))
  })
}

async function playwrightModule() {
  return import('playwright')
}

async function checkBrowsers(report) {
  const playwright = await playwrightModule()
  const missing = ENGINES.filter(engine => !existsSync(playwright[engine].executablePath()))
  if (missing.includes('chromium')) {
    console.error('Playwright\'s Chromium is not installed. Install it with:\n  npx playwright install chromium')
    return 1
  }
  if (missing.length > 0) {
    report.note(`${missing.join(' and ')} not installed, so their tests do not run. Install with: npx playwright install ${missing.join(' ')}`)
  }
  return 0
}

/** Why `engine` cannot be used here, or null if it starts. */
async function engineProblem(playwright, engine) {
  if (!existsSync(playwright[engine].executablePath())) return 'not installed'
  try {
    await (await playwright[engine].launch()).close()
    return null
  } catch (error) {
    return `does not start: ${String(error.message).split('\n').find(line => line.trim()) ?? error.name}`
  }
}

function playwrightVersion() {
  const lock = JSON.parse(readFileSync(join(ROOT, 'package-lock.json'), 'utf8'))
  return lock.packages['node_modules/playwright'].version
}

async function nativeTests(report) {
  const playwright = await playwrightModule()
  const problems = {}
  for (const engine of ENGINES) problems[engine] = await engineProblem(playwright, engine)
  const onHost = ENGINES.filter(engine => problems[engine] === null)
  if (!onHost.includes('chromium')) {
    console.error(`Chromium ${problems.chromium}.`)
    return 1
  }
  let code = await command('npm run test:native', { UI_ENGINES: onHost.join(',') })
  if (code !== 0) return code
  report.note(`native tests ran in ${onHost.join(', ')}`)

  if (problems.webkit === null) return 0
  const image = `mcr.microsoft.com/playwright:v${playwrightVersion()}-noble`
  const hasPodman = spawnSync('podman', ['--version'], { stdio: 'ignore' }).status === 0
  if (!hasPodman) {
    report.note(`webkit not run: ${problems.webkit}. CI runs it. With podman, verify runs it in ${image}`)
    return 0
  }
  if (spawnSync('podman', ['image', 'exists', image], { stdio: 'ignore' }).status !== 0) {
    report.note(`webkit not run: ${problems.webkit}, and ${image} is not pulled. To run it in a container: podman pull ${image}`)
    return 0
  }
  console.error(`WebKit ${problems.webkit}. Running the native tests in ${image}.`)
  code = await command(
    `podman run --rm --ipc=host --security-opt label=disable -v "$PWD":/work -w /work -e UI_ENGINES=webkit ${image} npm run test:native`,
  )
  if (code === 0) report.note('native tests ran in webkit, in the container')
  return code
}

async function main() {
  assertStepsMatchCi()
  const started = Date.now()
  const notes = []
  const results = STEPS.map(step => ({ name: step.name, status: 'not run', seconds: 0 }))
  for (const [index, step] of STEPS.entries()) {
    console.error(`\n==> ${step.name}: ${step.ci}`)
    const stepStarted = Date.now()
    let code
    try {
      code = await step.run({ note: text => notes.push(text) })
    } catch (error) {
      console.error(error.stack ?? error.message)
      code = 1
    }
    results[index].seconds = Math.round((Date.now() - stepStarted) / 1000)
    results[index].status = code === 0 ? 'passed' : 'failed'
    if (code !== 0) break
  }
  const width = Math.max(...results.map(result => result.name.length))
  console.log('\nSummary')
  for (const result of results) {
    console.log(`  ${result.name.padEnd(width)}  ${result.status}${result.status === 'not run' ? '' : ` (${result.seconds} s)`}`)
  }
  console.log('  screenshots'.padEnd(width + 2) + '  not compared: font rendering differs between machines, baselines come from CI (README)')
  for (const note of notes) console.log(`  note: ${note}`)
  console.log(`\n${results.every(result => result.status === 'passed') ? 'verify passed' : 'verify failed'} in ${Math.round((Date.now() - started) / 1000)} s`)
  return results.every(result => result.status === 'passed') ? 0 : 1
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main().catch(error => {
    console.error(error.message)
    return 1
  })
}
