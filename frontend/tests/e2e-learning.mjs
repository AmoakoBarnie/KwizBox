import { checkInteractive } from './interactive-formats.mjs'
// Only disposable, local data. Run after the Vite build and cargo build --bins.
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { chromium, expect } from '@playwright/test'

const repo = fileURLToPath(new URL('../../', import.meta.url))
const backend = join(repo, 'backend-rust')
const dir = await mkdtemp(join(tmpdir(), 'kwizbox-learning-'))
const database = join(dir, 'learning.db')
let server, browser

try {
  const catalogue = join(backend, 'src/reviewed_questions.json')
  const rows = JSON.parse(await readFile(catalogue, 'utf8'))
  const byId = new Map(rows.map(row => [row.id, row]))
  execFileSync(process.env.PYTHON || 'python3', ['-c', `
import json, sqlite3, sys
db = sqlite3.connect(sys.argv[1])
db.executescript(open(sys.argv[2]).read())
# Keep the 60 and 90 question fixtures isolated by the effective grade as well
# as the stored grade. The full catalogue exercises incoming transfers separately.
primary = {'B4','B5','B6'}
incoming = {n for path in json.load(open(sys.argv[5])) if path['class_level'] in primary for n in path['ids']}
with db:
    db.executemany("""INSERT INTO questions
        (id,class_level,subject,topic,strand,difficulty,question,option_a,option_b,
         option_c,option_d,answer_index,explanation,is_active,question_type)
        VALUES (:id,:class_level,:subject,:topic,:strand,:difficulty,:question,
                :option_a,:option_b,:option_c,:option_d,:answer_index,:explanation,1,:question_type)""",
        [q for q in json.load(open(sys.argv[3])) if q['class_level'] not in primary and q['id'] not in incoming])
    db.execute(open(sys.argv[4]).read(), {"1": open(sys.argv[3]).read(), "2": "2026-12-26-free-play-60"})
`, database, join(backend, 'migrations/0001_initial_sqlite_schema.sql'), catalogue, join(backend, 'src/install_reviewed_authored.sql'),
    join(backend, 'src/reviewed_curriculum.json')])

  const socket = createServer()
  socket.listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const port = socket.address().port
  await new Promise(resolve => socket.close(resolve))
  const base = 'http://127.0.0.1:' + port
  server = spawn(resolve(process.env.KWIZBOX_RUST_BINARY || join(backend, 'target/debug/kwizbox-backend')), [], {
    cwd: dir, stdio: 'inherit',
    env: {
      ...process.env, PORT: String(port), ALLOWED_ORIGINS: base,
      DATABASE_URL: 'sqlite://' + database, JWT_SECRET: randomBytes(32).toString('hex'),
      KWIZBOX_REVIEWED_ONLY: '1', FRONTEND_DIST: join(repo, 'frontend/dist'),
      STATIC_QUESTIONS_DIR: join(repo, 'backend/static/questions'), RUST_LOG: 'warn',
    },
  })
  await expect.poll(async () => fetch(base + '/health').then(r => r.ok).catch(() => false),
    { timeout: 15000 }).toBe(true)
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--no-sandbox', '--disable-webgl'] })
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  const button = name => page.getByRole('button', { name, exact: true })
  const summary = async () => (await context.request.get(base + '/quiz/learning?class_level=S1')).json()
  const primary = await browser.newContext({ viewport: { width: 320, height: 800 }, reducedMotion: 'reduce' })
  const pilotPage = await primary.newPage()
  pilotPage.on('pageerror', e => errors.push(e.message))
  await checkFormats({ base, context: primary, page: pilotPage, byId, database })
  await primary.close()
  await checkInteractive({ browser, base, byId, database, backend, catalogue, errors })
  await page.goto(base + '/learning')
  await expect(button('Get started ›')).toBeVisible()
  const login = await context.request.post(base + '/auth/guest', {
    headers: { Origin: base }, data: { nickname: 'Test learner', class_level: 'S1' },
  })
  assert.equal(login.status(), 200)
  await page.goto(base + '/play')
  await button('My Learning').click()
  await expect(page.locator('.learn-step')).toHaveCount(3)
  const empty = await summary()
  assert.ok(empty.reviewed)
  assert.equal(empty.mistakes.length, 0)
  await button('Try it ›').click()
  await button('Ask AI Tutor for a hint').click()
  await button('One more hint').click()
  await expect(page.locator('.learn-clue')).toHaveCount(2)
  await page.locator('.learn-choices button').first().click()
  await expect(page.locator('.learn-dialog [role=status]')).toBeVisible()
  await page.keyboard.press('Escape')
  assert.deepEqual(await summary(), empty)

  const pack = page.waitForResponse(r => r.url() === base + '/quiz/pack')
  await page.locator('.learn-step').first().click()
  const response = await pack
  const config = response.request().postDataJSON()
  assert.equal(config.daily, false)
  assert.equal(config.practice_catalogue, true)
  const questions = await response.json()
  assert.ok(questions.length > 0 && questions.length <= 5)
  for (const q of questions) {
    assert.equal(q.topic, config.topic)
    assert.equal(q.subject, config.subject)
    assert.equal(q.class_level, 'S1')
    const row = byId.get(q.id)
    const correct = q.options.indexOf(row['option_' + 'abcd'[row.answer_index]])
    assert.ok(correct >= 0, 'Expected the correct answer in the displayed option order')
    const wrong = (correct + 1) % q.options.length
    const pendingCheck = page.waitForResponse(r => r.url() === base + '/quiz/check')
    await page.locator('button.option').nth(wrong).click()
    let checked = await pendingCheck
    // Earlier disposable browser journeys share the real IP-based check limit.
    // If they filled this minute's window, use the same on-screen retry as a learner.
    if (checked.status() === 429) {
      console.log('Waiting for the shared answer-check window before retrying My Learning')
      const retry = button('Retry answer check')
      await expect(retry).toBeVisible()
      await delay(61000)
      const pendingRetry = page.waitForResponse(r => r.url() === base + '/quiz/check')
      await retry.click()
      checked = await pendingRetry
    }
    assert.equal(checked.status(), 200, await checked.text())
    assert.equal((await checked.json()).is_correct, false)
    await expect(page.locator('.feedback-line')).toHaveClass(/wrong/)
    await page.locator('.next-btn').click()
  }
  await button('Open Mistake Notebook').click()
  await page.reload()
  await expect(page.locator('.learn-entry')).toHaveCount(questions.length)
  const graded = await summary()
  const missed = graded.mistakes[0]
  await page.locator('.learn-entry').first().click()
  await expect(page.locator('.learn-dialog')).not.toContainText(missed.explanation)
  await button('Ask AI Tutor for a hint').click()
  await page.locator('.learn-choices button').nth(missed.correct_index).click()
  await expect(page.locator('.learn-dialog [role=status]')).toContainText(missed.explanation)
  await button('Close').click()
  assert.deepEqual(await summary(), graded)

  await button('Today').click()
  await expect(page.locator('.learn-ring')).toHaveText('1/3')
  await expect(page.locator('.learn-row')).toContainText(config.topic)
  await button('Progress').click()
  await expect(page.locator('.learn-stats')).toContainText('0%')
  await expect(page.locator('.learn-stats')).toContainText('1/7')
  await page.locator('.learn-subject').first().click()
  await expect(page.getByLabel('Journey subject')).toHaveValue(config.subject)
  await expect(page.locator('[aria-current=step]')).toContainText(config.topic)
  await page.getByLabel('Learning class').selectOption('B4')
  await button('Notebook').click()
  await expect(page.getByText('No questions to retry')).toBeVisible()
  for (const width of [320, 1366]) {
    await page.setViewportSize({ width, height: 768 })
    for (const tab of ['Today', 'Journey', 'Progress', 'Notebook']) {
      await button(tab).click()
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), tab)
    }
  }
  await context.setOffline(true)
  await expect(button('Get started ›')).toBeVisible()
  await expect(page.locator('.learn-nav')).toHaveCount(0)
  assert.deepEqual(errors, [])
  console.log('PASS reviewed learning plan, revision, journey, notebook, tutor, report, map and offline privacy')
} finally {
  await browser?.close()
  if (server && server.exitCode === null) {
    server.kill('SIGTERM')
    await once(server, 'exit')
  }
  await rm(dir, { recursive: true, force: true })
}

// The fixture keeps just the new batch in these primary classes. Exercise all
// 60 graded responses, including stale clients and the real browser controls.
async function checkFormats({ base, context, page, byId, database }) {
  const post = (path, data) => context.request.post(base + '/quiz/' + path, {
    headers: { Origin: base }, data,
  })
  const selection = { class_level: 'B4', subject: 'Mathematics', practice_catalogue: true }
  for (const [path, more] of [['pack', {}], ['pack', { daily: true, mixed_formats: true }],
    ['offline-pack', { mixed_formats: true }]]) {
    const r = await post(path, { ...selection, ...more })
    assert.equal(r.status(), 404, await r.text())
  }
  const seen = new Set()
  const answer = q => byId.get(q.id)['option_' + 'abcd'[byId.get(q.id).answer_index]]
  const typed = q => q.question_type === 'fill_blank'
  const inspect = q => {
    assert.ok(!seen.has(q.id))
    seen.add(q.id)
    assert.equal(q.question_type, byId.get(q.id).question_type)
    assert.ok(!('answer_index' in q || 'explanation' in q))
    assert.equal(q.options.length, typed(q) ? 0 : 4)
  }
  // Keep API checks anonymous so the other user's notebook is unchanged.
  for (const cls of ['B5', 'B6']) {
    for (const subject of ['Mathematics', 'English', 'Science']) {
      const cfg = { ...selection, class_level: cls, subject, mixed_formats: true }
      const r = await post('pack', cfg)
      assert.equal(r.status(), 200, await r.text())
      const pack = await r.json()
      pack.forEach(inspect)
      const payload = {
        ...cfg, attempt_id: r.headers()['x-quiz-attempt-id'], question_ids: pack.map(q => q.id),
        answers: pack.map(q => typed(q)
          ? { question_id: q.id, selected_index: -1, answer_text: ' ' + answer(q).toUpperCase() + ' ' }
          : { question_id: q.id, selected_index: byId.get(q.id).answer_index }),
      }
      if (subject === 'Mathematics') {
        const forged = structuredClone(payload)
        forged.answers[0] = { question_id: pack[0].id, selected_index: byId.get(pack[0].id).answer_index }
        assert.equal((await post('submit', forged)).status(), 400)
        assert.equal((await post('check', { ...forged.answers[0], attempt_id: payload.attempt_id })).status(), 400)
      }
      const result = await post('submit', payload)
      assert.equal(result.status(), 200, await result.text())
      const saved = await result.json()
      assert.equal(saved.correct, pack.length)
      assert.deepEqual(await (await post('submit', payload)).json(), saved)
      if (subject === 'Mathematics') {
        payload.answers[0].answer_text = '999999'
        assert.equal((await post('submit', payload)).status(), 409)
      }
    }
  }
  const login = await context.request.post(base + '/auth/guest', {
    headers: { Origin: base }, data: { nickname: 'Pilot learner', class_level: 'B4' },
  })
  assert.equal(login.status(), 200)
  for (const subject of ['Mathematics', 'English', 'Science']) {
    const pending = page.waitForResponse(r => r.url() === base + '/quiz/pack')
    await page.goto(base + '/quiz?class_level=B4&subject=' + subject + '&perfect_run=true')
    const pack = await (await pending).json()
    // This diagram's correct answer is the letter B. After revision
    // shuffles the choices, a different answer has the visible B badge.
    // Exercise that ambiguity deterministically rather than by random order.
    const missed = subject === 'Science'
      ? pack.find(q => q.id === -1132543)
      : pack.find(typed) || pack[0]
    assert.ok(missed, 'Expected the B4 revision test question in the practice pack')
    for (const [index, q] of pack.entries()) {
      inspect(q)
      await expect(page.locator('.qcount')).toHaveText((index + 1) + '/' + pack.length)
      await expect(page.locator('.question-format')).toBeVisible()
      const wrong = q === missed
      if (typed(q)) {
        const entry = page.locator('.question-card > .blank-answer')
        await expect(entry.locator('button')).toBeDisabled()
        await entry.locator('input').fill(wrong ? (subject === 'Mathematics' ? '999999' : 'otherword') :
          (subject === 'Mathematics' ? '0' + answer(q) : answer(q).toUpperCase()))
        await entry.locator('button').click()
      } else {
        if (q.image_url) await expect.poll(() => page.locator('.question-card > .q-image-wrap img').evaluate(el => el.naturalWidth)).toBeGreaterThan(0)
        await page.locator('button.option').nth((byId.get(q.id).answer_index + Number(wrong)) % 4).click()
      }
      await expect(page.locator('.feedback-line')).toHaveClass(wrong ? /wrong/ : /correct/)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      await page.locator('.next-btn').click()
    }
    await expect(page.locator('.perfect-run-result')).toContainText((pack.length - 1) + '/' + pack.length)
    await page.locator('.mistake-revision-toggle').click()
    if (typed(missed)) {
      await page.locator('.revision-item input').fill(answer(missed))
      await page.locator('.revision-item button').click()
    } else {
      await expect(page.locator('.revision-item img')).toBeVisible()
      // Select the actual answer-text span, not the shuffled A/B/C/D badge.
      await page.locator('.revision-option > span:nth-child(2)')
        .and(page.getByText(answer(missed), { exact: true })).click()
    }
    await expect(page.locator('.revision-accuracy')).toContainText('100%')
  }
  assert.equal(seen.size, 60)
  const notebook = async () => (await context.request.get(base + '/quiz/learning?class_level=B4')).json()
  const before = await notebook()
  assert.equal(before.mistakes.length, 3)
  const maths = before.mistakes.find(m => m.question.subject === 'Mathematics')
  await page.goto(base + '/learning')
  await page.getByRole('button', { name: 'Notebook', exact: true }).click()
  await page.getByLabel('Notebook subject').selectOption('Mathematics')
  await page.locator('.learn-entry').click()
  await page.getByRole('button', { name: 'Ask AI Tutor for a hint' }).click()
  await page.locator('.learn-dialog input').fill(answer(maths.question))
  await page.locator('.learn-dialog .blank-answer button').click()
  await expect(page.locator('.learn-dialog [role=status]')).toContainText('You got it!')
  assert.deepEqual(await notebook(), before)
  execFileSync(process.env.PYTHON || 'python3', ['-c', `
import sqlite3,sys
db = sqlite3.connect(sys.argv[1])
for req, res in db.execute("SELECT request_json,response_json FROM quiz_attempts WHERE completed_at IS NOT NULL"):
    assert 'answer_text' not in req and 'otherword' not in res
`, database])
  console.log('PASS all 60 format questions, server grading, retries, 320px Free Play, revision and legacy gates')
}
