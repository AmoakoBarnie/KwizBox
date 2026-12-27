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
    db.execute(open(sys.argv[4]).read(), {"1": open(sys.argv[3]).read(), "2": "2026-12-27-jhs-interactive-45"})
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
  let checks = 0
  for (const grade of ['B7', 'B8', 'B9']) {
    if (checks === 30) await new Promise(resolve => setTimeout(resolve, 62000))
    const context = await browser.newContext({ viewport: { width: 320, height: 800 }, reducedMotion: 'reduce' })
    const login = await context.request.post(base + '/auth/guest', {
      headers: { Origin: base }, data: { nickname: 'JHS tester ' + grade, class_level: grade },
    })
    assert.equal(login.status(), 200, await login.text())
    const page = await context.newPage()
    page.on('pageerror', e => errors.push(e.message))
    page.setDefaultTimeout(8000)
    for (const subject of ['Mathematics', 'Science', 'Computing']) {
      const pending = page.waitForResponse(r => r.url() === base + '/quiz/pack')
      await page.goto(base + '/quiz?class_level=' + grade + '&subject=' + subject + '&perfect_run=true')
      const pack = await (await pending).json()
      assert.equal(pack.length, 5, JSON.stringify(pack))
      assert.equal(new Set(pack.map(q => q.id)).size, 5)
      for (const [i, q] of pack.entries()) {
        await expect(page.locator('.qcount')).toHaveText((i + 1) + '/5')
        const row = byId.get(q.id)
        assert.equal(row.class_level, grade)
        assert.equal(row.subject, subject)
        const card = page.locator('.question-card')
        const key = row.answer_index
        if (q.question_type === 'diagram_label' || q.question_type === 'matching') {
          if (q.question_type === 'diagram_label') {
            const img = page.locator('.pair-diagram img')
            await expect.poll(() => img.evaluate(el => el.naturalWidth)).toBe(480)
            const box = await img.boundingBox()
            const markers = page.locator('.pair-marker')
            await expect(markers).toHaveCount(4)
            for (let j = 0; j < 4; j++) {
              const target = await markers.nth(j).boundingBox()
              assert.ok(Math.abs(target.x + target.width / 2 - box.x - box.width * (j % 2 ? 440 : 40) / 480) < 1)
              assert.ok(Math.abs(target.y + target.height / 2 - box.y - box.height * (j < 2 ? 80 : 240) / 320) < 1)
            }
            if (process.env.JHS_SHOTS) await card.screenshot({ path: join(process.env.JHS_SHOTS, grade + '-' + subject + '.png') })
            await page.locator('.pair-describe').click()
            await expect(page.locator('.pair-descriptions')).toContainText(q.prompts[0])
            await page.locator('.pair-describe').click()
          }
          await respond(card, row)
        } else if (q.question_type === 'ordering' || q.question_type === 'multi_select') {
          await respondOther(card, row)
        } else if (q.question_type === 'fill_blank') {
          await card.locator('.blank-answer input').fill(row['option_' + 'abcd'[key]])
          await card.locator('.blank-answer button').click()
        } else {
          assert.equal(q.question_type, 'blank_choice')
          await card.locator('.options button').nth(key).click()
        }
        await expect(page.locator('.feedback-line')).toHaveClass(/correct/)
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        checks++
        await page.locator('.next-btn').click()
      }
      await expect(page.locator('.perfect-run-result')).toContainText('5/5')
      console.log(grade, subject, '5/5')
    }
    await context.close()
  }
  assert.equal(checks, 45)
  assert.deepEqual(errors, [])
  console.log('PASS 45 JHS items and 36 aligned markers at 320px')
} finally {
  await browser?.close()
  if (server && server.exitCode === null) {
    server.kill('SIGTERM')
    await once(server, 'exit')
  }
  await rm(dir, { recursive: true, force: true })
}

async function respond(container, row) {
  const expected = indices(row)
  const submit = container.locator('.submit-interactive')
  await expect(submit).toBeVisible()
  await expect(submit).toBeDisabled()
  const diagram = row.question_type === 'diagram_label'
  const left = i => container.locator((diagram ? '.pair-marker' : '.pair-prompt') + '[data-index="' + i + '"]')
  const right = i => container.locator('.pair-choice[data-index="' + i + '"]')
  for (const [i, choice] of expected.entries()) {
    await left(i).press('Enter')
    await right(choice).press('Space')
  }
  await submit.click()
  await expect(container.locator('.pair-tally')).toHaveText('4 of 4 correct')
}

async function respondOther(container, row) {
  const expected = row.question_type === 'ordering'
    ? indices(row) : [0, 1, 2, 3].filter(i => row.answer_index & (1 << i))
  const submit = container.locator('.submit-interactive')
  await expect(submit).toBeVisible()
  if (row.question_type === 'multi_select') {
    await expect(submit).toBeDisabled()
    for (const index of expected) {
      await container.locator('.multi-choice[data-index="' + index + '"]').click()
    }
  } else {
    const rows = container.locator('.order-row')
    const order = () => rows.evaluateAll(els => els.map(el => Number(el.dataset.index)))
    for (const [pos, id] of expected.entries()) {
      const count = (await order()).indexOf(id) - pos
      for (let i = 0; i < count; i++) {
        await container.locator('.order-row[data-index="' + id + '"] .move-up').press('Enter')
      }
    }
    assert.deepEqual(await order(), expected)
  }
  await submit.click()
}
