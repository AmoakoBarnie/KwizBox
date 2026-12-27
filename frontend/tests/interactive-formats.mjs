// Runs only inside e2e-learning's disposable, reviewed-mode Rust fixture.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { expect } from '@playwright/test'

const indices = row => row.question_type === 'ordering'
  ? Array.from(String(row.answer_index), digit => Number(digit) - 1)
  : [0, 1, 2, 3].filter(i => row.answer_index & (1 << i))

export async function checkInteractive({ browser, base, byId, database, backend, catalogue, errors }) {
  // Isolate all nine class/subject groups so random draws cover every item.
  execFileSync(process.env.PYTHON || 'python3', ['-c', `
import sqlite3, sys
with sqlite3.connect(sys.argv[1]) as db:
    db.execute("UPDATE questions SET is_active=0 WHERE class_level IN ('B4','B5','B6')")
    db.execute(open(sys.argv[2]).read(), {"1": open(sys.argv[3]).read(), "2": "2026-12-27-interactive-90"})
`, database, join(backend, 'src/install_reviewed_authored.sql'), catalogue])
  const context = await browser.newContext({ viewport: { width: 320, height: 800 }, reducedMotion: 'reduce' })
  const post = (path, data) => context.request.post(base + path, { headers: { Origin: base }, data })
  const seen = new Set()
  for (const class_level of ['B4', 'B5', 'B6']) {
    for (const subject of ['Mathematics', 'English', 'Science']) {
      const config = { class_level, subject, practice_catalogue: true, mixed_formats: true }
      assert.equal((await post('/quiz/pack', config)).status(), 404)
      const response = await post('/quiz/pack', { ...config, interactive_formats: true })
      assert.equal(response.status(), 200, await response.text())
      const pack = await response.json()
      assert.equal(pack.length, 10)
      const answers = pack.map(q => {
        assert.ok(!seen.has(q.id))
        seen.add(q.id)
        const row = byId.get(q.id)
        for (const field of ['question', 'question_type', 'class_level', 'subject']) assert.equal(q[field], row[field])
        assert.deepEqual(q.options, Array.from('abcd', c => row['option_' + c]))
        for (const field of ['answer_index', 'correct_indices', 'correct_index', 'explanation']) assert.ok(!(field in q))
        const selected_indices = indices(row)
        if (q.question_type === 'multi_select') assert.equal(q.required_count, selected_indices.length)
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
        assert.equal(item.explanation, row.explanation)
      }
    }
  }
  assert.equal(seen.size, 90)
  const login = await post('/auth/guest', { nickname: 'Interactive learner', class_level: 'B4' })
  assert.equal(login.status(), 200)
  const page = await context.newPage()
  page.on('pageerror', e => errors.push(e.message))
  const pending = page.waitForResponse(r => r.url() === base + '/quiz/pack')
  // Four checks leave room for the other browser journeys within the real rate limit.
  await page.goto(base + '/quiz?class_level=B4&subject=Science&topic=Forces+and+Energy&perfect_run=true')
  const pack = await (await pending).json()
  assert.equal(pack.length, 4)
  const misses = new Map()
  for (const [i, q] of pack.entries()) {
    await expect(page.locator('.qcount')).toHaveText((i + 1) + '/4')
    const wrong = !misses.has(q.question_type)
    if (wrong) misses.set(q.question_type, q)
    await respond(page.locator('.question-card'), byId.get(q.id), wrong)
    await expect(page.locator('.feedback-line')).toHaveClass(wrong ? /wrong/ : /correct/)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.locator('.next-btn').click()
  }
  await expect(page.locator('.perfect-run-result')).toContainText('2/4')
  await page.locator('.mistake-revision-toggle').click()
  for (const q of misses.values()) {
    await respond(page.locator('.revision-item').filter({ hasText: q.question }), byId.get(q.id))
  }
  await expect(page.locator('.revision-accuracy')).toContainText('100%')
  const notebook = async () => (await context.request.get(base + '/quiz/learning?class_level=B4&interactive_formats=true')).json()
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
  await context.close()
  console.log('PASS 90 reviewed interactive items, 320px controls, Perfect Run, revision and notebook')
}

async function respond(container, row, wrong = false) {
  const expected = indices(row)
  const submit = container.locator('.submit-interactive')
  await expect(submit).toBeVisible()
  if (row.question_type === 'multi_select') {
    await expect(submit).toBeDisabled()
    if (wrong) expected[0] = [0, 1, 2, 3].find(i => !expected.includes(i))
    for (const index of expected) {
      await container.locator('.multi-choice[data-index="' + index + '"]').click()
    }
  } else {
    const rows = container.locator('.order-row')
    const order = () => rows.evaluateAll(els => els.map(el => Number(el.dataset.index)))
    if (wrong) {
      const start = await order()
      await rows.first().locator('.order-handle').dragTo(rows.nth(1))
      await expect.poll(order).toEqual([start[1], start[0], ...start.slice(2)])
      await container.locator('.reset-order').click()
      assert.deepEqual(await order(), start)
      expected.reverse()
    }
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
