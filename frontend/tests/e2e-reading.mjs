import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect } from '@playwright/test'
import { withReviewedBatch } from './reviewed-server.mjs'

await checkBatch('2026-12-27-reading-90', [12, 12, 6], 90)
await checkBatch('2026-12-27-reading-extension-45', [12, 3], 45)
await checkBatch('2026-12-27-reading-discovery-45', [12, 3], 45)
await checkBatch('2026-12-27-jhs-reading-72', [12, 12], 72, ['B7', 'B8', 'B9'])

async function checkBatch(batch, counts, expected, levels = ['B4', 'B5', 'B6']) {
  return withReviewedBatch(batch, fixture => checkReading(fixture, counts, expected, levels))
}

async function checkReading({ repo, browser, base, byId }, counts, expected, levels) {
  const stories = JSON.parse(await readFile(join(repo, 'backend-rust/src/reviewed_passages.json'), 'utf8'))
  const evidence = new Map(stories.flatMap(s => s.questions.map(q => [q.id, q.evidence])))
  const ctx = await browser.newContext({ viewport: { width: 320, height: 760 }, reducedMotion: 'reduce', hasTouch: true })
  const post = (path, data) => ctx.request.post(base + path, { headers: { Origin: base }, data })
  const seen = new Set()
  for (const class_level of levels) {
    const cfg = { subject: 'English', class_level, practice_catalogue: true, mixed_formats: true,
      interactive_formats: true, pair_formats: true }
    assert.equal((await post('/quiz/pack', cfg)).status(), 404)
    const exclude_ids = []
    for (const count of counts) {
      const response = await post('/quiz/pack', { ...cfg, reading_passages: true, count, exclude_ids })
      assert.equal(response.status(), 200, await response.text())
      const pack = await response.json()
      assert.equal(pack.length, count)
      const answers = pack.map((q, i) => {
        assert.equal(q.question_type, 'reading')
        const story = stories.find(s => s.id === q.passage.id)
        assert.equal(story.class_level, class_level)
        assert.deepEqual(q.passage, { id: story.id, title: story.title, text: story.text, position: i % 3 + 1 })
        assert.equal(story.questions[i % 3].id, q.id)
        assert.equal(pack[i - i % 3].passage.id, story.id)
        assert.ok(!seen.has(q.id))
        seen.add(q.id)
        exclude_ids.push(q.id)
        for (const k of ['explanation', 'evidence', 'correct_index', 'answer_index', 'questions']) {
          assert.ok(!(k in q || k in q.passage))
        }
        const row = byId.get(q.id)
        assert.equal(row.question, q.question)
        assert.deepEqual(q.options, Array.from('abcd', c => row['option_' + c]))
        return { question_id: q.id, selected_index: row.answer_index }
      })
      const payload = { ...cfg, answers, attempt_id: response.headers()['x-quiz-attempt-id'], question_ids: pack.map(q => q.id) }
      const saved = await (await post('/quiz/submit', payload)).json()
      assert.equal(saved.correct, count)
      assert.deepEqual(await (await post('/quiz/submit', payload)).json(), saved)
      assert.equal(saved.feedback.length, count)
      for (const [i, f] of saved.feedback.entries()) {
        assert.deepEqual(f.passage, pack[i].passage)
        assert.equal(f.evidence, evidence.get(f.question_id))
        assert.equal(f.explanation, byId.get(f.question_id).explanation)
      }
    }
  }
  assert.equal(seen.size, expected)
  const login = await post('/auth/guest', { nickname: 'Reading learner', class_level: levels[0] })
  assert.equal(login.status(), 200)
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(base + '/choose-quiz?class_level=' + levels[0] + '&subject=English')
  await page.locator('.reading-toggle input').check()
  await page.locator('.perfect-run-toggle input').check()
  const pending = page.waitForResponse(r => r.url() === base + '/quiz/pack')
  await page.locator('.start-btn').click()
  const pack = await (await pending).json()
  assert.equal(pack.length, 12)
  const card = page.locator('.question-card')
  const toggle = card.locator('.reading-toggle-text').first()
  for (const [i, q] of pack.entries()) {
    await expect(page.locator('.qcount')).toHaveText((i + 1) + '/12')
    await expect(card.locator('.reading-title')).toHaveText(q.passage.title)
    if (i % 3 === 0) {
      await expect(card.locator('.reading-text').first()).toHaveText(q.passage.text)
      await expect(page.locator('.q-timer')).toContainText('paused')
      await expect(card.locator('.option')).toHaveCount(0)
      if (!i) {
        await card.locator('.reading-larger').tap()
        await expect(card.locator('.reading-text').first()).toHaveCSS('font-size', '21px')
      }
      await toggle.tap()
    }
    await expect(card.locator('.option')).toHaveCount(4)
    if (i === 1) {
      await toggle.press('Enter')
      await expect(page.locator('.q-timer')).toContainText('paused')
      await toggle.press('Enter')
    }
    await expect(card.locator('mark')).toHaveCount(0)
    const index = byId.get(q.id).answer_index
    await card.locator('.option').nth(i ? index : (index + 1) % 4).tap()
    await expect(card.locator('.reading-evidence mark')).toHaveText(evidence.get(q.id))
    await toggle.tap()
    await expect(card.locator('.reading-text mark').first()).toHaveText(evidence.get(q.id))
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.locator('.next-btn').click()
  }
  await expect(page.locator('.perfect-run-result')).toContainText('11/12')
  await page.locator('.mistake-revision-toggle').click()
  const revision = page.locator('.revision-item')
  await revision.locator('.reading-toggle-text').click()
  await expect(revision.locator('.reading-text')).toHaveText(pack[0].passage.text)
  await expect(revision.locator('mark')).toHaveCount(0)
  const key = byId.get(pack[0].id).answer_index
  await revision.getByText(pack[0].options[key], { exact: true }).click()
  await expect(page.locator('.revision-accuracy')).toContainText('100%')
  await expect(revision.locator('.reading-text mark')).toHaveText(evidence.get(pack[0].id))
  const notebook = async () => (await ctx.request.get(base + '/quiz/learning?class_level=' + levels[0] + '&reading_passages=true')).json()
  const before = await notebook()
  assert.equal(before.mistakes.length, 1)
  await page.goto(base + '/learning')
  await page.getByRole('button', { name: 'Notebook', exact: true }).click()
  await page.locator('.learn-entry').filter({ hasText: pack[0].question }).click()
  const dialog = page.locator('.learn-dialog')
  await dialog.locator('.reading-toggle-text').click()
  await expect(dialog.locator('.reading-text')).toHaveText(pack[0].passage.text)
  await dialog.locator('.learn-choices button').nth(key).click()
  await expect(dialog.locator('.reading-text mark')).toHaveText(evidence.get(pack[0].id))
  assert.deepEqual(await notebook(), before)
  assert.deepEqual(errors, [])
  await ctx.close()
  console.log('PASS', expected / 3, 'passages,', expected, 'answers, retries, 320px reading, Perfect Run, revision and notebook')
}
