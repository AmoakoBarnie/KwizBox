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
with db:
    db.executemany("""INSERT INTO questions
        (id,class_level,subject,topic,strand,difficulty,question,option_a,option_b,
         option_c,option_d,answer_index,explanation,is_active,question_type)
        VALUES (:id,:class_level,:subject,:topic,:strand,:difficulty,:question,
                :option_a,:option_b,:option_c,:option_d,:answer_index,:explanation,1,:question_type)""",
        json.load(open(sys.argv[3])))
`, database, join(backend, 'migrations/0001_initial_sqlite_schema.sql'), catalogue])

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
    const wrong = (byId.get(q.id).answer_index + 1) % q.options.length
    await page.locator('button.option').nth(wrong).click()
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
