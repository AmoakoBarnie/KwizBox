// BUG-035: exercise the emitted production worker, built UI and real Rust API.
// This runner always creates disposable data, an isolated Chromium profile and
// a loopback server. It deliberately accepts no deployed URL or live database.
// Run after `npm run build` and `cargo build --manifest-path ../backend-rust/Cargo.toml`:
//   PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium node tests/e2e-offline-start.mjs
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { access, cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { expect } from '@playwright/test'

const frontend = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const repository = resolve(frontend, '..')
const binary = resolve(process.env.KWIZBOX_RUST_BINARY || join(repository, 'backend-rust/target/debug/kwizbox-backend'))
await access(binary)
await access(join(frontend, 'dist/sw.js'))
const temporary = await mkdtemp(join(tmpdir(), 'kwizbox-offline-start-'))
const dist = join(temporary, 'dist')
const database = join(temporary, 'isolated.sqlite')
const shellPrefix = 'kwizbox-shell-v1-'
const sensitivePath = /^\/(?:auth|admin|api|curriculum|health|ready|ws)(?:\/|$)|^\/quiz\//
const contexts = new Set()
let server
let serverLog = ''
let base
let diagnosticState
let phase = 'initial setup'

async function diagnosticValue(operation) {
  let timer
  try {
    return await Promise.race([
      operation,
      new Promise(resolve => { timer = setTimeout(() => resolve({ error: 'Diagnostic timed out after 2 seconds' }), 2000) }),
    ])
  } catch (error) {
    return { error: error.message }
  } finally { clearTimeout(timer) }
}

async function lifecycleDiagnostics(state) {
  if (!state) return { phase, note: 'Browser context was not created' }
  // State and cache names only: never include cookies, tokens, account data or
  // cached response bodies in a failed CI job's diagnostics.
  const page = await diagnosticValue(state.page.evaluate(async () => {
    const workerInfo = worker => worker ? { scriptURL: worker.scriptURL, state: worker.state } : null
    return {
      url: location.href, online: navigator.onLine,
      controller: workerInfo(navigator.serviceWorker?.controller),
      registrations: (await navigator.serviceWorker.getRegistrations()).map(registration => ({
        scope: registration.scope, active: workerInfo(registration.active),
        waiting: workerInfo(registration.waiting), installing: workerInfo(registration.installing),
      })),
      cacheNames: await caches.keys(),
    }
  }))
  const workers = await Promise.all(state.context.serviceWorkers().map(worker =>
    diagnosticValue(worker.evaluate(async () => ({
      scriptURL: self.location.href, scope: self.registration.scope,
      version: typeof VERSION === 'string' ? VERSION : 'legacy/other',
      active: self.registration.active?.state || null,
      waiting: self.registration.waiting?.state || null,
      installing: self.registration.installing?.state || null,
      cacheNames: await caches.keys(),
    }))))
  )
  return { phase, profile: state.profile, page, workers }
}

function databaseCommand(script, args = [], input = '') {
  const result = spawnSync(process.env.PYTHON || 'python3', ['-c', script, database, ...args], {
    input, encoding: 'utf8', timeout: 10000,
  })
  assert.equal(result.status, 0, result.stderr)
  return result.stdout
}

function scoringSnapshot() {
  return JSON.parse(databaseCommand(`
import json, sqlite3, sys
db = sqlite3.connect(sys.argv[1])
tables = ['quiz_attempts','quiz_sessions','challenge_sessions','challenges',
          'subject_progress','topic_progress','leaderboard_periods','user_question_seen']
out = {name: db.execute('SELECT * FROM '+name+' ORDER BY 1').fetchall() for name in tables}
out['users'] = db.execute('SELECT id,lifetime_score,total_questions,total_correct,current_streak,longest_streak FROM users ORDER BY id').fetchall()
out['questions'] = db.execute('SELECT id,times_answered,times_correct FROM questions ORDER BY id').fetchall()
print(json.dumps(out))
db.close()
`))
}

async function openProfile(name, offline = false) {
  const context = await chromium.launchPersistentContext(join(temporary, name), {
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--no-sandbox', '--disable-webgl'],
    viewport: { width: 412, height: 915 },
  })
  contexts.add(context)
  context.on('close', () => contexts.delete(context))
  const externalRequests = []
  // A caller might accidentally build with a deployed VITE_API_URL. Refuse
  // external application traffic rather than mutating that deployed service.
  // The worker itself only installs its explicit same-origin build manifest.
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin === base) return route.continue()
    // Optional typography is excluded from the offline app shell.
    if (!/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(url.href)) externalRequests.push(url.origin)
    return route.abort('blockedbyclient')
  })
  await context.setOffline(offline)
  const page = context.pages()[0] || await context.newPage()
  const requests = []
  const sockets = []
  const errors = []
  page.on('request', request => requests.push({ method: request.method(), path: new URL(request.url()).pathname }))
  page.on('websocket', socket => sockets.push(socket.url()))
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => {
    window.__offlineTestCsp = []
    document.addEventListener('securitypolicyviolation', event => {
      window.__offlineTestCsp.push(`${event.effectiveDirective}: ${event.blockedURI}`)
    })
  })
  diagnosticState = { context, page, requests, sockets, errors, externalRequests, profile: name }
  return diagnosticState
}

async function installed(page) {
  await page.waitForFunction(async () => {
    const registration = await navigator.serviceWorker.getRegistration('/')
    return registration?.active?.state === 'activated'
  }, undefined, { timeout: 30000 })
}

async function navigateWithWorker(page, url) {
  // The worker deliberately does not claim existing clients. An activated
  // registration can still race the browser's first controlled navigation.
  // Wait for actual service-worker control while online; never relax the
  // following cold-offline response, ready-state or cache assertions.
  await expect.poll(async () => {
    const connected = await page.goto(url)
    return connected?.fromServiceWorker() === true &&
      await page.evaluate(() => Boolean(navigator.serviceWorker.controller))
  }, {
    message: 'An online navigation must be controlled before closing the browser',
    timeout: 15000,
    intervals: [250, 500, 1000],
  }).toBe(true)
}

async function controlledNavigation(page, url) {
  await navigateWithWorker(page, url)
  await expect(page.locator('[data-offline-shell="ready"]')).toBeVisible({ timeout: 40000 })
}

async function cachesOn(page) {
  return page.evaluate(async () => {
    const inventory = {}
    for (const name of await caches.keys()) {
      inventory[name] = (await (await caches.open(name)).keys()).map(request => new URL(request.url).pathname)
    }
    return inventory
  })
}

async function activeShellStatus(page) {
  return page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration('/')
    if (!registration?.active) return { active: null }
    const reply = await new Promise(resolve => {
      const channel = new MessageChannel()
      const finish = value => { clearTimeout(timeout); channel.port1.close(); resolve(value) }
      const timeout = setTimeout(() => finish({ error: 'Active worker did not confirm readiness' }), 2000)
      channel.port1.onmessage = event => finish(event.data)
      registration.active.postMessage({ type: 'KWIZBOX_SHELL_STATUS' }, [channel.port2])
    })
    return { active: registration.active.state, waiting: registration.waiting?.state || null,
      installing: registration.installing?.state || null, reply }
  })
}

async function assertPublicShellOnly(page) {
  const inventory = await cachesOn(page)
  const names = Object.keys(inventory).filter(name => name.startsWith(shellPrefix))
  assert.ok(names.length > 0, 'An installed public shell cache must exist')
  for (const name of names) {
    assert.ok(inventory[name].includes('/index.html'), 'The shell must have a cached entry document')
    for (const path of inventory[name]) {
      assert.ok(!sensitivePath.test(path), `Private/API path entered the shell cache: ${path}`)
      assert.ok(!path.startsWith('/media/'), 'Downloaded media must remain in its explicit practice cache')
      assert.ok(!path.endsWith('/sw.js'), 'The worker must not intercept or cache its own update script')
    }
  }
  return names
}

async function noBrowserFailures(state) {
  assert.deepEqual(state.errors, [], 'No uncaught browser exceptions')
  assert.deepEqual(state.externalRequests, [], 'Application requests must stay on the disposable origin')
  assert.deepEqual(await state.page.evaluate(() => window.__offlineTestCsp), [], 'No CSP violations')
}

try {
  await cp(join(frontend, 'dist'), dist, { recursive: true })
  await mkdir(join(temporary, 'media'))
  await writeFile(join(temporary, 'media', 'offline-fixture.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="green"/></svg>')
  databaseCommand(`
import sqlite3, sys
db = sqlite3.connect(sys.argv[1])
db.executescript(sys.stdin.read())
for question_id in range(1, 4):
    db.execute("""INSERT INTO questions
      (id,class_level,subject,topic,strand,difficulty,question,option_a,option_b,
       option_c,option_d,answer_index,explanation,is_active,question_type,image_url,sub_topic)
      VALUES (?, 'B4','Mathematics','Numbers','Number','Easy',?,
              'Correct answer','Second choice','Third choice','Fourth choice',
              0,'Disposable offline-start fixture.',1,'image_mcq',
              '/media/questions/offline-fixture.svg','General')""",
      (question_id, f'Offline fixture question {question_id}'))
db.commit()
db.close()
`, [], await readFile(join(repository, 'backend-rust/migrations/0001_initial_sqlite_schema.sql'), 'utf8'))
  const reservation = createServer()
  reservation.listen(0, '127.0.0.1')
  await once(reservation, 'listening')
  const port = reservation.address().port
  await new Promise((resolve, reject) => reservation.close(error => error ? reject(error) : resolve()))
  base = `http://127.0.0.1:${port}`
  server = spawn(binary, [], {
    cwd: temporary,
    env: { ...process.env, PORT: String(port), DATABASE_URL: `sqlite://${database}`,
      JWT_SECRET: 'isolated-offline-test-secret-not-a-production-key', ALLOWED_ORIGINS: base,
      FRONTEND_DIST: dist, STATIC_QUESTIONS_DIR: join(temporary, 'media'),
      ENABLE_FOREIGN_KEYS: 'true', REQUEST_TIMEOUT_SECS: '15', RUST_LOG: 'warn' },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  server.stdout.on('data', data => { serverLog = (serverLog + data).slice(-10000) })
  server.stderr.on('data', data => { serverLog = (serverLog + data).slice(-10000) })
  server.on('error', error => { serverLog += error.message })
  let ready = false
  for (let attempt = 0; attempt < 150; attempt++) {
    if (server.exitCode !== null) throw new Error(`Disposable Rust server exited: ${serverLog}`)
    try { if ((await fetch(`${base}/health`)).ok) { ready = true; break } } catch {}
    await delay(100)
  }
  assert.ok(ready, `Disposable Rust server did not become ready: ${serverLog}`)

  let state = await openProfile('saved-practice')
  let { context, page } = state
  const initial = await page.goto(`${base}/choose-quiz?offline=true&class_level=B4&subject=Mathematics&topic=Numbers&sub_topic=General`)
  assert.equal(initial.status(), 200)
  assert.ok(initial.headers()['content-security-policy'])
  await expect(page.getByRole('button', { name: 'Save for offline', exact: true })).toBeEnabled()
  // This fixture has only image questions. Low data must remove the whole selection.
  const lowData = page.getByRole('checkbox', { name: /Low-data mode/ })
  await lowData.check()
  await expect(page.getByText(/No reviewed subjects are available/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save for offline', exact: true })).toBeDisabled()
  await lowData.uncheck()
  await page.goto(initial.url())
  const diagramFile = join(temporary, 'media', 'offline-fixture.svg')
  const diagram = await readFile(diagramFile)
  await writeFile(diagramFile, 'not a diagram')
  await page.getByRole('button', { name: 'Save for offline', exact: true }).click()
  await expect(page.getByText(/Some diagrams could not be saved/)).toBeVisible()
  await expect(page.getByRole('button', { name: /Practice offline/ })).toHaveCount(0)
  await writeFile(diagramFile, diagram)
  const packDownload = page.waitForResponse(response => response.url() === `${base}/quiz/offline-pack`)
  await page.getByRole('button', { name: 'Save for offline', exact: true }).click()
  const packResponse = await packDownload
  assert.equal(packResponse.status(), 200)
  const pack = await packResponse.json()
  assert.equal(pack.length, 3)
  assert.ok(pack.every(question => question.answer_index === 0))
  await expect(page.getByRole('button', { name: /Practice offline/ })).toBeEnabled()
  await installed(page)
  await controlledNavigation(page, page.url())
  const installedCaches = await assertPublicShellOnly(page)
  const downloadCaches = await cachesOn(page)
  assert.ok(downloadCaches['kwizbox-offline-media'].includes('/media/questions/offline-fixture.svg'))
  // Deleting a cache entry does not change sw.js, so a plain register/update
  // cannot reinstall it. Reload must explicitly repair only missing files.
  const evicted = await page.evaluate(async cacheName => {
    const cache = await caches.open(cacheName)
    const removed = await cache.delete('/manifest.webmanifest')
    const unrelated = await caches.open('unrelated-app-data')
    await unrelated.put('/repair-marker', new Response('preserve during repair'))
    return { removed, absent: !(await cache.match('/manifest.webmanifest')) }
  }, installedCaches[0])
  assert.deepEqual(evicted, { removed: true, absent: true })
  await page.reload()
  await expect(page.locator('[data-offline-shell="ready"]')).toBeVisible({ timeout: 40000 })
  assert.deepEqual(await assertPublicShellOnly(page), installedCaches, 'Repair must use the unchanged active release')
  const repairedManifest = await page.evaluate(async cacheName =>
    (await (await caches.open(cacheName)).match('/manifest.webmanifest')).text(), installedCaches[0])
  assert.equal(repairedManifest, await readFile(join(dist, 'manifest.webmanifest'), 'utf8'))
  const repairedCaches = await cachesOn(page)
  assert.ok(repairedCaches['unrelated-app-data'].includes('/repair-marker'))
  assert.ok(repairedCaches['kwizbox-offline-media'].includes('/media/questions/offline-fixture.svg'))
  await expect(page.getByRole('button', { name: /Practice offline/ })).toBeEnabled()
  phase = 'evicted practice diagram'
  await page.evaluate(async () => (await caches.open('kwizbox-offline-media')).delete('/media/questions/offline-fixture.svg'))
  await page.getByRole('button', { name: /Practice offline/ }).click()
  await expect(page.getByText(/This pack needs missing diagrams/)).toBeVisible()
  await expect(page.locator('.qcount')).toHaveCount(0)
  await page.getByRole('button', { name: 'Back to selection' }).click()
  const downloads = () => state.requests.filter(r => r.path === '/quiz/offline-pack').length
  const beforeRepair = downloads()
  await page.getByRole('button', { name: 'Restore diagrams' }).click()
  await expect(page.getByText(/Diagrams are ready/)).toBeVisible()
  assert.equal(downloads(), beforeRepair)
  assert.ok((await cachesOn(page))['kwizbox-offline-media'].includes('/media/questions/offline-fixture.svg'))
  console.log('PASS low-data filter, failed image, real download, worker control, shell and diagram repair without replacing questions')

  const registration = await context.request.post(`${base}/auth/register`, {
    headers: { Origin: base },
    data: { nickname: 'Offline browser learner', password: 'test-only-password-123', class_level: 'B4' },
  })
  assert.equal(registration.status(), 200)
  assert.match(registration.headers()['set-cookie'], /HttpOnly/)
  assert.match(registration.headers()['set-cookie'], /Secure/)
  await page.goto(base)
  await expect(page.locator('.hi b')).toHaveText('Offline browser learner')
  const onlineMe = await page.evaluate(async () => (await fetch('/auth/me', { cache: 'no-store' })).status)
  assert.equal(onlineMe, 200)
  await assertPublicShellOnly(page)
  await page.evaluate(async () => {
    localStorage.setItem('kwizbox_badges', JSON.stringify(['fixture-preserved']))
    // An unrelated cache must neither be deleted nor become an auth fallback.
    const cache = await caches.open('unrelated-app-data')
    await cache.put('/auth/me', new Response(JSON.stringify({ nickname: 'Poisoned cached identity' }), { headers: { 'Content-Type': 'application/json' } }))
  })
  const beforePractice = scoringSnapshot()
  const mixedLink = `${base}/quiz?offline=true&challenge=ABCDEF&daily=true&topic=A%20B#preserved`
  state.requests.length = 0
  state.sockets.length = 0
  // navigator.onLine can remain true without a useful internet connection.
  // Hold server authentication: saved practice must render independently.
  let heldAuth
  const holdAuth = route => { heldAuth = route }
  await page.route(`${base}/auth/me`, holdAuth)
  await page.goto(mixedLink)
  await expect(page.locator('.qcount')).toHaveText('1/3')
  assert.equal(await page.evaluate(() => navigator.onLine), true)
  assert.equal(page.url(), mixedLink)
  assert.equal(state.sockets.length, 0, 'A mixed offline/challenge link must not open a duel')
  assert.deepEqual(state.requests.filter(request => request.path.startsWith('/quiz/')), [])
  await expect.poll(() => Boolean(heldAuth), { message: 'The auth request must actually be outstanding during saved-practice rendering' }).toBe(true)
  await heldAuth.abort('failed')
  await page.unroute(`${base}/auth/me`, holdAuth)
  await noBrowserFailures(state)
  console.log('PASS saved practice ignores pending auth and mixed challenge parameters without duel or official quiz traffic')
  // Close every page AND the browser process. This is not an offline SPA click.
  await context.close()

  state = await openProfile('saved-practice', true)
  ;({ context, page } = state)
  const cold = await page.goto(mixedLink, { waitUntil: 'domcontentloaded' })
  assert.equal(cold.status(), 200)
  assert.equal(cold.fromServiceWorker(), true)
  assert.equal(page.url(), mixedLink, 'Cold-start must preserve all query parameters and the fragment')
  await expect(page.locator('.qcount')).toHaveText('1/3')
  await expect(page.locator('.quiz .offline-practice-banner')).toContainText('Offline practice')
  await expect(page.locator('.q-image')).toHaveAttribute('src', /^blob:/)
  await page.waitForFunction(() => {
    const image = document.querySelector('.q-image')
    return image?.complete && image.naturalWidth > 0
  })
  for (let index = 1; index <= 3; index++) {
    await expect(page.locator('.qcount')).toHaveText(`${index}/3`)
    await page.locator('button.option').first().click()
    await page.locator('.next-btn').click()
  }
  await expect(page).toHaveURL(`${base}/summary`)
  await expect(page.locator('.summary-offline-banner')).toContainText('saved on this device only')
  await expect(page.getByRole('button', { name: /Leaderboard/ })).toHaveCount(0)
  const localResult = await page.evaluate(() => JSON.parse(localStorage.getItem('kwizbox_last_result')))
  assert.equal(localResult.offline, true)
  assert.equal(localResult.session_id, 0)
  assert.equal(localResult.correct, 3)
  assert.ok(localResult.score > 0)
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('kwizbox_badges'))), ['fixture-preserved'])
  assert.deepEqual(scoringSnapshot(), beforePractice, 'Offline practice must not change official progress, attempts, seen history or question counters')
  assert.deepEqual(state.requests.filter(request => sensitivePath.test(request.path)), [])
  assert.deepEqual(state.sockets, [])
  await noBrowserFailures(state)
  console.log('PASS true browser shutdown/restart offline, deep-link preservation, saved diagrams and local-only scoring')

  await page.goto(base, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('button', { name: 'Offline Practice', exact: true })).toBeVisible()
  await expect(page.locator('.hi')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Log out', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Offline Practice', exact: true }).click()
  await expect(page).toHaveURL(`${base}/choose-quiz?offline=true`)
  await expect(page.getByRole('button', { name: /Practice offline/ })).toBeEnabled()
  assert.deepEqual(state.requests.filter(request => sensitivePath.test(request.path)), [])
  const blocked = await page.evaluate(async () => {
    const requests = [
      ['GET', '/auth/me'], ['GET', '/api/quiz/leaderboard'], ['GET', '/admin/me'],
      ['GET', '/quiz/challenge/ABCDEF/questions'], ['GET', '/curriculum/topics'],
      ['GET', '/ws/duel/ABCDEF'], ['GET', '/assets/missing.js'],
      ['GET', '/index.html', { Authorization: 'Bearer synthetic-offline-probe' }],
      ['GET', '/index.html', { Range: 'bytes=0-9' }],
      ['POST', '/quiz/submit'], ['POST', '/quiz/check'], ['POST', '/index.html'],
      ['PATCH', '/auth/me/avatar'], ['DELETE', '/auth/me'],
    ]
    return Promise.all(requests.map(async ([method, path, headers]) => {
      let response
      try { response = await fetch(path, { method, headers, cache: 'no-store' }) }
      catch { return { method, path, networkFailure: true } }
      // Keep diagnostics outside the fetch catch: a test-side mistake must
      // never turn an unexpected successful response into an expected failure.
      return { method, path, networkFailure: false, status: response.status }
    }))
  })
  assert.ok(blocked.every(request => request.networkFailure), JSON.stringify(blocked))
  assert.ok((await cachesOn(page))['unrelated-app-data'].includes('/auth/me'))
  await assertPublicShellOnly(page)
  console.log('PASS offline entry needs no identity; API/admin/alias/WS/mutation paths cannot replay cached responses or HTML')

  await page.goto(base, { waitUntil: 'domcontentloaded' })
  const validRecheck = page.waitForResponse(response => response.url() === `${base}/auth/me`)
  await context.setOffline(false)
  assert.equal((await validRecheck).status(), 200)
  await expect(page.locator('.hi b')).toHaveText('Offline browser learner')
  await context.setOffline(true)
  await expect(page.locator('.hi')).toHaveCount(0)
  // Revoke the actual credential server-side without delivering Set-Cookie to
  // this browser, so its next /me checks a genuinely revoked cookie.
  const cookie = (await context.cookies()).find(item => item.name === 'kwizbox_access')
  assert.ok(cookie?.httpOnly)
  const revoked = await fetch(`${base}/auth/logout`, {
    method: 'POST', headers: { Origin: base, Cookie: `${cookie.name}=${cookie.value}` },
  })
  assert.equal(revoked.status, 200)
  const revokedRecheck = page.waitForResponse(response => response.url() === `${base}/auth/me`)
  await context.setOffline(false)
  assert.equal((await revokedRecheck).status(), 401)
  await expect(page.locator('.hi')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Play as Guest', exact: true })).toBeVisible()
  await noBrowserFailures(state)
  console.log('PASS reconnect validates a real HttpOnly session and rejects its later server-side revocation')

  // The worker must keep official online attempts server-authoritative.
  const login = await context.request.post(`${base}/auth/login`, {
    headers: { Origin: base }, data: { nickname: 'Offline browser learner', password: 'test-only-password-123' },
  })
  assert.equal(login.status(), 200)
  const denied = await page.evaluate(async () => {
    const response = await fetch('/quiz/submit', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ class_level: 'B4', subject: 'Mathematics', question_ids: [1, 2, 3],
        answers: [1, 2, 3].map(question_id => ({ question_id, selected_index: 0, seconds_taken: 1 })), score: 999999 }),
    })
    return { status: response.status, body: await response.json() }
  })
  assert.equal(denied.status, 400)
  const issued = page.waitForResponse(response => response.url() === `${base}/quiz/pack`)
  await page.goto(`${base}/quiz?class_level=B4&subject=Mathematics`)
  const officialPack = await issued
  assert.equal(officialPack.status(), 200)
  assert.match(officialPack.headers()['x-quiz-attempt-id'], /^[a-f0-9]{64}$/)
  assert.ok((await officialPack.json()).every(question => !('answer_index' in question)))
  const officialSubmit = page.waitForResponse(response => response.url() === `${base}/quiz/submit`)
  for (let index = 1; index <= 3; index++) {
    await expect(page.locator('.qcount')).toHaveText(`${index}/3`)
    await page.locator('button.option').first().click()
    await page.locator('.next-btn').click()
  }
  const officialResponse = await officialSubmit
  assert.equal(officialResponse.status(), 200)
  const officialResult = await officialResponse.json()
  assert.equal(officialResult.correct, 3)
  assert.ok(officialResult.session_id > 0)
  await expect(page).toHaveURL(`${base}/summary`)
  const afterOfficial = scoringSnapshot()
  assert.equal(afterOfficial.quiz_sessions.length, beforePractice.quiz_sessions.length + 1)
  assert.equal(afterOfficial.users[0][2], 3)
  await assertPublicShellOnly(page)
  console.log('PASS the active worker preserves hidden official keys, required attempts and server-scored completion')

  // A changed worker waits while the old app has a client. This modifies only
  // the test's private dist copy, not the checkout or a deployed application.
  await page.goto(`${base}/choose-quiz?topic=Preserve%20me#update`)
  const originalWorker = await readFile(join(dist, 'sw.js'), 'utf8')
  const currentCache = (await assertPublicShellOnly(page))[0]
  const nextCache = `${shellPrefix}11111111111111111111`
  const currentVersion = currentCache.slice(shellPrefix.length)
  assert.ok(originalWorker.includes(JSON.stringify(currentVersion)), 'Fixture must update the actual emitted cache identity')
  await page.evaluate(async () => {
    await (await caches.open('workbox-precache-v2-unrelated-scope')).put('/unrelated-marker', new Response('keep'))
  })
  await writeFile(join(dist, 'sw.js'), originalWorker.replace(JSON.stringify(currentVersion), JSON.stringify(nextCache.slice(shellPrefix.length))))
  const urlBeforeUpdate = page.url()
  let navigations = 0
  page.on('framenavigated', frame => { if (frame === page.mainFrame()) navigations++ })
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration('/')).update())
  await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration('/'))?.waiting?.state === 'installed', undefined, { timeout: 30000 })
  assert.equal(page.url(), urlBeforeUpdate)
  assert.equal(navigations, 0, 'Waiting update must not force a page reload')
  assert.ok((await cachesOn(page))[currentCache], 'The old cache must remain while old clients are open')
  await context.close()
  state = await openProfile('saved-practice')
  ;({ context, page } = state)
  await page.goto(base)
  await installed(page)
  await page.waitForFunction(async ({ oldName, newName }) => {
    const names = await caches.keys()
    return names.includes(newName) && !names.includes(oldName)
  }, { oldName: currentCache, newName: nextCache })
  const afterUpdate = await cachesOn(page)
  assert.ok(afterUpdate['kwizbox-offline-media'].includes('/media/questions/offline-fixture.svg'))
  assert.ok(afterUpdate['unrelated-app-data'].includes('/auth/me'))
  assert.ok(afterUpdate['workbox-precache-v2-unrelated-scope'].includes('/unrelated-marker'))
  await page.goto(`${base}/quiz?offline=true`)
  await expect(page.locator('.qcount')).toHaveText('1/3')
  await noBrowserFailures(state)
  await context.close()
  console.log('PASS native waiting update, activation after all clients close, and isolated cache cleanup preserving practice')

  // With no downloaded pack, a previously installed shell still gives a usable
  // explanation and route back to saved practice instead of a network error.
  phase = 'no saved pack, connected shell setup'
  state = await openProfile('no-saved-pack')
  ;({ context, page } = state)
  await page.goto(base)
  await installed(page)
  await controlledNavigation(page, `${base}/choose-quiz?offline=true`)
  await assertPublicShellOnly(page)
  await noBrowserFailures(state)
  await context.close()
  phase = 'no saved pack, cold restart offline'
  state = await openProfile('no-saved-pack', true)
  ;({ context, page } = state)
  const emptyCold = await page.goto(`${base}/quiz?offline=true`, { waitUntil: 'domcontentloaded' })
  assert.equal(emptyCold.fromServiceWorker(), true)
  await expect(page.getByText('No usable offline pack was found on this device. Download one while online first.', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Back to selection', exact: true }).click()
  await expect(page).toHaveURL(`${base}/choose-quiz?offline=true`)
  await expect(page.locator('.offline-practice-card')).toBeVisible()
  await expect(page.getByRole('button', { name: /Practice offline/ })).toHaveCount(0)
  await page.goto(base, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('button', { name: 'Offline Practice', exact: true })).toBeVisible()
  await expect(page.locator('.hi')).toHaveCount(0)
  await noBrowserFailures(state)
  await context.close()
  console.log('PASS cold offline startup without a saved pack has an actionable, unauthenticated fallback')

  // Reproduce migration from the old network-only /sw.js while keeping a
  // second scope and unrelated Workbox data. Application startup must update
  // the root registration instead of unregistering every worker on the origin.
  phase = 'legacy worker setup'
  const legacyWorker = "self.addEventListener('fetch', event => event.respondWith(fetch(event.request)))\n"
  await writeFile(join(dist, 'sw.js'), legacyWorker)
  await writeFile(join(dist, 'secondary-worker.js'), "self.addEventListener('fetch', () => {})\n")
  state = await openProfile('legacy-worker')
  ;({ context, page } = state)
  await page.goto(`${base}/choose-quiz?offline=true`)
  await installed(page)
  // The old network-only worker cannot signal modern shell readiness.
  // Establish real navigation control before constructing legacy caches.
  await navigateWithWorker(page, page.url())
  await page.evaluate(async origin => {
    const rootCache = await caches.open(`workbox-precache-v2-${origin}/`)
    await rootCache.put('/legacy-root-marker', new Response('obsolete root shell'))
    const unrelatedCache = await caches.open('workbox-precache-v2-unrelated-scope')
    await unrelatedCache.put('/unrelated-marker', new Response('keep'))
    const media = await caches.open('kwizbox-offline-media')
    await media.put('/media/questions/legacy-saved.svg', new Response('<svg/>'))
    await navigator.serviceWorker.register('/secondary-worker.js', { scope: '/unrelated/' })
  }, base)
  await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration('/unrelated/'))?.active?.state === 'activated')
  await writeFile(join(dist, 'sw.js'), originalWorker)
  phase = 'legacy update waiting for old clients to close'
  const legacyUrl = page.url()
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration('/')).update())
  await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration('/'))?.waiting?.state === 'installed', undefined, { timeout: 30000 })
  await expect(page.locator('[data-offline-shell="waiting"]')).toContainText('reopen while connected')
  await expect(page.locator('[data-offline-shell="ready"]')).toHaveCount(0)
  assert.equal(page.url(), legacyUrl)
  assert.ok((await cachesOn(page))[`workbox-precache-v2-${base}/`], 'Do not remove the old precache before replacement activation')
  console.log('Legacy migration before closing:', JSON.stringify(await lifecycleDiagnostics(state)))
  await context.close()

  // "Installed and waiting" does not promise offline availability: the old
  // network-only worker still owns the previous page. Follow the displayed
  // migration instruction to reopen connected and establish actual readiness
  // before terminating the whole browser for a separate offline cold start.
  phase = 'legacy migration first connected reopen'
  state = await openProfile('legacy-worker')
  ;({ context, page } = state)
  await page.goto(`${base}/choose-quiz?offline=true`)
  await expect(page.locator('[data-offline-shell="ready"]')).toBeVisible({ timeout: 40000 })
  const activated = await activeShellStatus(page)
  assert.equal(activated.active, 'activated')
  assert.equal(activated.waiting, null)
  assert.equal(activated.installing, null)
  assert.deepEqual(activated.reply, { type: 'KWIZBOX_SHELL_STATUS', ready: true, version: currentVersion })
  const expectedEntries = JSON.parse(originalWorker.match(/const PRECACHE = (.+)/)[1]).map(entry => entry.url).sort()
  const onlineMigrationCaches = await cachesOn(page)
  assert.deepEqual(onlineMigrationCaches[currentCache].slice().sort(), expectedEntries, 'Every emitted file must be cached by the activated replacement')
  assert.equal(onlineMigrationCaches[`workbox-precache-v2-${base}/`], undefined)
  assert.ok(onlineMigrationCaches['workbox-precache-v2-unrelated-scope'].includes('/unrelated-marker'))
  assert.ok(onlineMigrationCaches['kwizbox-offline-media'].includes('/media/questions/legacy-saved.svg'))
  await noBrowserFailures(state)
  console.log('Legacy migration ready before offline restart:', JSON.stringify(await lifecycleDiagnostics(state)))
  await context.close()

  phase = 'legacy migrated profile cold restart offline'
  state = await openProfile('legacy-worker', true)
  ;({ context, page } = state)
  const migrated = await page.goto(`${base}/choose-quiz?offline=true`, { waitUntil: 'domcontentloaded' })
  assert.equal(migrated.fromServiceWorker(), true)
  await expect(page.locator('.offline-practice-card')).toBeVisible()
  const migratedCaches = await cachesOn(page)
  assert.equal(migratedCaches[`workbox-precache-v2-${base}/`], undefined)
  assert.ok(migratedCaches['workbox-precache-v2-unrelated-scope'].includes('/unrelated-marker'))
  assert.ok(migratedCaches['kwizbox-offline-media'].includes('/media/questions/legacy-saved.svg'))
  const scopes = await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map(registration => new URL(registration.scope).pathname))
  assert.deepEqual(scopes.sort(), ['/', '/unrelated/'])
  await noBrowserFailures(state)
  console.log('PASS legacy root worker migration without blanket unregister, reload loops or unrelated data deletion')
  console.log('PASS 9/9 built-worker/Rust/offline browser scenarios')
} catch (error) {
  console.error('Offline browser failure diagnostics:', JSON.stringify(await lifecycleDiagnostics(diagnosticState)))
  if (serverLog) console.error(serverLog)
  throw error
} finally {
  await Promise.allSettled([...contexts].map(context => context.close()))
  if (server && server.exitCode === null) {
    server.kill('SIGTERM')
    await Promise.race([once(server, 'exit'), delay(3000)])
    if (server.exitCode === null) {
      server.kill('SIGKILL')
      await Promise.race([once(server, 'exit'), delay(3000)])
    }
  }
  await rm(temporary, { recursive: true, force: true })
}
