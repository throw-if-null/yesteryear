// Feature: deploy. Boundary: the command deploy/deploy.sh <hash> and its environment; the outcome is
// the exit code, the output, and the requests Coolify and the site receive.
//
// One HTTP stub plays both Coolify and the site.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const SCRIPT = fileURLToPath(new URL('./deploy.sh', import.meta.url))
const HASH = '0123456789abcdef0123456789abcdef01234567'
const OLD = 'fedcba9876543210fedcba9876543210fedcba98'

async function runDeploy(args, { tagStatus = 200, deployStatus, version, unset = [], env: overrides = {} }) {
  const requests = []
  let polls = 0
  const server = createServer((req, res) => {
    let body = ''
    req.on('data', chunk => (body += chunk))
    req.on('end', () => {
      const { authorization, 'content-type': contentType } = req.headers
      requests.push({ method: req.method, url: req.url, authorization, contentType, body })
      if (req.method === 'PATCH' && req.url === '/api/v1/applications/test-uuid') {
        res.writeHead(tagStatus, { 'content-type': 'application/json' })
        res.end('{}')
      } else if (req.method === 'POST' && req.url.startsWith('/api/v1/deploy')) {
        if (deployStatus === 'no answer') return
        res.writeHead(deployStatus, { 'content-type': 'application/json' })
        res.end('{}')
      } else if (req.method === 'GET' && req.url.startsWith('/version.txt')) {
        res.writeHead(200, { 'content-type': 'text/plain' })
        res.end(version(polls++))
      } else {
        res.writeHead(404)
        res.end()
      }
    })
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const stub = `http://127.0.0.1:${server.address().port}`
  const env = {
    PATH: process.env.PATH,
    COOLIFY_API_URL: `${stub}/api/v1`,
    COOLIFY_APP_UUID: 'test-uuid',
    COOLIFY_API_TOKEN: 'test-token-123',
    SITE_URL: stub,
    DEPLOY_TIMEOUT_SECONDS: '3',
    DEPLOY_POLL_INTERVAL_SECONDS: '1',
    DEPLOY_REQUEST_TIMEOUT_SECONDS: '2',
    ...overrides,
  }
  for (const name of unset) delete env[name]
  try {
    const child = spawn(SCRIPT, args, { env })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', chunk => (stdout += chunk))
    child.stderr.on('data', chunk => (stderr += chunk))
    const code = await new Promise((resolve, reject) => {
      child.on('error', reject)
      child.on('close', resolve)
    })
    return { code, stdout, stderr, requests }
  } finally {
    server.closeAllConnections()
    await new Promise(resolve => server.close(resolve))
  }
}

test('deploy-succeeds-when-site-serves-hash', async () => {
  // Given Coolify answers 200 and the site serves an old hash first, then the new hash with a newline.
  const r = await runDeploy([HASH], { deployStatus: 200, version: n => (n < 2 ? OLD : `${HASH}\n`) })
  assert.equal(r.code, 0)
  const tags = r.requests.filter(q => q.method === 'PATCH')
  assert.equal(tags.length, 1)
  assert.equal(tags[0].url, '/api/v1/applications/test-uuid')
  assert.equal(tags[0].authorization, 'Bearer test-token-123')
  assert.match(tags[0].contentType, /application\/json/)
  assert.deepEqual(JSON.parse(tags[0].body), { docker_registry_image_tag: `sha-${HASH}` })
  const deploys = r.requests.filter(q => q.method === 'POST')
  assert.equal(deploys.length, 1)
  assert.equal(deploys[0].url, '/api/v1/deploy?uuid=test-uuid')
  assert.equal(deploys[0].authorization, 'Bearer test-token-123')
  assert.ok(r.requests.indexOf(tags[0]) < r.requests.indexOf(deploys[0]), 'the tag is set before the deploy')
})

test('deploy-fails-when-coolify-rejects-tag', async () => {
  const r = await runDeploy([HASH], { tagStatus: 403, deployStatus: 200, version: () => HASH })
  assert.equal(r.code, 1)
  assert.match(r.stderr, /403/)
  assert.equal(r.requests.filter(q => q.method === 'POST').length, 0)
  assert.equal(r.requests.filter(q => q.url.startsWith('/version.txt')).length, 0)
})

test('deploy-fails-when-coolify-rejects', async () => {
  const r = await runDeploy([HASH], { deployStatus: 401, version: () => HASH })
  assert.equal(r.code, 1)
  assert.match(r.stderr, /401/)
  assert.equal(r.requests.filter(q => q.url.startsWith('/version.txt')).length, 0)
})

test('deploy-fails-when-site-never-serves-hash', async () => {
  const r = await runDeploy([HASH], { deployStatus: 200, version: () => '<html>Bad Gateway</html>' })
  assert.equal(r.code, 1)
  assert.match(r.stderr, /version\.txt/)
})

test('deploy-rejects-invalid-hash', async () => {
  for (const args of [[], ['abc123']]) {
    const r = await runDeploy(args, { deployStatus: 200, version: () => HASH })
    assert.equal(r.code, 2)
    assert.equal(r.requests.length, 0)
  }
})

test('deploy-rejects-missing-config', async () => {
  const r = await runDeploy([HASH], { deployStatus: 200, version: () => HASH, unset: ['COOLIFY_API_TOKEN'] })
  assert.equal(r.code, 2)
  assert.match(r.stderr, /COOLIFY_API_TOKEN/)
  assert.equal(r.requests.length, 0)
})

test('deploy-rejects-unresolved-token', async () => {
  // Given the token is still a Proton Pass reference, because the script ran outside pass-cli run.
  const token = 'pass://tin/coolify/ui_deploy_token'
  const r = await runDeploy([HASH], { deployStatus: 200, version: () => HASH, env: { COOLIFY_API_TOKEN: token } })
  assert.equal(r.code, 2)
  assert.match(r.stderr, /COOLIFY_API_TOKEN/)
  assert.equal(r.requests.length, 0)
})

test('deploy-fails-when-coolify-does-not-answer', { timeout: 20_000 }, async () => {
  const r = await runDeploy([HASH], { deployStatus: 'no answer', version: () => HASH })
  assert.equal(r.code, 1)
  assert.equal(r.requests.filter(q => q.url.startsWith('/version.txt')).length, 0)
})

test('deploy-never-prints-token', async () => {
  for (const opts of [{ tagStatus: 403, deployStatus: 200 }, { deployStatus: 401 }, { deployStatus: 200, version: () => OLD }]) {
    const r = await runDeploy([HASH], { version: () => OLD, ...opts })
    assert.doesNotMatch(r.stdout + r.stderr, /test-token-123/)
  }
})
