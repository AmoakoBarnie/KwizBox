import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect } from '@playwright/test'
import { withReviewedBatch } from './reviewed-server.mjs'

await withReviewedBatch('2026-12-28-calculations-120', async ({ repo, browser, base, byId }) => {
  const records = JSON.parse(await readFile(join(repo, 'docs/05-testing/UPGRADE_5_REVIEW.json'), 'utf8')).items
  const review = new Map(records.map(r => [r.id, r]))
  const ctx = await browser.newContext({ viewport: { width: 320, height: 760 }, reducedMotion: 'reduce', hasTouch: true })
  const post = (path, data) => ctx.request.post(base + path, { headers: { Origin: base }, data })
  const seen = new Set()
  for (const class_level of ['B4', 'B5', 'B6']) {
    const cfg = { subject: 'Mathematics', class_level, practice_catalogue: true, calculations: true, count: 20 }
    const exclude_ids = []
    for (let i = 0; i < 2; i++) {
      const issued = await post('/quiz/pack', { ...cfg, exclude_ids })
      assert.equal(issued.status(), 200)
      const pack = await issued.json()
      assert.equal(pack.length, 20)
      const answers = pack.map(q => {
        assert.equal(q.class_level, class_level)
        assert.equal(q.question_type, 'calculation')
        assert.equal(q.question, byId.get(q.id).question)
        assert.deepEqual(q.options, [])
        assert.deepEqual(Object.keys(q.calculation).sort(), ['format', 'hints', 'unit'])
        assert(!('explanation' in q || 'answer_index' in q || 'review_options' in q))
        assert(!seen.has(q.id))
        seen.add(q.id)
        exclude_ids.push(q.id)
        return { question_id: q.id, selected_index: -1, answer_text: review.get(q.id).blind_answers[0] }
      })
      const payload = { ...cfg, answers, question_ids: pack.map(q => q.id), attempt_id: issued.headers()['x-quiz-attempt-id'] }
      const saved = await (await post('/quiz/submit', payload)).json()
      assert.equal(saved.correct, 20)
      for (const a of answers) a.answer_text = review.get(a.question_id).blind_answers[1]
      assert.deepEqual(await (await post('/quiz/submit', payload)).json(), saved)
      assert.equal(saved.feedback.length, 20)
      for (const f of saved.feedback) {
        assert.equal(f.explanation, byId.get(f.question_id).explanation)
        assert.equal(f.options[f.correct_index], review.get(f.question_id).answer)
      }
    }
  }
  assert.equal(seen.size, 120)
  const login = await post('/auth/guest', { nickname: 'Math learner', class_level: 'B5' })
  assert.equal(login.status(), 200)
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', request => assert(!request.postData()?.includes('private scratch note')))
  await page.goto(base + '/choose-quiz?class_level=B5&subject=Mathematics')
  await page.locator('.calculation-toggle input').check()
  await page.locator('.perfect-run-toggle input').check()
  const pending = page.waitForResponse(r => r.url() === base + '/quiz/pack')
  await page.locator('.start-btn').click()
  const pack = await (await pending).json()
  assert.equal(pack.length, 12)
  const card = page.locator('.question-card')
  const form = card.locator('.calc-answer').first()
  const field = form.locator('input')
  const press = key => form.locator('.calc-key[data-key="' + key + '"]').tap()
  for (const [i, q] of pack.entries()) {
    await expect(page.locator('.qcount')).toHaveText((i + 1) + '/12')
    await expect(page.locator('.q-timer')).toHaveText('Untimed')
    await expect(field).toHaveValue('')
    await expect(form.locator('.calc-hints li')).toHaveCount(0)
    await expect(form.locator('textarea')).toHaveValue('')
    await expect(card.locator('.calc-steps')).toHaveCount(0)
    if (q.calculation.unit) await expect(form.locator('.calc-unit')).toHaveText(q.calculation.unit)
    if (!i) {
      for (let step = 0; step < 2; step++) {
        await form.locator('.calc-hint').tap()
        await expect(form.locator('.calc-hints li')).toHaveText(q.calculation.hints.slice(0, step + 1))
      }
      await form.locator('.calc-work-toggle').tap()
      await form.locator('textarea').fill('private scratch note')
      const paper = form.locator('.calc-paper')
      await paper.tap()
      await expect(form.locator('.calc-undo')).toBeEnabled()
      await form.locator('.calc-erase').tap()
      await paper.tap()
      await form.locator('.calc-undo').tap()
      await form.locator('.calc-forget').tap()
      await expect(form.locator('.calc-undo')).toBeDisabled()
      await form.locator('.calc-work-toggle').tap()
      for (const char of ['1', '/', '0']) await press(char)
      await expect(field).toHaveValue('1/0')
      await expect(form.locator('.calc-submit')).toBeDisabled()
      await press('backspace')
      await expect(field).toHaveValue('1/')
      await press('clear')
      await press('0')
    } else if (i === 1) {
      for (const char of review.get(q.id).answer) await press(char)
      await expect(field).toHaveValue(review.get(q.id).answer)
    } else {
      await field.fill(review.get(q.id).answer)
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await form.locator('.calc-submit').tap()
    await expect(card.locator('.feedback-line')).toHaveClass(i ? /correct/ : /wrong/)
    await expect(card.locator('.calc-steps').first().locator('li')).toHaveText(byId.get(q.id).explanation.split('\n'))
    if (i === 2) {
      const recall = card.locator('.recall')
      await recall.locator('summary').click()
      await recall.locator('input').fill(review.get(pack[0].id).answer)
      await recall.locator('.calc-submit').click()
      await expect(recall.locator('input')).toBeDisabled()
    }
    await page.locator('.next-btn').click()
  }
  await expect(page.locator('.perfect-run-result')).toContainText('11/12')
  await page.locator('.mistake-revision-toggle').click()
  const revision = page.locator('.revision-item')
  await revision.locator('.calc-answer input').fill(review.get(pack[0].id).answer)
  await revision.locator('.calc-submit').click()
  await expect(page.locator('.revision-accuracy')).toContainText('100%')
  const notebook = async () => (await ctx.request.get(base + '/quiz/learning?class_level=B5&calculations=true')).json()
  const before = await notebook()
  assert.equal(before.mistakes.length, 1)
  await page.goto(base + '/learning')
  await page.getByRole('button', { name: 'Notebook', exact: true }).click()
  await page.locator('.learn-entry').filter({ hasText: pack[0].question }).click()
  const dialog = page.locator('.learn-dialog')
  await dialog.locator('.calc-answer input').fill(review.get(pack[0].id).answer)
  await dialog.locator('.calc-submit').click()
  await expect(dialog.locator('.calc-steps li')).toHaveText(byId.get(pack[0].id).explanation.split('\n'))
  assert.deepEqual(await notebook(), before)
  assert.deepEqual(errors, [])
  await ctx.close()
  console.log('PASS 120 reviewed calculations, retries, keypad, hints, working space, Perfect Run, recall, revision and notebook')
})
