// Local-only learner, questions and account. No graded requests are allowed.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { expect } from '@playwright/test'

const base = new URL(process.argv[2] || 'http://127.0.0.1:5174')
if (!['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname)) throw new Error('Loopback required')
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
  args: ['--no-sandbox'],
})
const focus = { class_level: 'B4', subject: 'Mathematics', topic: 'Number' }
const sample = {
  ...focus, question_type: 'mcq', question: 'What is 6 × 7?', options: ['13', '42', '36', '49'],
  id: 1, difficulty: 'Medium', answer_index: 1, explanation: 'Six groups of seven make 42.',
}
const pack = [sample,
  { ...sample, id: 2, difficulty: 'Hard', question: 'What is 36 ÷ 4?', options: ['7', '9', '6', '12'], explanation: 'Four nines make 36.' },
  { ...sample, id: 3, difficulty: 'Easy', question: 'What is 3 × 4?', options: ['7', '12', '11', '9'], explanation: 'Three fours make 12.' },
]
const mistakes = [
  { ...sample, id: 4, subject: 'English', topic: 'Reading', question_type: 'reading', question: 'Who won?',
    options: ['Ato', 'Mina', 'Edem', 'Sena'], passage: { id: 'story', position: 1, title: 'A race', text: 'Mina won the race.' } },
  { ...sample, id: 5, subject: 'English', topic: 'Listening practice', question_type: 'dictation',
    question: 'Type the last word.', options: ['run', 'walk'], audio: {
      category: 'Dictation', url: '/listening/u6-01.mp3', transcript: 'I like to walk.',
    } },
  { ...sample, id: 6, topic: 'Patterns', question_type: 'multi_select', question: 'Which numbers are even?',
    options: ['2', '7', '4', '3'], required_count: 2 },
  { ...sample, id: 7, topic: 'Sharing', question_type: 'calculation', question: 'What is 24 ÷ 4?',
    options: ['4', '6'], calculation: { unit: '', format: 'number', hints: ['Share the total.', 'Multiply back to check.'] } },
  { ...sample, id: 8, topic: 'Equations', question: 'Solve for x: 2x + 5 = 35.',
    options: ['x = 20', 'x = 15', 'x = 12', 'x = 30'] },
].map(question => ({
  question, selected_index: 0, correct_index: 1, missed_at: 1000,
  correct_indices: question.required_count ? [0, 2] : undefined,
  explanation: 'Example review ' + question.id, evidence: question.passage ? 'Mina won' : undefined,
}))

try {
  const page = await browser.newPage({ viewport: { width: 320, height: 640 }, reducedMotion: 'reduce' })
  const errors = []
  const requests = []
  let reviewed = true
  const longer = Array.from({ length: 12 }, (_, i) => ({
    ...sample, id: 80 + i, topic: i % 2 ? 'Number' : 'Counting',
    question: 'What is ' + (40 - i) + ' + ' + (2 + i) + '?',
    explanation: 'Keep the total the same by moving one unit from one part to the other.',
  }))
  page.on('pageerror', error => { errors.push(error.message); console.error(error.message) })
  await page.addInitScript(() => localStorage.setItem('stem_mute', '1'))
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== base.origin) return route.abort()
    if (url.pathname === '/auth/me') return route.fulfill({ json: {
      id: 42, nickname: 'Test learner', class_level: 'B4', is_guest: true,
    } })
    if (url.pathname === '/quiz/learning') return route.fulfill({ json: {
      learner_id: 42, reviewed, class_level: 'B4', today: new Date().toISOString().slice(0, 10),
      subjects: [], mistakes, topics: [{ ...focus, today: 0, today_correct: 0, correct: 0, questions_answered: 0 }],
    } })
    if (url.pathname === '/quiz/offline-pack') {
      requests.push(route.request().postDataJSON())
      const body = requests.at(-1)
      return route.fulfill({ json: body.topic ? pack : longer.slice(0, body.count) })
    }
    if (url.pathname.startsWith('/quiz/')) {
      errors.push(url.pathname)
      return route.abort()
    }
    return route.continue()
  })
  const button = name => page.getByRole('button', { name, exact: true })
  const dialog = page.locator('.learn-dialog')
  const option = i => dialog.locator('.learn-choices button').nth(i)
  await page.goto(base.origin + '/learning')
  await button('Try it ›').click()
  await button('Ask AI Tutor for a hint').click()
  const clues = dialog.locator('.tutor-hints .learn-clue')
  await expect(clues).toHaveCount(1)
  await expect(clues.first()).toContainText('6 rows of 7')
  await expect(clues.first()).not.toContainText('35')
  const part = dialog.getByLabel(/Try a step/)
  const feedback = dialog.locator('.tutor-step [role=status]')
  await expect(button('Check step')).toBeDisabled()
  await part.fill('12')
  await part.press('Enter')
  await expect(feedback).toContainText('5 groups of 7')
  await expect(dialog.locator('.tutor-hints')).not.toContainText('35')
  await part.fill('3a')
  await expect(feedback).toBeEmpty()
  await button('Check step').click()
  await expect(feedback).toContainText('digits only')
  await part.fill('35')
  await button('Check step').click()
  await expect(feedback).toContainText('one more 7')
  await expect(dialog.locator('.tutor-hints')).not.toContainText('42')
  await expect(option(0)).toBeEnabled()
  assert.equal(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth), true)
  await button('One more hint').click()
  await expect(part).toHaveCount(0)
  await expect(clues.nth(1)).toContainText('5 × 7 = 35')
  for (const hint of await clues.allTextContents()) assert.doesNotMatch(hint, /42/)
  assert.equal(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth), true)
  await expect(dialog.locator('.learn-clue')).toHaveCount(2)
  await option(0).click()
  await expect(dialog).toContainText('the sum')
  await expect(dialog).not.toContainText(sample.explanation)
  await expect(dialog.locator('[data-answer=right]')).toHaveCount(0)
  await button('Try again').click()
  await expect(option(0)).toBeDisabled()
  await option(1).click()
  await expect(dialog).toContainText('35 + 7 = 42')
  await expect(dialog).toContainText(sample.explanation)
  await button('Follow-up question ›').click()
  await expect(dialog.locator('h3')).toHaveText(pack[2].question)
  await expect(dialog.locator('.learn-clue')).toHaveCount(0)
  await button('Ask AI Tutor for a hint').click()
  await expect(part).toHaveValue('')
  await button('One more hint').click()
  await option(0).click()
  await expect(dialog.locator('.tutor-retry')).toContainText('1 × 4')
  await expect(dialog.locator('.tutor-retry')).not.toContainText('35')
  await button('Show solution').click()
  await expect(dialog).toContainText(pack[2].explanation)
  await button('Try this again').click()
  await expect(option(0)).toBeEnabled()
  await expect(dialog).not.toContainText(pack[2].explanation)
  await page.keyboard.press('Escape')

  await button('6 questions').click()
  await button('Try it ›').click()
  await expect(dialog).toContainText('Question 1 of 3')
  await expect(dialog).toContainText('3 available questions')
  await button('Close').click()
  await button('Journey').click()
  await button('12 questions').click()
  await page.getByLabel('Use any topic in this subject').check()
  await button('AI Tutor').click()
  const seen = new Set()
  for (let i = 1; i <= 12; ++i) {
    await expect(dialog).toContainText('Question ' + i + ' of 12')
    const prompt = await dialog.locator('h3').innerText()
    assert.ok(!seen.has(prompt))
    seen.add(prompt)
    assert.equal(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth), true)
    await expect(dialog).not.toContainText(longer[0].explanation)
    if (i === 1) {
      await option(0).click()
      const retry = dialog.locator('.tutor-retry')
      await expect(retry).toContainText('two jumps')
      await expect(retry).toContainText('Move right')
      await expect(retry).not.toContainText('42')
      await button('Try again').click()
      await retry.locator('summary').click()
      await expect(retry).toContainText('Move right')
    }
    await option(1).click()
    if (i < 12) await button('Follow-up question ›').click()
  }
  await expect(dialog).toContainText(longer[0].explanation)
  await expect(button('Follow-up question ›')).toHaveCount(0)
  await button('Close').click()

  await button('Notebook').click()
  const entry = i => page.locator('.learn-entry').nth(i)
  await entry(0).click()
  await dialog.locator('.reading-toggle-text').click()
  await option(0).click()
  await expect(dialog.locator('mark')).toHaveCount(0)
  await button('Try again').click()
  await option(1).click()
  await expect(dialog.locator('mark')).toHaveText('Mina won')
  await button('Close').click()

  await entry(1).click()
  const input = dialog.locator('.blank-answer input')
  await input.fill('run')
  await button('Check answer').click()
  await expect(dialog.locator('.listening-transcript')).toHaveCount(0)
  await button('Try again').click()
  await expect(input).toHaveValue('run')
  await input.fill('walk')
  await button('Check answer').click()
  await expect(dialog).toContainText('I like to walk.')
  await button('Close').click()

  await entry(2).click()
  const pick = i => dialog.locator('.multi-choice').nth(i)
  await pick(0).click()
  await pick(1).click()
  await button('Submit answer').click()
  await expect(dialog).toContainText('1 of your 2')
  await expect(dialog.locator('[data-verdict]')).toHaveCount(0)
  await button('Try again').click()
  await expect(pick(0)).toHaveAttribute('aria-pressed', 'true')
  await pick(1).click()
  await pick(2).click()
  await button('Submit answer').click()
  await expect(dialog).toContainText('You got it!')
  await button('Close').click()

  await entry(3).click()
  await button('Working space').click()
  const notes = page.getByLabel('Working notes')
  await notes.fill('First step')
  await dialog.locator('.calc-answer input').fill('4')
  await dialog.locator('.calc-submit').click()
  await expect(dialog.locator('.calc-steps')).toHaveCount(0)
  await button('Try again').click()
  await expect(notes).toHaveValue('First step')
  await dialog.locator('.calc-answer input').fill('5')
  await dialog.locator('.calc-submit').click()
  await expect(dialog.locator('.calc-steps')).toContainText('Example review 7')
  await button('Close').click()

  await entry(4).click()
  await button('Ask AI Tutor for a hint').click()
  await part.fill('40')
  await button('Check step').click()
  await expect(feedback).toContainText('Subtract 5')
  await part.fill('30')
  await part.press('Enter')
  await expect(feedback).toContainText('2x = 30')
  await option(0).click()
  await expect(part).toHaveCount(0)
  await expect(dialog).toContainText('10 above 35')
  await expect(dialog).not.toContainText('Example review 8')
  await button('Try again').click()
  await expect(dialog).toContainText('10 above 35')
  await option(1).click()
  await expect(dialog).toContainText('2 × (15) + 5 = 35')
  await button('Close').click()

  reviewed = false
  await page.reload()
  await entry(0).click()
  await expect(dialog).not.toContainText('AI Tutor')
  await option(0).click()
  await expect(dialog).toContainText('Example review 4')
  await expect(dialog).not.toContainText('Follow-up question')
  assert.deepEqual(requests, [
    { ...focus, count: 3, daily: false, practice_catalogue: true },
    { ...focus, count: 6, daily: false, practice_catalogue: true },
    { class_level: 'B4', subject: 'Mathematics', count: 12, daily: false, practice_catalogue: true },
  ])
  assert.deepEqual(errors, [])
  console.log('PASS tutor hints, retry, worked steps, follow-up, notebook formats, review gate and no scoring')
} finally {
  await browser.close()
}
