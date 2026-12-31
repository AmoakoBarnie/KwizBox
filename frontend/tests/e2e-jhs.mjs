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
// Set JHS_DIAGRAMS=1 for the extension only, with two questions per pool.
// SHS_DIAGRAMS=1 exercises the single new diagram in each of 24 SHS pools.
// SHS_DIAGRAMS=2 exercises two diagrams per pool in the four science and geography subjects.
// GENERAL_SCIENCE=visual or classic tests one isolated batch across SHS 1–3.
// SHS1_ACCOUNTING=1 isolates the second classic round on its own.
const accounting = process.env.SHS1_ACCOUNTING === '1'
const general = process.env.GENERAL_SCIENCE
assert.ok(!(accounting && general))
if (general) assert.ok(['classic', 'visual'].includes(general))
const classic = accounting || general === 'classic'
const science = process.env.SHS_DIAGRAMS === '2'
const shs = accounting || Boolean(general) || science || process.env.SHS_DIAGRAMS === '1'
const extra = process.env.JHS_DIAGRAMS === '1'
const width = Number(process.env.JHS_WIDTH || 320)
const batch = accounting ? '2026-12-31-shs1-accounting-12'
  : classic ? '2026-12-31-shs-general-science-36'
  : general ? '2026-12-31-shs-general-visual-12'
  : science ? '2026-12-30-shs-science-24'
  : shs ? '2026-12-30-shs-diagrams-24' : extra ? '2026-12-28-jhs-diagrams-18' : '2026-12-27-jhs-interactive-45'
const count = classic ? 12 : general ? 4 : science ? 2 : shs ? 1 : extra ? 2 : 5
const grades = accounting ? ['S1'] : shs ? ['S1', 'S2', 'S3'] : ['B7', 'B8', 'B9']
const subjects = accounting ? ['Accounting'] : general ? ['General Science'] : science ? ['Biology', 'Physics', 'Chemistry', 'Geography']
  : shs ? ['Mathematics', 'Physics', 'Biology', 'Chemistry', 'Geography', 'Economics', 'Computing', 'General Science']
  : ['Mathematics', 'Science', 'Computing']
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
    db.execute(open(sys.argv[4]).read(), {"1": open(sys.argv[3]).read(), "2": sys.argv[5]})
`, database, join(backend, 'migrations/0001_initial_sqlite_schema.sql'), catalogue, join(backend, 'src/install_reviewed_authored.sql'), batch])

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
  for (const grade of grades) {
    if ((classic && checks === 24) || checks === 30) await new Promise(resolve => setTimeout(resolve, 62000))
    const context = await browser.newContext({ viewport: { width, height: 800 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' })
    const login = await context.request.post(base + '/auth/guest', {
      headers: { Origin: base }, data: { nickname: 'JHS tester ' + grade, class_level: grade },
    })
    assert.equal(login.status(), 200, await login.text())
    const page = await context.newPage()
    if (general && process.env.GS_MISSING_IMAGE === '1') {
      await page.route('**/media/questions/gs-*.svg', route => route.abort())
    }
    page.on('pageerror', e => errors.push(e.message))
    page.setDefaultTimeout(8000)
    for (const subject of subjects) {
      const pending = page.waitForResponse(r => r.url() === base + '/quiz/pack')
      await page.goto(base + '/quiz?class_level=' + grade + '&subject=' + encodeURIComponent(subject) + '&perfect_run=true')
      const pack = await (await pending).json()
      assert.equal(pack.length, count, JSON.stringify(pack))
      assert.equal(new Set(pack.map(q => q.id)).size, count)
      for (const [i, q] of pack.entries()) {
        await expect(page.locator('.qcount')).toHaveText((i + 1) + '/' + count)
        const row = byId.get(q.id)
        assert.equal(row.authored_batch, batch)
        for (const field of ['answer_index', 'correct_indices', 'explanation']) assert.ok(!(field in q))
        assert.equal(row.class_level, grade)
        assert.equal(row.subject, subject)
        const card = page.locator('.question-card')
        const key = row.answer_index
        if (q.question_type === 'diagram_label' || q.question_type === 'matching') {
          const missing = general && process.env.GS_MISSING_IMAGE === '1'
          const photo = /gs-0[159]\.svg$/.test(q.image_url)
          if (missing) {
            await expect(card.locator('.pair-descriptions .pair-prompt')).toHaveCount(4)
            for (const prompt of q.prompts) await expect(card.locator('.pair-descriptions')).toContainText(prompt)
          } else if (q.question_type === 'diagram_label') {
            const img = page.locator('.pair-diagram img')
            await expect.poll(() => img.evaluate(el => el.naturalWidth)).toBe(480)
            if (photo) {
              await expect(card.locator('.photo-credits')).toHaveCount(0)
              // An SVG may load successfully even when a nested image failed.
              const colours = await img.evaluate(el => {
                const canvas = document.createElement('canvas')
                canvas.width = 480
                canvas.height = 320
                const ctx = canvas.getContext('2d')
                ctx.drawImage(el, 0, 0)
                return [[74, 11], [250, 11], [74, 171], [250, 171]].map(([x, y]) => {
                  const values = ctx.getImageData(x, y, 156, 104).data
                  const palette = new Set()
                  for (let k = 0; k < values.length; k += 4) {
                    palette.add((values[k] << 16) | (values[k + 1] << 8) | values[k + 2])
                  }
                  return palette.size
                })
              })
              assert.ok(colours.every(n => n > 500), JSON.stringify({ id: q.id, colours }))
            }
            const markers = page.locator('.pair-marker')
            await expect(markers).toHaveCount(4)
            for (const zoom of [false, true]) {
              if (zoom) await page.locator('.pair-zoom').click()
              await expect.poll(async () => (await markers.first().boundingBox()).width).toBeGreaterThanOrEqual(44)
              const box = await img.boundingBox()
              assert.ok(Math.abs(box.height - box.width * 2 / 3) < 1)
              for (let j = 0; j < 4; j++) {
                const target = await markers.nth(j).boundingBox()
                assert.ok(target.width >= 44 && target.height >= 44, JSON.stringify({ target, box, zoom, id: q.id }))
                assert.ok(Math.abs(target.x + target.width / 2 - box.x - box.width * (j % 2 ? 440 : 40) / 480) < 1)
                assert.ok(Math.abs(target.y + target.height / 2 - box.y - box.height * (j < 2 ? 80 : 240) / 320) < 1)
                assert.ok((await markers.nth(j).getAttribute('aria-label')).includes(q.prompts[j]))
              }
            }
            await page.locator('.pair-zoom').click()
            if (process.env.JHS_SHOTS) {
              await card.screenshot({ path: join(process.env.JHS_SHOTS, row.image_url.split('/').pop() + '.png') })
            }
            await page.locator('.pair-describe').click()
            for (const prompt of q.prompts) await expect(page.locator('.pair-descriptions')).toContainText(prompt)
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
            await page.locator('.pair-describe').click()
          }
          await respond(card, row, missing)
          if (photo) {
            const credits = card.locator('.photo-credits')
            await credits.locator('summary').click()
            await expect(credits.locator('li')).toHaveCount(4)
            await expect(credits.locator('li a:first-child')).toHaveCount(4)
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
          }
        } else if (q.question_type === 'ordering' || q.question_type === 'multi_select') {
          await respondOther(card, row)
        } else if (q.question_type === 'fill_blank') {
          await card.locator('.blank-answer input').fill(row['option_' + 'abcd'[key]])
          await card.locator('.blank-answer button').click()
        } else {
          assert.equal(q.question_type, classic ? 'mcq' : 'blank_choice')
          const option = card.locator('.options button').nth(key)
          if (accounting) {
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
            if (width === 320) await option.tap()
            else await option.press('Enter')
          } else await option.click()
        }
        await expect(page.locator('.feedback-line')).toHaveClass(/correct/)
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        checks++
        await page.locator('.next-btn').click()
      }
      await expect(page.locator('.perfect-run-result')).toContainText(count + '/' + count)
      console.log(grade, subject, count + '/' + count)
    }
    await context.close()
  }
  assert.equal(checks, count * grades.length * subjects.length)
  assert.deepEqual(errors, [])
  if (classic) console.log('PASS', checks, subjects[0], 'MCQs, width', width)
  else if (general && process.env.GS_MISSING_IMAGE === '1') console.log('PASS', checks, 'text fallbacks, width', width)
  else console.log('PASS', checks, shs ? 'SHS items and' : 'JHS items and', general ? 48 : shs ? 96 : extra ? 72 : 36, 'aligned markers at fit and zoom, width', width)
} finally {
  await browser?.close()
  if (server && server.exitCode === null) {
    server.kill('SIGTERM')
    await once(server, 'exit')
  }
  await rm(dir, { recursive: true, force: true })
}

async function respond(container, row, missing = false) {
  const expected = indices(row)
  const submit = container.locator('.submit-interactive')
  await expect(submit).toBeVisible()
  await expect(submit).toBeDisabled()
  const diagram = row.question_type === 'diagram_label' && !missing
  const left = i => container.locator((diagram ? '.pair-marker' : '.pair-prompt') + '[data-index="' + i + '"]')
  const right = i => container.locator('.pair-choice[data-index="' + i + '"]')
  for (const [i, choice] of expected.entries()) {
    if ((shs || extra) && width === 320) {
      await left(i).tap()
      await right(choice).tap()
    } else {
      await left(i).press('Enter')
      await right(choice).press('Space')
    }
    if (i < 3) await expect(submit).toBeDisabled()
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
