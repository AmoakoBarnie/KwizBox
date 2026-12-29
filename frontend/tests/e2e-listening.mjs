// Run against an isolated Rust server and a disposable reviewed database.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect } from '@playwright/test'
import { withReviewedBatch } from './reviewed-server.mjs'

await withReviewedBatch('2026-12-28-listening-120', async ({ repo, browser, base, byId }) => {
  const clips = JSON.parse(await readFile(join(repo, 'backend-rust/src/reviewed_listening.json'), 'utf8'))
  const audio = new Map(clips.flatMap(({ ids, url, category, transcript }) =>
    ids.map(id => [id, { url, category, transcript }])))
  assert.equal(clips.length, 60)
  assert.equal(new Set(clips.map(c => c.url)).size, 60)
  assert.equal(audio.size, 120)
  const ctx = await browser.newContext({ viewport: { width: 320, height: 760 }, reducedMotion: 'reduce', hasTouch: true })
  const post = (path, data) => ctx.request.post(base + path, { headers: { Origin: base }, data })
  const seen = new Set()
  function answer(id) {
    const row = byId.get(id)
    return row['option_' + 'abcd'[row.answer_index]]
  }
  for (const class_level of ['B4', 'B5', 'B6']) {
    const config = { subject: 'English', class_level, practice_catalogue: true, listening: true, count: 20 }
    const exclude_ids = []
    for (let round = 0; round < 2; round++) {
      const issued = await post('/quiz/pack', { ...config, exclude_ids })
      assert.equal(issued.status(), 200)
      const pack = await issued.json()
      assert.equal(pack.length, 20)
      assert.equal(new Set(pack.map(q => q.audio.url)).size, 20)
      const answers = pack.map(q => {
        const { url, category } = audio.get(q.id)
        assert.deepEqual(q.audio, { url, category })
        assert(!seen.has(q.id))
        seen.add(q.id)
        exclude_ids.push(q.id)
        assert.equal(q.class_level, class_level)
        assert.equal(q.question, byId.get(q.id).question)
        assert.equal(q.options.length, q.question_type === 'dictation' ? 0 : 4)
        for (const key of ['answer_index', 'explanation', 'correct_index', 'review_options', 'transcript']) {
          assert(!(key in q))
        }
        return q.question_type === 'dictation'
          ? { question_id: q.id, selected_index: -1, answer_text: answer(q.id).toUpperCase() }
          : { question_id: q.id, selected_index: byId.get(q.id).answer_index }
      })
      const payload = { ...config, answers, attempt_id: issued.headers()['x-quiz-attempt-id'], question_ids: pack.map(q => q.id) }
      const saved = await (await post('/quiz/submit', payload)).json()
      assert.equal(saved.correct, 20)
      assert.deepEqual(await (await post('/quiz/submit', payload)).json(), saved)
      assert.equal(saved.feedback.length, 20)
      for (const item of saved.feedback) {
        assert.deepEqual(item.audio, audio.get(item.question_id))
        assert.equal(item.explanation, byId.get(item.question_id).explanation)
        assert.equal(item.options[item.correct_index], answer(item.question_id))
      }
    }
  }
  assert.equal(seen.size, 120)
  assert.equal((await post('/auth/guest', { nickname: 'Listening learner', class_level: 'B5' })).status(), 200)
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  const choose = base + '/choose-quiz?class_level=B5&subject=English'
  await page.goto(choose)
  const reading = page.locator('.reading-toggle input')
  const listening = page.locator('.listening-toggle input')
  await listening.check()
  // This fixture installs only the listening batch.
  await expect(reading).toHaveCount(0)
  const setup = page.locator('.listening-setup')
  await setup.locator('button').press('Enter')
  await expect(setup.getByRole('status')).toContainText('beep')
  await page.locator('.perfect-run-toggle input').check()
  async function start() {
    const pending = page.waitForResponse(r => r.url() === base + '/quiz/pack')
    await page.locator('.start-btn').click()
    const pack = await (await pending).json()
    assert.equal(pack.length, 12)
    return pack
  }
  const pack = await start()
  const card = page.locator('.question-card')
  const player = card.locator('.listening-player').first()
  const play = player.locator('.listening-play')
  const media = player.locator('audio')
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
  const transcript = panel => panel.locator('.listening-transcript p')
  async function retry(panel, q) {
    await expect(transcript(panel)).toHaveCount(0)
    if (q.question_type === 'dictation') {
      await panel.locator('.blank-answer input').fill(answer(q.id))
      await panel.locator('.blank-answer button').click()
    } else {
      await panel.getByText(answer(q.id), { exact: true }).click()
    }
    await expect(transcript(panel)).toHaveText(audio.get(q.id).transcript)
  }

  for (const [i, q] of pack.entries()) {
    await expect(page.locator('.qcount')).toHaveText((i + 1) + '/12')
    await expect(page.locator('.q-timer')).toHaveText('Untimed')
    await expect(media).toHaveAttribute('src', q.audio.url)
    await expect(media).toHaveAttribute('preload', 'none')
    await expect(transcript(card)).toHaveCount(0)
    if (!i) {
      await page.route(base + q.audio.url, route => route.fulfill({ status: 404 }))
      await play.tap()
      await expect(player.getByRole('alert')).toContainText('unavailable')
      await page.unroute(base + q.audio.url)
      await player.locator('select').selectOption('0.75')
      await play.press('Enter')
      await expect.poll(() => media.evaluate(a => a.currentTime)).toBeGreaterThan(0)
      await expect(media).toHaveJSProperty('playbackRate', 0.75)
      await play.press('Space')
      await expect(media).toHaveJSProperty('paused', true)
      await player.locator('select').selectOption('1.25')
      await player.getByRole('slider').press('ArrowRight')
      await player.getByRole('button', { name: 'Replay from start' }).tap()
      await expect(media).toHaveJSProperty('paused', false)
      await expect(media).toHaveJSProperty('playbackRate', 1.25)
      await play.tap()
    }
    if (q.question_type === 'dictation') {
      const input = card.locator('.blank-answer input')
      await input.fill(i ? answer(q.id) : 'wrong answer')
      await input.press('Enter')
    } else {
      const correct = byId.get(q.id).answer_index
      await card.locator('.option').nth(i ? correct : (correct + 1) % 4).tap()
    }
    await expect(card.locator('.feedback-line')).toHaveClass(i ? /correct/ : /wrong/)
    await expect(transcript(player)).toHaveText(audio.get(q.id).transcript)
    if (i === 2) {
      const recall = card.locator('.recall')
      await recall.locator('summary').click()
      await retry(recall, pack[0])
      await expect(recall).toContainText('You remembered it!')
    }
    assert.ok(await fits())
    await page.locator('.next-btn').click()
  }
  await expect(page.locator('.perfect-run-result')).toContainText('11/12')
  await expect(page.locator('.review .listening-transcript')).toHaveCount(12)
  await page.locator('.mistake-revision-toggle').click()
  await retry(page.locator('.revision-item'), pack[0])
  await expect(page.locator('.revision-accuracy')).toContainText('100%')
  const notebook = async () => (await ctx.request.get(base + '/quiz/learning?class_level=B5&listening=true')).json()
  const before = await notebook()
  assert.equal(before.mistakes.length, 1)
  await page.goto(base + '/learning')
  await page.getByRole('button', { name: 'Notebook', exact: true }).click()
  await page.locator('.learn-entry').filter({ hasText: pack[0].question }).click()
  await retry(page.locator('.learn-dialog'), pack[0])
  assert.deepEqual(await notebook(), before)

  // Exercise dictation even when random selection did not include it this time.
  const b5 = [...audio.keys()].filter(id => byId.get(id).class_level === 'B5')
  const dictation = b5.find(id => byId.get(id).question_type === 'dictation')
  await page.route(base + '/quiz/pack', route => route.continue({
    postData: JSON.stringify({ ...route.request().postDataJSON(), count: 1, exclude_ids: b5.filter(id => id !== dictation) }),
  }))
  await page.goto(base + '/quiz?class_level=B5&subject=English&listening=true')
  const field = card.locator('.blank-answer input')
  await field.fill('123')
  await expect(card.locator('.blank-answer button')).toBeDisabled()
  await field.fill(answer(dictation).toUpperCase().replaceAll(' ', '  '))
  await field.press('Enter')
  await expect(card.locator('.feedback-line')).toHaveClass(/correct/)
  await page.unroute(base + '/quiz/pack')

  await page.goto(choose + '&listening=true')
  await setup.locator('input').check()
  const assisted = await start()
  assert.ok(assisted.every(q => q.question_type === 'listening' && q.audio.transcript === audio.get(q.id).transcript))
  await expect(transcript(player)).toHaveText(assisted[0].audio.transcript)
  assert.ok(await fits())

  // Chromium decodes each complete deployed asset, independent of the quiz order.
  const decoded = await page.evaluate(async urls => {
    const context = new AudioContext()
    try {
      const results = []
      for (const url of urls) {
        const response = await fetch(url)
        if (!response.ok || !response.headers.get('content-type')?.startsWith('audio/mpeg')) throw Error(url)
        const buffer = await context.decodeAudioData(await response.arrayBuffer())
        const audible = buffer.getChannelData(0).some(sample => Math.abs(sample) > 0.01)
        if (!audible || buffer.duration <= 0) throw Error(url)
        results.push(url)
      }
      return results
    } finally {
      await context.close()
    }
  }, clips.map(c => c.url))
  assert.equal(decoded.length, 60)
  assert.deepEqual(errors, [])
  await ctx.close()
  console.log('PASS 120 listening answers, 60 browser decodes, controls, retry, transcripts, dictation, Perfect Run, recall, revision and notebook')
})
