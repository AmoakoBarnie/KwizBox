// Use a local dev/preview instance. API responses are mocked; no production mutations.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { questionPoints } from '../src/quizRules.js'

const base = process.argv[2] || 'http://127.0.0.1:5174'
const browser = await chromium.launch({ args: ['--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 412, height: 915 } })
const questions = [1, 2].map(id => ({ id, subject: 'Mathematics', difficulty: 'Easy', question: 'Question ' + id, options: ['A', 'B', 'C', 'D'] }))
let checks = 0
let submitted
try {
  await page.route('**/auth/me', route => route.fulfill({ status: 401, json: { detail: 'Not authenticated' } }))
  await page.route('**/quiz/pack', route => route.fulfill({ json: questions }))
  await page.route('**/quiz/check', async route => {
    checks += 1
    if (checks === 1) return route.fulfill({ status: 503, json: { detail: 'Temporary failure' } })
    if (checks === 2) await new Promise(resolve => setTimeout(resolve, 2200))
    return route.fulfill({ json: { is_correct: true, correct_index: 0, explanation: 'Correct.' } })
  })
  await page.route('**/quiz/submit', route => {
    submitted = route.request().postDataJSON()
    const feedback = submitted.answers.map((a, i) => ({ ...a, question: questions[i].question, options: questions[i].options, correct_index: 0, is_correct: true, points: questionPoints('Easy', a.seconds_taken, i + 1) }))
    return route.fulfill({ json: { session_id: 0, total: 2, correct: 2, accuracy: 1, score: feedback.reduce((n, f) => n + f.points, 0), streak: 2, best_streak: 2, feedback } })
  })
  await page.goto(base + '/quiz?class_level=B4&subject=Mathematics')
  await page.locator('button.option').first().click()
  await page.getByRole('button', { name: 'Retry answer check' }).waitFor()
  assert.equal(await page.locator('.qcount').innerText(), '1/2')
  assert.equal(await page.locator('.next-btn').count(), 0)
  const frozenTimer = await page.locator('.q-timer').innerText()
  await page.waitForTimeout(1200)
  assert.equal(await page.locator('.q-timer').innerText(), frozenTimer)
  await page.getByRole('button', { name: 'Retry answer check' }).click()
  await page.locator('.next-btn').waitFor()
  assert.equal(await page.locator('.q-timer').innerText(), frozenTimer)
  await page.locator('.next-btn').click()
  await page.waitForFunction(() => document.querySelector('.qcount')?.textContent === '2/2')
  await page.locator('button.option').first().click()
  await page.locator('.next-btn').click()
  await page.waitForURL('**/summary')
  assert.equal(checks, 3)
  assert.deepEqual(submitted.question_ids, [1, 2])
  assert.deepEqual(submitted.answers.map(a => a.question_id), [1, 2])
  const recorded = submitted.answers[0].seconds_taken
  if (recorded !== null) assert.equal(Math.floor(recorded), Number(frozenTimer.match(/\d+/)[0]))
  await page.route('**/curriculum/topics', route => route.fulfill({ json: { Mathematics: { B4: { Geometry: ['Angles'], Numbers: ['Addition', 'Fractions'] } } } }))
  await page.goto(base + '/choose-quiz?class_level=B4&subject=Mathematics&topic=Numbers&sub_topic=Fractions')
  await page.locator('.start-btn:enabled').waitFor()
  assert.equal(await page.locator('.section-row-value').nth(2).innerText().then(s => s.replace(/[▴▾]/g, '').trim()), 'Numbers')
  assert.equal(await page.locator('.section-row-value').nth(3).innerText().then(s => s.replace(/[▴▾]/g, '').trim()), 'Fractions')
  console.log('PASS gameplay network retry, frozen time, complete submission, deep-link selection')
} finally {
  await browser.close()
}
