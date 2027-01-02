// Exercise the built frontend and the real Rust HTTP server together. This
// runner creates its own temporary database and uses only a loopback test URL;
// there is deliberately no option to point it at a deployed application.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readFile, rm, access } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'
import { expect } from '@playwright/test'
import { scoreRecovery } from './score-recovery.mjs'

const frontend = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const repository = resolve(frontend, '..')
const binary = resolve(process.env.KWIZBOX_RUST_BINARY || join(repository, 'backend-rust/target/debug/kwizbox-backend'))
await access(binary)
await access(join(frontend, 'dist/index.html'))
const temporary = await mkdtemp(join(tmpdir(), 'kwizbox-rust-browser-'))
const database = join(temporary, 'isolated.sqlite')
let server
let browser
let log = ''
try {
  const initialSchema = await readFile(join(repository, 'backend-rust/migrations/0001_initial_sqlite_schema.sql'), 'utf8')
  // A disposable Python-era schema also exercises Rust's additive migration.
  const adminFixture = join(repository, 'backend-rust/tests/fixtures/admin')
  const seeded = spawnSync(process.env.PYTHON || 'python3', ['-c', `
import json, sqlite3, sys
db = sqlite3.connect(sys.argv[1])
schema = sys.stdin.read()
db.executescript(schema)
fixture = sqlite3.connect(':memory:')
fixture.executescript(schema)
with open(sys.argv[2], encoding='utf-8') as seed:
    fixture.executescript(seed.read())
staff = fixture.execute("SELECT username,password_hash,role FROM admin_users WHERE username='qmanager'").fetchone()
db.execute("INSERT INTO admin_users(username,password_hash,role,is_active) VALUES(?,?,?,1)", staff)
fixture.close()
for question_id in range(1, 13):
    db.execute("""INSERT INTO questions
      (id,class_level,subject,topic,strand,difficulty,question,option_a,option_b,
       option_c,option_d,answer_index,explanation,is_active,question_type)
      VALUES (?, 'B4','Mathematics','Numbers','Number','Easy',?,
              'Correct answer','Second choice','Third choice','Fourth choice',
              0,'This is an isolated browser fixture.',1,'mcq')""",
      (question_id, f'Fixture question {question_id}'))
for level, subject, count, offset in [
    ('S1', 'Physics', 12, 100), ('S1', 'ICT', 12, 200),
    ('S1', 'Computing', 12, 300), ('S1', 'Elective Mathematics', 11, 400),
    ('S1', 'Biology', 12, 500), ('S2', 'Biology', 12, 600), ('S2', 'Physics', 12, 700),
    ('S3', 'Biology', 12, 800), ('S3', 'Physics', 12, 900),
    ('S3', 'Religious and Moral Education', 12, 1000),
    ('B5', 'Mathematics', 36, 1100),
]:
    for i in range(count):
        db.execute("""INSERT INTO questions
          (id,class_level,subject,topic,strand,difficulty,question,option_a,option_b,
           option_c,option_d,answer_index,explanation,is_active,question_type)
          VALUES (?, ?,?,'Fixture','Fixture','Easy',?,
                  'Correct answer','Second choice','Third choice','Fourth choice',
                  0,'This is an isolated browser fixture.',1,'mcq')""",
          (offset+i, level, subject, f'Fixture {level} {subject} {i}'))
db.commit()
db.close()
`, database, join(adminFixture, 'seed.sql')], { input: initialSchema, encoding: 'utf8' })
  assert.equal(seeded.status, 0, seeded.stderr)

  const reservation = createServer()
  reservation.listen(0, '127.0.0.1')
  await once(reservation, 'listening')
  const port = reservation.address().port
  await new Promise((resolve, reject) => reservation.close(error => error ? reject(error) : resolve()))
  const base = `http://127.0.0.1:${port}`
  const runtimeEnv = { ...process.env, PORT: String(port), DATABASE_URL: `sqlite://${database}`,
      JWT_SECRET: 'isolated-browser-test-secret-not-a-production-key',
      ALLOWED_ORIGINS: base, FRONTEND_DIST: join(frontend, 'dist'),
      STATIC_QUESTIONS_DIR: join(temporary, 'media'), ENABLE_FOREIGN_KEYS: 'true',
      REQUEST_TIMEOUT_SECS: '15', RUST_LOG: 'warn' }
  // Verify the actual implicit lifetime, regardless of the caller's settings.
  delete runtimeEnv.ACCESS_TOKEN_EXPIRE_MINUTES
  server = spawn(binary, [], {
    cwd: temporary,
    env: runtimeEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  server.stdout.on('data', data => { log = (log + data).slice(-12000) })
  server.stderr.on('data', data => { log = (log + data).slice(-12000) })
  server.on('error', error => { log += error.message })
  let ready = false
  for (let attempt = 0; attempt < 150; attempt++) {
    if (server.exitCode !== null) throw new Error(`Rust server exited: ${log}`)
    try {
      if ((await fetch(`${base}/health`)).ok) { ready = true; break }
    } catch {}
    await delay(100)
  }
  assert.ok(ready, `Rust server did not become ready: ${log}`)
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--no-sandbox', '--disable-webgl'],
  })
  const context = await browser.newContext({ viewport: { width: 412, height: 915 } })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const root = await page.goto(base)
  assert.equal(root.status(), 200)
  assert.ok(root.headers()['content-security-policy'])
  assert.equal(await root.text(), await readFile(join(frontend, 'dist/index.html'), 'utf8'))
  for (const [path, contentType] of [['sw.js', 'javascript'], ['manifest.webmanifest', 'manifest+json']]) {
    const response = await context.request.get(`${base}/${path}`)
    assert.equal(response.status(), 200, path)
    assert.ok(response.headers()['content-type'].includes(contentType), path)
    assert.match(response.headers()['cache-control'], /no-cache/, path)
    assert.equal(await response.text(), await readFile(join(frontend, 'dist', path), 'utf8'), path)
  }
  const indexAgain = await context.request.get(`${base}/index.html`)
  assert.equal(await indexAgain.text(), await root.text(), 'Stable build URLs must not receive per-request cache busting or worker-kill injection')
  assert.equal(await page.title(), 'KwizBox')
  await expect(page.getByRole('button', { name: 'Play as Guest', exact: true })).toBeVisible()
  await expect(page.locator('.mascot-3d canvas[data-renderer="software"]')).toHaveCount(2, { timeout: 15000 })
  await expect(page.locator('.mascot-2d')).toHaveCount(0)
  for (const path of ['/quiz', '/admin', '/profile']) {
    const response = await context.request.get(`${base}${path}`)
    assert.equal(response.status(), 200, path)
    assert.match(response.headers()['content-type'], /text\/html/)
    assert.ok(response.headers()['content-security-policy'])
  }
  console.log('PASS built pages and software 3D rendering through the Rust server')

  const registration = await context.request.post(`${base}/auth/register`, {
    headers: { Origin: base },
    data: { nickname: 'Isolated browser learner', password: 'test-only-password-123', class_level: 'B4' },
  })
  assert.equal(registration.status(), 200, await registration.text())
  assert.match(registration.headers()['set-cookie'], /HttpOnly/)
  assert.match(registration.headers()['set-cookie'], /Secure/)
  assert.match(registration.headers()['set-cookie'], /Max-Age=2592000(?:;|$)/)
  const cookies = await context.cookies()
  assert.ok(cookies.some(cookie => cookie.name === 'kwizbox_access' && cookie.httpOnly))

  const submissions = []
  let committedResult
  await page.route(`${base}/quiz/submit`, async route => {
    submissions.push(route.request().postDataJSON())
    if (submissions.length === 1) {
      // The actual backend commits; only the response delivery is interrupted.
      const response = await route.fetch()
      assert.equal(response.status(), 200, await response.text())
      committedResult = await response.json()
      await route.abort('failed')
    } else {
      await route.continue()
    }
  })
  const packResponse = page.waitForResponse(response => response.url() === `${base}/quiz/pack` && response.status() === 200)
  await page.goto(`${base}/quiz?class_level=B4&subject=Mathematics&perfect_run=true`)
  assert.match((await packResponse).headers()['x-quiz-attempt-id'], /^[a-f0-9]{64}$/)
  for (let index = 1; index <= 12; index++) {
    await expect(page.locator('.qcount')).toHaveText(`${index}/12`)
    await page.locator('button.option').first().click()
    await page.locator('.next-btn').click()
  }
  await expect(page.getByRole('button', { name: 'Retry saving result', exact: true })).toBeVisible()
  assert.equal(submissions.length, 1)
  assert.equal(committedResult.correct, 12)
  assert.ok(committedResult.score > 0)
  await delay(1100)
  // Listen to the page's own refresh. An APIRequestContext read alone would
  // prove server totals but could not detect a missing AuthContext refresh.
  const browserRefresh = page.waitForResponse(response =>
    response.url() === `${base}/auth/me` && response.request().method() === 'GET')
  await page.getByRole('button', { name: 'Retry saving result', exact: true }).click()
  await expect(page).toHaveURL(`${base}/summary`)
  await expect(page.locator('.summary-heading')).toHaveText('Perfect Run complete!')
  await expect(page.locator('.perfect-run-result')).toContainText('12/12 correct')
  await expect(page.locator('.mistake-revision-toggle')).toHaveCount(0)
  assert.equal('perfect_run' in submissions[0], false)
  assert.equal(submissions.length, 2)
  assert.deepEqual(submissions[1], submissions[0])
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kwizbox_last_result')))
  assert.equal(saved.session_id, committedResult.session_id)
  assert.equal(saved.score, committedResult.score)
  const refreshResponse = await browserRefresh
  assert.equal(refreshResponse.status(), 200)
  const me = await refreshResponse.json()
  assert.equal(me.total_questions, 12)
  assert.equal(me.lifetime_score, committedResult.score)
  assert.equal(me.progress.overall.questions_answered, 12)
  // Simulate losing the receipt after the server accepted the report.
  assert.equal(saved.reportAttempt, undefined)
  assert.equal(saved.attempt_id, undefined)
  const reportRequests = []
  await page.route(base + '/quiz/question-reports', async route => {
    reportRequests.push(route.request().postDataJSON())
    if (reportRequests.length === 1) {
      const response = await route.fetch()
      assert.equal(response.status(), 200)
      await route.abort('failed')
    } else await route.continue()
  })
  const review = page.locator('.review-list .review').first()
  await review.getByRole('button', { name: 'Report question 1', exact: true }).click()
  await expect(review.getByRole('button', { name: 'Send report' })).toBeDisabled()
  await review.locator('.qr-form select').selectOption('answer')
  await review.getByRole('button', { name: 'Send report' }).click()
  await review.getByRole('button', { name: 'Retry report' }).click()
  await expect(review.getByRole('status')).toContainText('Report received')
  assert.equal(reportRequests.length, 2)
  assert.deepEqual(reportRequests[0], {
    attempt_id: submissions[0].attempt_id, question_id: saved.feedback[0].question_id, reason: 'answer',
  })
  assert.deepEqual(reportRequests[0], reportRequests[1])

  // Staff use a different browser profile from the learner.
  const staff = await browser.newContext({ viewport: { width: 320, height: 740 } })
  const teacher = await staff.newPage()
  teacher.on('pageerror', error => errors.push(error.message))
  const credentials = JSON.parse(await readFile(join(adminFixture, 'credentials.json'), 'utf8'))
  await teacher.goto(base + '/admin')
  await teacher.getByLabel('Username').fill('qmanager')
  await teacher.getByLabel('Password').fill(credentials.admins.qmanager)
  await teacher.getByRole('button', { name: 'Login', exact: true }).click()
  const inbox = teacher.getByRole('region', { name: 'Question reports' })
  const record = inbox.locator('details')
  await expect(record).toHaveCount(1, { timeout: 15000 })
  await record.locator('summary').click()
  await expect(record).toContainText(saved.feedback[0].question)
  await expect(record).toContainText('Correct answer')
  await expect(record).not.toContainText('Isolated browser learner')
  const correction = record.getByRole('button', { name: 'Needs correction' })
  await expect(correction).toBeDisabled()
  await record.getByRole('checkbox').check()
  await correction.click()
  await expect(inbox.getByRole('status')).toContainText('moved to Needs correction')
  await inbox.getByRole('combobox').selectOption('needs_fix')
  await record.locator('summary').click()
  const retest = record.getByRole('button', { name: 'Record retest' })
  await record.getByRole('checkbox').check()
  await expect(retest).toBeDisabled()
  await record.getByLabel('Correction PR number').fill('123')
  await retest.click()
  await expect(inbox.getByRole('status')).toContainText('moved to Correction retested')
  await inbox.getByRole('combobox').selectOption('retested')
  await record.locator('summary').click()
  await expect(record).toContainText('PR #123')
  await staff.close()
  const unchanged = await (await context.request.get(base + '/auth/me')).json()
  assert.equal(unchanged.lifetime_score, committedResult.score)
  console.log('PASS question reporting, lost receipt, staff decision and retest at 320px')

  // Preserve the SPA context and fail Profile's separate refresh. The displayed
  // totals must therefore have come from the quiz's successful background fetch.
  const failProfileRefresh = route => route.fulfill({ status: 503, json: { detail: 'Isolated progress refresh failure' } })
  await page.route(`${base}/auth/me`, failProfileRefresh)
  await page.getByRole('button', { name: 'Leaderboard', exact: false }).click()
  await expect(page.locator('.board-row').filter({ hasText: 'Isolated browser learner' }).locator('.pts')).toHaveText(`${committedResult.score} pts`)
  const schoolsResponse = page.waitForResponse(response => response.url().startsWith(`${base}/quiz/leaderboard/schools?`))
  await page.getByRole('button', { name: /Schools/ }).click()
  assert.equal((await schoolsResponse).status(), 200)
  await expect(page.getByText('No school scores yet this month', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: '‹ Back', exact: true }).click()
  await page.getByRole('button', { name: 'My Progress', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Could not refresh your progress')
  await expect(page.locator('.stat-card').filter({ hasText: 'Total points' }).locator('.stat-card-value')).toHaveText(String(committedResult.score))
  await expect(page.locator('.stat-card').filter({ hasText: 'Questions done' }).locator('.stat-card-value')).toHaveText('12')
  await page.unroute(`${base}/auth/me`, failProfileRefresh)
  console.log('PASS real lost-response retry credits one quiz and refreshes progress')

  const challengeResponse = await context.request.post(`${base}/quiz/challenge/create`, {
    headers: { Origin: base }, data: { class_level: 'B4', subject: 'Mathematics' },
  })
  assert.equal(challengeResponse.status(), 200, await challengeResponse.text())
  const challenge = await challengeResponse.json()
  let challengeBody
  page.on('request', request => {
    if (request.url() === `${base}/quiz/challenge/${challenge.code}/submit`) {
      challengeBody = request.postDataJSON()
    }
  })
  await page.goto(`${base}/quiz?challenge=${challenge.code}`)
  for (let index = 1; index <= 12; index++) {
    await expect(page.locator('.qcount')).toHaveText(`${index}/12`)
    await page.locator('button.option').first().click()
    await page.locator('.next-btn').click()
  }
  await expect(page).toHaveURL(`${base}/summary`)
  assert.ok(Array.isArray(challengeBody))
  assert.equal(challengeBody.length, 12)
  const challengeResult = await page.evaluate(() => JSON.parse(localStorage.getItem('kwizbox_last_result')))
  assert.equal(challengeResult.unofficial, undefined)
  assert.equal(challengeResult.correct, 12)
  assert.equal(challengeResult.score, 120)
  console.log('PASS real challenge UI sends the complete answers array and receives an official score')

  // Use the actual navigation, two cookie jars, real WebSockets and grading.
  const friendContext = await browser.newContext({ viewport: { width: 320, height: 760 } })
  const friend = await friendContext.newPage()
  friend.on('pageerror', error => errors.push(error.message))
  await friend.goto(base)
  const modeNames = ['Live Duel', 'Offline Practice', 'Daily Challenge', 'Free Play']
  const checkModes = async screen => {
    const buttons = screen.getByRole('region', { name: 'Choose how to play' }).getByRole('button')
    await expect(buttons).toHaveCount(4)
    for (const [i, title] of modeNames.entries()) await expect(buttons.nth(i)).toHaveAccessibleName(title)
    await expect(screen.getByText('Saved practice', { exact: true })).toHaveCount(0)
  }
  await checkModes(friend)
  await friendContext.setOffline(true)
  await expect(friend.getByRole('button', { name: 'Offline Practice' })).toBeEnabled()
  await expect(friend.getByRole('button', { name: 'Daily Challenge' })).toBeDisabled()
  await expect(friend.getByRole('button', { name: 'Free Play' })).toBeDisabled()
  await expect(friend.getByRole('button', { name: 'Live Duel' })).toBeDisabled()
  await friendContext.setOffline(false)
  await friend.getByRole('button', { name: 'Live Duel' }).click()
  await friend.getByRole('button', { name: 'Join as guest' }).click()
  await friend.getByPlaceholder('Guest', { exact: true }).fill('Guest rival')
  await friend.getByLabel('Your class').selectOption('S1')
  await friend.locator('.popup-panel button[type=submit]').click()
  await expect(friend.getByLabel('Challenge code')).toBeVisible()

  async function checkSeniorSubjects(player, guest) {
    const grade = player.getByLabel('Your class')
    const subject = player.getByLabel('Subject')
    const create = player.locator('button.btn.primary', { hasText: 'Create challenge' })
    for (const [level, names] of [
      ['S1', ['Biology', 'Computing', 'Information Communications Technology', 'Physics']],
      ['S2', ['Biology', 'Physics']],
      ['S3', ['Biology', 'Physics', 'Religious and Moral Education']],
    ]) {
      await grade.selectOption(level)
      await expect(subject.locator('option')).toHaveText(names)
      await subject.selectOption('Physics')
      const list = player.locator('.duel-subjects')
      await list.locator('summary').click()
      await expect(list.locator('button')).toHaveText(names)
      await expect(list.locator('[aria-pressed=true]')).toHaveText('Physics')
      await list.getByRole('button', { name: 'Biology' }).click()
      await expect(subject).toHaveValue('Biology')
      await expect(create).toBeEnabled({ enabled: !guest })
      assert.ok(await list.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
      await list.locator('summary').click()
    }
  }
  await friend.getByRole('button', { name: 'Create challenge', exact: true }).click()
  await expect(friend.getByLabel('Your class')).toHaveValue('S1')
  await checkSeniorSubjects(friend, true)
  await friend.getByRole('button', { name: 'Join challenge', exact: true }).click()
  await expect(friend.getByLabel('Challenge code')).toBeVisible()

  await page.goto(base + '/play')
  await expect(page.getByRole('button', { name: 'Live Duel' })).toBeVisible()
  await checkModes(page)
  await page.getByRole('button', { name: 'Live Duel' }).click()
  await expect(page.getByLabel('Subject').locator('option')).toHaveText(['Mathematics'])
  await page.getByLabel('Your class').selectOption('S1')
  await expect(page.getByLabel('Subject').locator('option')).toHaveText(['Biology', 'Computing', 'Information Communications Technology', 'Physics'])
  await page.getByLabel('Subject').selectOption('Physics')
  await page.locator('button.btn.primary', { hasText: 'Create challenge' }).click()
  const room = await page.locator('.code-big').innerText()
  const chatUrl = base + '/quiz/challenge/' + room + '/chat'
  const chatBox = player => player.getByRole('region', { name: 'Duel chat' })
  const chatLog = player => chatBox(player).getByRole('log')
  const friendApi = friendContext.request
  assert.equal((await friendApi.get(chatUrl)).status(), 403)
  assert.equal((await context.request.post(chatUrl, { headers: { Origin: base }, data: { text: '   ' } })).status(), 400)
  const say = async (player, text) => {
    const box = chatBox(player)
    await expect(box.getByRole('textbox')).toHaveCount(0)
    await box.getByRole('button', { name: text, exact: true }).click()
    await expect(chatLog(player)).toContainText(text)
  }
  await say(page, 'Ready?')
  const response = await context.request.get(chatUrl)
  assert.match(response.headers()['cache-control'], /no-store/)
  assert.equal((await response.json()).messages[0].mine, true)

  await page.getByRole('button', { name: 'Check leaderboard' }).click()
  await expect(page.locator('.duel-board')).toContainText('Waiting for the first score')
  await page.getByRole('button', { name: 'Hide leaderboard' }).click()
  await friend.getByLabel('Challenge code').fill(room.toLowerCase())
  await friend.locator('button.btn.primary', { hasText: 'Join challenge' }).click()
  await expect(page.locator('.duel-lobby.open')).toContainText('Guest rival')
  await expect(friend.locator('.duel-lobby.open')).toContainText('Isolated browser learner')
  await expect(chatLog(friend)).toContainText('Ready?')
  await chatBox(friend).getByText('I’m ready!', { exact: true }).click()
  await expect(chatLog(page)).toContainText('I’m ready!')
  await chatBox(page).getByRole('button', { name: 'Mute', exact: true }).click()
  await say(friend, 'Good luck!')
  await expect(chatLog(page)).toHaveCount(0)
  await chatBox(page).getByRole('button', { name: 'Unmute' }).click()
  await expect(chatLog(page)).toContainText('Good luck!')
  const extra = await browser.newContext()
  assert.equal((await extra.request.get(chatUrl)).status(), 401)
  const outsider = await extra.request.post(base + '/auth/guest', { headers: { Origin: base }, data: { nickname: 'Third learner', class_level: 'B4' } })
  assert.equal(outsider.status(), 200)
  assert.equal((await extra.request.get(base + '/quiz/challenge/' + room + '/questions')).status(), 200)
  assert.equal((await extra.request.get(chatUrl)).status(), 403)
  assert.equal((await extra.request.post(chatUrl, { headers: { Origin: base }, data: { text: 'Hello' } })).status(), 403)
  await extra.close()
  const custom = await context.request.post(chatUrl, { headers: { Origin: base }, data: { text: 'Hello from a custom client' } })
  assert.equal(custom.status(), 400)
  const settingsPage = await context.newPage()
  await settingsPage.goto(base + '/settings')
  const family = settingsPage.getByRole('checkbox', { name: 'Allow duel replies on this device' })
  await family.uncheck()
  await expect(chatBox(page)).toHaveCount(0)
  await settingsPage.reload()
  await expect(family).not.toBeChecked()
  await family.check()
  await expect(chatLog(page)).toContainText('Good luck!')
  await settingsPage.close()
  assert.ok(await chatBox(friend).evaluate(el => el.scrollWidth <= el.clientWidth))
  console.log('PASS private duel chat, guest, mute, presets, family controls, room limits and history')

  await page.getByRole('button', { name: /Load my questions/ }).click()
  await Promise.all([page, friend].map(async player => {
    await player.getByRole('button', { name: /Start my quiz/ }).click()
    await expect(player.locator('.duel-strip.open')).toBeVisible()
  }))
  await expect(page.locator('.duel-rival')).toContainText('Guest rival')
  await expect(friend.locator('.duel-rival')).toContainText('Isolated browser learner')
  await chatBox(page).getByRole('button', { name: /Duel chat/ }).click()
  await expect(chatLog(page)).toContainText('Ready?')
  await say(page, 'Nice one!')
  await chatBox(page).getByRole('button', { name: /Duel chat/ }).click()
  await expect(chatBox(friend)).toContainText('New')
  await chatBox(friend).getByRole('button', { name: /Duel chat/ }).click()
  await expect(chatLog(friend)).toContainText('Nice one!')
  await chatBox(friend).getByRole('button', { name: /Duel chat/ }).click()

  const answer = async (player, index, option) => {
    await expect(player.locator('.qcount')).toHaveText(index + '/12')
    await player.locator('button.option').nth(option).click()
    await player.locator('.next-btn').click()
  }
  for (let i = 1; i <= 10; i++) {
    await Promise.all([answer(friend, i, 0), answer(page, i, i % 2)])
    if (i === 1) await expect(page.locator('.duel-rival-progress')).toContainText('1/12')
  }
  await expect(friend.locator('.qcount')).toHaveText('11/12')
  await expect(page.locator('.qcount')).toHaveText('11/12')
  await expect(friend.locator('.q-timer')).toHaveText(/[1-9]\d*s/)
  const elapsed = async () => parseInt((await friend.locator('.q-timer').innerText()).match(/\d+/)[0])
  const spent = await elapsed()
  await friend.reload()
  await expect(friend.locator('.qcount')).toHaveText('11/12')
  assert.ok(await elapsed() >= spent)
  await expect(page.locator('.duel-rival-progress')).toContainText('10/12 · 10')
  await expect(page.locator('.qcount')).toHaveText('11/12')
  await expect(friend.locator('.duel-rival-progress')).toContainText('10/12 · 5')
  await friend.locator('button.option').first().click()
  await expect(friend.locator('.next-btn')).toBeVisible()
  await friend.reload()
  await expect(friend.locator('.qcount')).toHaveText('12/12')
  await expect(page.locator('.duel-rival-progress')).toContainText('11/12 · 11')

  // The host misses Q11 and loses the response after the database commit.
  const playUrl = base + '/quiz/challenge/' + room + '/play'
  await page.route(playUrl, async route => {
    const response = await route.fetch()
    assert.equal(response.status(), 200, await response.text())
    assert.equal((await response.json()).is_correct, false)
    await route.abort('failed')
  }, { times: 1 })
  await page.locator('button.option').nth(1).click()
  await expect(page.getByRole('button', { name: 'Retry answer check' })).toBeVisible()
  await page.goto(base + '/challenge')
  await page.getByRole('button', { name: 'Join challenge', exact: true }).click()
  await page.getByLabel('Challenge code').fill(room)
  await page.locator('button.btn.primary', { hasText: 'Join challenge' }).click()
  await page.getByRole('button', { name: /Start my quiz/ }).click()
  await expect(page.locator('.qcount')).toHaveText('12/12')
  await expect(friend.locator('.duel-rival-progress')).toContainText('11/12 · 5')
  await friend.locator('button.option').first().click()
  await expect(friend.getByRole('button', { name: /See results/ })).toBeVisible()
  await friend.reload()
  await expect(friend.locator('.qcount')).toHaveText('12/12')
  await expect(friend.locator('button.option').first()).toBeDisabled()
  await expect(page.locator('.duel-rival-progress')).toContainText('12/12 · 12')
  await friend.getByRole('button', { name: /See results/ }).click()
  console.log('PASS two players resume Q11, rejoin after Q11, recover lost feedback and lock Q12')
  await expect(friend).toHaveURL(base + '/summary')
  await expect(page.locator('.duel-rival-progress')).toContainText('Finished · 12/12')
  const guestResult = await friend.evaluate(() => JSON.parse(localStorage.getItem('kwizbox_last_result')))
  await expect(friend.locator('.qr-link')).toHaveCount(0)
  assert.equal(guestResult.score, 120)
  assert.ok(!guestResult.unofficial)
  const guestBoard = friend.getByRole('region', { name: 'Duel leaderboard' })
  await expect(guestBoard).toContainText('Waiting for the other player to finish')
  await expect(guestBoard.locator('.duel-self')).toContainText('Guest rival (You)')
  await expect(guestBoard.locator('li')).toHaveCount(1)
  assert.equal(guestResult.streak, 12)
  assert.equal(guestResult.feedback.length, 12)
  await answer(page, 12, 0)
  await expect(page).toHaveURL(base + '/summary')
  const hostResult = await page.evaluate(() => JSON.parse(localStorage.getItem('kwizbox_last_result')))
  assert.equal(hostResult.score, 60)
  assert.equal(hostResult.feedback[10].selected_index, 1)
  assert.equal(hostResult.feedback[10].is_correct, false)
  assert.ok(!hostResult.unofficial)
  assert.deepEqual(hostResult.feedback.map(q => q.question_id), guestResult.feedback.map(q => q.question_id))
  assert.deepEqual(hostResult.feedback.map(q => q.question_id).sort((a, b) => a-b), Array.from({ length: 12 }, (_, i) => 100+i))
  const hostBoard = page.getByRole('region', { name: 'Duel leaderboard' })
  await expect(hostBoard).toContainText('Guest rival won!')
  await expect(hostBoard.locator('.duel-self')).toContainText('Isolated browser learner (You)')
  await expect(guestBoard).toContainText('You won!', { timeout: 15000 })
  for (const board of [guestBoard, hostBoard]) {
    await expect(board.locator('.duel-points')).toHaveText(['120 pts', '60 pts'])
    await expect(board.locator('.duel-rank')).toHaveText(['#1', '#2'])
    assert.ok(await board.evaluate(el => el.scrollWidth <= el.clientWidth))
  }
  await chatBox(page).getByRole('button', { name: /Duel chat/ }).click()
  await chatBox(page).getByText('Good game!', { exact: true }).click()
  await expect(chatLog(page)).toContainText('Good game!')
  await chatBox(friend).getByRole('button', { name: /Duel chat/ }).click()
  await expect(chatLog(friend)).toContainText('Good game!')
  await chatBox(friend).getByRole('button', { name: 'Report and block' }).click()
  await chatBox(friend).getByRole('button', { name: 'Confirm report and block' }).click()
  await expect(friend.getByText('Report sent. Chat blocked with this player.')).toBeVisible()
  assert.equal((await context.request.get(chatUrl)).status(), 410)
  assert.equal((await friendApi.get(chatUrl)).status(), 410)
  console.log('PASS quiz chat, unread indicator, post-duel replies, report and block')
  await friend.reload()
  await expect(guestBoard).toContainText('You won!')
  await friend.getByRole('button', { name: 'Duel room', exact: true }).click()
  await friend.getByLabel('Challenge code').fill(room)
  await friend.getByRole('button', { name: 'Check leaderboard' }).click()
  await expect(guestBoard).toContainText('You won!')
  await friendContext.close()
  console.log('PASS duel lobby, live progress, waiting, both ranked results, refresh and lookup by code')

  await page.goto(`${base}/profile`)
  await page.getByRole('button', { name: 'Log out', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Play as Guest', exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Play as Guest', exact: true })).toBeVisible()
  assert.equal((await context.request.get(`${base}/auth/me`)).status(), 401)
  assert.ok(!(await context.cookies()).some(cookie => cookie.name === 'kwizbox_access'))
  assert.deepEqual(errors, [])
  console.log('PASS real logout expires the HttpOnly cookie and remains signed out on reload')
  await page.goto(base + '/signup')
  const picker = page.getByRole('combobox', { name: 'Your class' })
  await expect(picker.locator('option')).toHaveText([
    'BS4', 'BS5', 'BS6', 'BS7', 'BS8', 'BS9', 'SHS 1', 'SHS 2', 'SHS 3',
  ])
  for (const [label, stage] of [['BS4', 'youth'], ['SHS 1', 'shs'], ['SHS 2', 'shs'], ['BS9', 'youth'], ['SHS 3', 'shs']]) {
    await picker.selectOption({ label })
    const canvas = '.mascot-3d[data-stage="' + stage + '"] canvas'
    await expect(page.locator('.signup-preview ' + canvas)).toHaveCount(1, { timeout: 15000 })
    await expect(page.locator('.hero-stage ' + canvas)).toHaveCount(2, { timeout: 15000 })
  }
  const accountName = 'Local senior learner'
  const password = 'local-senior-test-123'
  const form = page.locator('.popup-panel')
  await form.getByLabel('Nickname').fill(accountName)
  await form.locator('input[type=password]').fill(password)
  await form.getByRole('button', { name: 'Create account' }).click()
  await expect(page.locator('.play .mascot-3d[data-stage=shs] canvas')).toHaveCount(1, { timeout: 15000 })
  const savedSenior = await context.request.get(base + '/auth/me')
  assert.equal((await savedSenior.json()).class_level, 'S3')
  await page.goto(base + '/profile')
  await expect(page.getByText('Class SHS 3', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Log out', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Play as Guest', exact: true })).toBeVisible()
  await page.goto(base + '/login')
  await form.getByLabel('Nickname').fill(accountName)
  await form.locator('input[type=password]').fill(password)
  await form.getByRole('button', { name: 'Login' }).click()
  await expect(page.locator('.play .mascot-3d[data-stage=shs] canvas')).toHaveCount(1, { timeout: 15000 })
  await page.getByRole('button', { name: 'Live Duel' }).click()
  await expect(page.getByRole('combobox', { name: 'Your class' })).toHaveValue('S3')
  await page.setViewportSize({ width: 1366, height: 768 })
  await checkSeniorSubjects(page, false)
  console.log('PASS SHS 1–3 Physics and Biology, 320px guest preview and 1366px signed-in host')
  assert.deepEqual(errors, [])
  console.log('PASS BS and SHS previews, SHS 3 registration, saved code and return login')
  await context.close()
  await scoreRecovery(browser, base)
  console.log('PASS 10/10 built-app/Rust/SQLite browser scenarios')
} catch (error) {
  if (log) console.error(log)
  throw error
} finally {
  await browser?.close()
  if (server && server.exitCode === null) {
    server.kill('SIGTERM')
    await Promise.race([once(server, 'exit'), delay(3000)])
    if (server.exitCode === null) server.kill('SIGKILL')
  }
  await rm(temporary, { recursive: true, force: true })
}

// Run the reviewed catalogue in a separate disposable database after closing
// the synthetic parity fixture. This also exercises the Free Play formats.
await import('./e2e-learning.mjs')
await import('./e2e-visual.mjs')
await import('./e2e-reading.mjs')
await import('./e2e-calculations.mjs')
await import('./e2e-listening.mjs')
await import('./e2e-settings.mjs')
