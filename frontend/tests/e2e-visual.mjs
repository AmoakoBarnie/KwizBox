// Only disposable, local data. Run after the Vite build and cargo build --bins.
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, expect } from '@playwright/test'

const repo = fileURLToPath(new URL('../../', import.meta.url))
const backend = join(repo, 'backend-rust')
const dir = await mkdtemp(join(tmpdir(), 'kwizbox-visual-'))
const database = join(dir, 'learning.db')
const indices = row => Array.from(String(row.answer_index), n => Number(n) - 1)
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
    db.execute(open(sys.argv[4]).read(), {"1": open(sys.argv[3]).read(), "2": "2026-12-27-visual-90"})
`, database, join(backend, 'migrations/0001_initial_sqlite_schema.sql'), catalogue, join(backend, 'src/install_reviewed_authored.sql')])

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
  const errors = []
  const images = new Set()
  const context = await browser.newContext({ viewport: { width: 320, height: 800 }, reducedMotion: 'reduce' })
  const post = (path, data) => context.request.post(base + path, { headers: { Origin: base }, data })
  const seen = new Set()
  for (const class_level of ['B4', 'B5', 'B6']) {
    for (const subject of ['Mathematics', 'English', 'Science']) {
      const config = { class_level, subject, practice_catalogue: true, mixed_formats: true, interactive_formats: true }
      assert.equal((await post('/quiz/pack', config)).status(), 404)
      const response = await post('/quiz/pack', { ...config, pair_formats: true })
      assert.equal(response.status(), 200, await response.text())
      const pack = await response.json()
      assert.equal(pack.length, 10)
      const answers = pack.map(q => {
        assert.ok(!seen.has(q.id))
        seen.add(q.id)
        const row = byId.get(q.id)
        for (const field of ['question', 'question_type', 'class_level', 'subject']) assert.equal(q[field], row[field])
        const columns = Array.from('abcd', c => JSON.parse(row['option_' + c]))
        assert.deepEqual(q.prompts, columns.map(([prompt]) => prompt))
        assert.deepEqual(q.options, columns.map(([, choice]) => choice))
        if (q.question_type === 'diagram_label') {
          assert.equal(q.image_url, row.image_url)
          images.add(q.image_url)
        }
        for (const field of ['answer_index', 'correct_indices', 'correct_index', 'explanation']) assert.ok(!(field in q))
        const selected_indices = indices(row)
        return { question_id: q.id, selected_index: -1, selected_indices }
      })
      const attempt_id = response.headers()['x-quiz-attempt-id']
      const payload = { ...config, attempt_id, question_ids: pack.map(q => q.id), answers }
      const result = await post('/quiz/submit', payload)
      assert.equal(result.status(), 200, await result.text())
      const saved = await result.json()
      assert.equal(saved.correct, 10)
      assert.equal(saved.feedback.length, 10)
      for (const item of saved.feedback) {
        const row = byId.get(item.question_id)
        assert.deepEqual(item.correct_indices, indices(row))
        assert.equal(item.matched_count, 4)
        assert.equal(item.explanation, row.explanation)
      }
    }
  }
  assert.equal(seen.size, 90)
  assert.equal(images.size, 18)
  for (const url of images) {
    const res = await context.request.get(base + url)
    assert.equal(res.status(), 200)
    assert.match(res.headers()['content-type'], /image\/svg\+xml/)
    assert.deepEqual(await res.body(), await readFile(join(repo, 'backend/static/questions', url.split('/').pop())))
  }
  const login = await post('/auth/guest', { nickname: 'Interactive learner', class_level: 'B4' })
  assert.equal(login.status(), 200)
  const page = await context.newPage()
  page.on('pageerror', e => errors.push(e.message))
  const pending = page.waitForResponse(r => r.url() === base + '/quiz/pack')
  await page.goto(base + '/quiz?class_level=B4&subject=Science&topic=Systems&perfect_run=true')
  const pack = await (await pending).json()
  assert.equal(pack.length, 3)
  const misses = new Map()
  for (const [i, q] of pack.entries()) {
    await expect(page.locator('.qcount')).toHaveText((i + 1) + '/3')
    const wrong = !misses.has(q.question_type)
    if (wrong) misses.set(q.question_type, q)
    await respond(page.locator('.question-card'), byId.get(q.id), wrong)
    await expect(page.locator('.feedback-line')).toHaveClass(wrong ? /wrong/ : /correct/)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.locator('.next-btn').click()
  }
  await expect(page.locator('.perfect-run-result')).toContainText('1/3')
  await page.locator('.mistake-revision-toggle').click()
  for (const q of misses.values()) {
    await respond(page.locator('.revision-item').filter({ hasText: q.question }), byId.get(q.id))
  }
  await expect(page.locator('.revision-accuracy')).toContainText('100%')
  const notebook = async () => (await context.request.get(base + '/quiz/learning?class_level=B4&interactive_formats=true&pair_formats=true')).json()
  const before = await notebook()
  assert.equal(before.mistakes.length, 2)
  await page.goto(base + '/learning')
  await page.getByRole('button', { name: 'Notebook', exact: true }).click()
  for (const miss of before.mistakes) {
    const q = miss.question
    await page.locator('.learn-entry').filter({ hasText: q.question }).click()
    const dialog = page.locator('.learn-dialog')
    await respond(dialog, byId.get(q.id))
    await expect(dialog).toContainText('You got it!')
    await page.keyboard.press('Escape')
  }
  assert.deepEqual(await notebook(), before)
  assert.deepEqual(errors, [])
  await context.close()
  console.log('PASS 90 reviewed pairs and 18 SVGs, 320px controls, Perfect Run, revision and notebook')
} finally {
  await browser?.close()
  if (server && server.exitCode === null) {
    server.kill('SIGTERM')
    await once(server, 'exit')
  }
  await rm(dir, { recursive: true, force: true })
}

async function respond(container, row, wrong = false) {
  const expected = indices(row)
  const submit = container.locator('.submit-interactive')
  await expect(submit).toBeVisible()
  await expect(submit).toBeDisabled()
  const diagram = row.question_type === 'diagram_label'
  const left = i => container.locator((diagram ? '.pair-marker' : '.pair-prompt') + '[data-index="' + i + '"]')
  const right = i => container.locator('.pair-choice[data-index="' + i + '"]')
  if (wrong) {
    if (diagram) {
      await expect.poll(() => container.locator('.pair-diagram img').evaluate(img => img.naturalWidth)).toBe(480)
      const zoom = container.locator('.pair-zoom')
      await zoom.click()
      await expect(zoom).toHaveAttribute('aria-pressed', 'true')
      await zoom.click()
      await container.locator('.pair-describe').click()
      await expect(container.locator('.pair-descriptions')).toContainText(JSON.parse(row.option_a)[0])
      await container.locator('.pair-describe').click()
    }
    await left(0).click()
    await right(0).click()
    await container.locator('.pair-reset').click()
    await expect(container.locator('.pair-choice[data-pair]')).toHaveCount(0)
    expected.push(expected.shift())
  }
  for (const [i, choice] of expected.entries()) {
    await left(i).press('Enter')
    await right(choice).press('Space')
  }
  await submit.click()
  await expect(container.locator('.pair-tally')).toHaveText((wrong ? 0 : 4) + ' of 4 correct')
}
