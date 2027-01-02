// Run only against a disposable local Vite instance. Every API is a fixture;
// unexpected API traffic and external requests never reach a real backend.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { expect } from '@playwright/test'

const base = process.argv[2] || 'http://127.0.0.1:5174'
const origin = new URL(base)
if (!['http:', 'https:'].includes(origin.protocol)
    || !['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname)) {
  throw new Error('Gameplay regression tests require a disposable loopback origin')
}
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
  args: ['--no-sandbox'],
})
const questions = [1, 2].map(id => ({ id, subject: 'Mathematics', difficulty: 'Easy',
  question: `Question ${id}`, options: ['A', 'B', 'C', 'D'] }))
const curriculum = { Mathematics: { B4: { Geometry: ['Angles'], Numbers: ['Addition', 'Fractions'] } } }
let passed = 0

async function fixture() {
  const context = await browser.newContext({ viewport: { width: 412, height: 915 }, reducedMotion: 'reduce' })
  await context.addInitScript(() => {
    localStorage.setItem('stem_mute', '1')
    localStorage.setItem('kwiz_mascot_style', '2d')
    // Control elapsed gameplay time without replacing browser/React timers.
    window.__auditNow = 1700000000000
    Date.now = () => window.__auditNow
  })
  const unexpected = []
  await context.route('**/*', route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin !== origin.origin) return route.abort()
    if (['fetch', 'xhr'].includes(request.resourceType())
        && /^\/(auth|quiz|curriculum)(\/|$)/.test(url.pathname)) {
      unexpected.push(`${request.method()} ${url.pathname}`)
      return route.fulfill({ status: 501, json: { detail: 'Unmocked test API request' } })
    }
    return route.continue()
  })
  await context.route('**/auth/me', route => route.fulfill({ status: 401, json: { detail: 'Not authenticated' } }))
  await context.route(/\/curriculum\/topics(?:\?.*)?$/, route => route.fulfill({ json: {
    topics: curriculum,
    sizes: { Mathematics: { total: 18, topics: { Geometry: { total: 4, sub_topics: { Angles: 4 } },
      Numbers: { total: 14, sub_topics: { Addition: 12, Fractions: 2 } } } } },
  } }))
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  return { context, page, errors, unexpected }
}

async function advance(page, milliseconds) {
  await page.evaluate(ms => { window.__auditNow += ms }, milliseconds)
}

function assertClean(f) {
  assert.deepEqual(f.errors, [], 'No uncaught page errors')
  assert.deepEqual(f.unexpected, [], 'Every API request must have an isolated fixture')
}

async function run(name, fn) {
  await fn()
  passed++
  console.log(`PASS ${name}`)
}

async function selectQuiz(page, daily) {
  await page.getByRole('button', { name: daily ? 'Daily Challenge' : 'Free Play', exact: true }).click()
  await page.locator('.section-row-btn').nth(0).click()
  await page.getByRole('button', { name: 'BS4', exact: true }).click()
  await page.locator('.section-row-btn').nth(1).click()
  await page.getByRole('button', { name: 'Mathematics', exact: true }).click()
  await expect(page.locator('.start-btn')).toBeEnabled()
  await expect(page.getByRole('heading', { name: daily ? 'Daily Challenge' : 'Free Play', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Live Duel' })).toHaveCount(0)
  await expect(page.locator('.offline-practice-card')).toHaveCount(0)
  await page.locator('.start-btn').click()
  await expect(page.locator('.qcount')).toHaveText('1/2')
}

function registeredLearner(points, correct) {
  return { id: 42, nickname: 'Progress learner', class_level: 'B4', is_guest: false,
    lifetime_score: points, total_questions: correct, total_correct: correct,
    current_streak: 1, longest_streak: 1,
    progress: {
      overall: { lifetime_score: points, questions_answered: correct, correct,
        accuracy: 1, current_streak: 1, longest_streak: 1 },
      subjects: [{ class_level: 'B4', subject: 'Mathematics', correct,
        questions_answered: correct, accuracy: 1, topics: [] }],
      activity: [], topics_mastered: 0,
    },
  }
}

async function pendingProgressFixture() {
  const f = await fixture()
  const server = { submits: 0, held: null, latestUser: registeredLearner(490, 19) }
  await f.context.route('**/auth/me', route => {
    // Only the quiz-triggered refresh is held. Later Profile refreshes can
    // finish first, exposing a real same-session response-order race.
    if (server.submits && !server.held) { server.held = route; return }
    return route.fulfill({ json: server.latestUser })
  })
  await f.context.route('**/quiz/leaderboard**', route => route.fulfill({ json: [] }))
  await f.context.route('**/quiz/pack', route => route.fulfill({
    headers: { 'X-Quiz-Player': '42', 'X-Quiz-Attempt-Id': 'pending-progress-attempt' }, json: [questions[0]],
  }))
  await f.context.route('**/quiz/check', route => route.fulfill({
    json: { is_correct: true, correct_index: 0, explanation: 'Correct.' },
  }))
  await f.context.route('**/quiz/submit', route => {
    server.submits++
    return route.fulfill({ json: { session_id: 88, total: 1, correct: 1,
      accuracy: 1, score: 15, best_streak: 1, lifetime_score: 505,
      feedback: [{ question_id: 1, question: questions[0].question,
        options: questions[0].options, selected_index: 0, correct_index: 0,
        is_correct: true, points: 15 }],
    } })
  })
  return { ...f, server }
}

async function finishPendingProgressQuiz(f) {
  await f.page.goto(`${base}/quiz?class_level=B4&subject=Mathematics`)
  await expect(f.page.locator('.qcount')).toHaveText('1/1')
  await advance(f.page, 5000)
  await f.page.locator('button.option').first().click()
  await f.page.locator('.next-btn').click()
  await expect.poll(() => Boolean(f.server.held)).toBe(true)
  await expect(f.page).toHaveURL(/\/summary$/)
  await expect(f.page.locator('.big-score')).toContainText('15')
  assert.equal(f.server.submits, 1)
  assert.equal(await f.page.evaluate(() => JSON.parse(localStorage.getItem('kwizbox_last_result')).session_id), 88)
}

try {
  await run('About and all policies share the configured public contact', async () => {
    const f = await fixture()
    try {
      for (const path of ['/about', '/privacy-policy', '/cookie-policy', '/terms-and-conditions']) {
        await f.page.goto(base + path)
        const link = f.page.locator('a[href^="mailto:"]')
        await expect(link).toHaveCount(1)
        await expect(link).toBeVisible()
        await expect(link).toHaveText('help+qa@example.org')
        await expect(link).toHaveAttribute('href', 'mailto:help+qa@example.org')
      }
      assertClean(f)
    } finally { await f.context.close() }
  })

  await run('Perfect Run revision is local, resets on refresh and leaves the original score intact', async () => {
    const f = await fixture()
    const { page, context } = f
    try {
      const pack = Array.from({ length: 12 }, (_, i) => ({
        ...questions[0], id: i + 1, question: 'Question ' + (i + 1),
        image_url: i === 0 ? '/media/questions/test.svg' : null,
      }))
      const requests = []
      const packs = []
      let size = 12
      await context.route('**/media/questions/test.svg', route => route.fulfill({
        contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"/>',
      }))
      await context.route('**/quiz/pack', route => {
        const body = route.request().postDataJSON()
        requests.push(body)
        packs.push(body)
        return route.fulfill({
          headers: { 'X-Quiz-Player': 'anonymous', 'X-Quiz-Attempt-Id': 'goal-test-' + packs.length }, json: pack.slice(0, size),
        })
      })
      await context.route('**/quiz/check', route => {
        const body = route.request().postDataJSON()
        requests.push(body)
        return route.fulfill({ json: { is_correct: body.selected_index === 0, correct_index: 0 } })
      })
      await context.route('**/quiz/submit', route => {
        const body = route.request().postDataJSON()
        requests.push(body)
        const feedback = body.answers.map(({ question_id, selected_index }, i) => ({
          question_id, selected_index, correct_index: 0, is_correct: selected_index === 0,
          question: pack[i].question, options: pack[i].options, explanation: 'A is correct.',
        }))
        const correct = feedback.filter(answer => answer.is_correct).length
        return route.fulfill({ json: { total: size, correct, accuracy: correct / size, score: correct * 10, feedback } })
      })
      const selection = { class_level: 'B4', subject: 'Mathematics', topic: 'Numbers', sub_topic: 'Addition' }
      await page.goto(base + '/choose-quiz?' + new URLSearchParams(selection))
      await page.locator('.perfect-run-toggle input').check()
      await page.locator('.start-btn').click()
      for (let i = 0; i < 12; i++) {
        await expect(page.locator('.qcount')).toHaveText((i + 1) + '/12')
        await page.locator('button.option').nth(i < 2 ? 1 : 0).click()
        await expect(page.locator('.perfect-run-head span')).toHaveText(Math.max(0, i - 1) + '/12 correct')
        await page.locator('.next-btn').click()
      }
      await expect(page.locator('.big-score')).toContainText('100')
      await expect(page.locator('.perfect-run-result')).toContainText('10/12 correct')
      assert.equal(requests.filter(body => body.answers).length, 1)
      const before = requests.length
      const toggle = page.locator('.mistake-revision-toggle')
      await toggle.click()
      const items = page.locator('.revision-item')
      await expect(items).toHaveCount(2)
      await expect(items.first().locator('img')).toHaveAttribute('src', '/media/questions/test.svg')
      const choose = (index, text) => items.nth(index).locator('.revision-option span:nth-child(2)').filter({ hasText: text }).click()
      await choose(0, /^A$/)
      await expect(page.locator('.revision-accuracy')).toContainText('1/1 correct (100%)')
      await choose(1, /^B$/)
      await expect(page.locator('.revision-accuracy')).toContainText('1/2 correct (50%)')
      await expect(page.locator('.revision-option:enabled')).toHaveCount(0)
      await expect(page.locator('.big-score')).toContainText('100')
      assert.equal(requests.length, before)
      await page.reload()
      await expect(page.locator('.big-score')).toContainText('100')
      await expect(toggle).toHaveCount(0)

      // Start a new attempt through the same selection, this time with a short pack.
      size = 5
      await page.getByRole('button', { name: 'Try Perfect Run Again', exact: true }).click()
      await expect(page.locator('.perfect-run-banner')).toContainText('Practice round')
      assert.deepEqual(Object.fromEntries(new URL(page.url()).searchParams), { ...selection, perfect_run: 'true' })
      for (const [field, value] of Object.entries(selection)) assert.equal(packs.at(-1)[field], value)
      assert.equal('exclude_ids' in packs.at(-1), false)
      for (let i = 1; i <= size; i++) {
        await expect(page.locator('.qcount')).toHaveText(i + '/5')
        await page.locator('button.option').first().click()
        await page.locator('.next-btn').click()
      }
      await expect(page.locator('.summary-heading')).toHaveText('Perfect practice score!')
      await expect(page.locator('.perfect-run-result')).toContainText('5/5 correct in practice')
      await expect(toggle).toHaveCount(0)
      const submissions = requests.filter(body => body.answers)
      assert.equal(submissions.length, 2)
      assert.notEqual(submissions[0].attempt_id, submissions[1].attempt_id)
      assert.ok(requests.every(body => !('perfect_run' in body)))
      await page.getByRole('button', { name: 'Change selection', exact: true }).click()
      await expect(page.locator('.perfect-run-toggle input')).toBeChecked()
      await expect(page.locator('.start-btn')).toBeEnabled()
      assertClean(f)
    } finally { await context.close() }
  })

  const f = await fixture()
  try {
    const { page, context } = f
    const packs = []
    const checks = []
    const submissions = []
    await context.route('**/quiz/pack', route => {
      const body = route.request().postDataJSON()
      const attemptId = `local-${body.daily ? 'daily' : 'free'}-${packs.length + 1}`
      packs.push({ body, attemptId })
      return route.fulfill({ headers: { 'X-Quiz-Player': 'anonymous', 'X-Quiz-Attempt-Id': attemptId }, json: questions })
    })
    await context.route('**/quiz/check', async route => {
      checks.push(route.request().postDataJSON())
      if (checks.length === 1) return route.fulfill({ status: 503, json: { detail: 'Temporary check failure' } })
      if (checks.length === 2) await new Promise(resolve => setTimeout(resolve, 1200))
      return route.fulfill({ json: { is_correct: true, correct_index: 0, explanation: 'Correct.' } })
    })
    await context.route('**/quiz/submit', route => {
      const wire = route.request().postData()
      submissions.push({ wire, body: JSON.parse(wire) })
      if (submissions.length === 1) return route.fulfill({ status: 503, json: { detail: 'Temporary save failure' } })
      // Independent documented vectors: Easy at 5 seconds earns 15, then
      // half-even rounding of 15 * 1.1 earns 16. Never call app scoring here.
      const feedback = [15, 16].map((points, i) => ({
        question_id: questions[i].id, selected_index: 0, question: questions[i].question,
        options: questions[i].options, correct_index: 0, is_correct: true, points,
      }))
      return route.fulfill({ json: { session_id: 0, total: 2, correct: 2, accuracy: 1,
        score: 31, streak: 1, best_streak: 2, feedback } })
    })

    await run('answer retry freezes time; save retry reuses the complete attempt payload', async () => {
      await page.goto(`${base}/quiz?class_level=B4&subject=Mathematics`)
      await expect(page.locator('.qcount')).toHaveText('1/2')
      await expect(page.getByRole('progressbar', { name: 'Question progress' })).toHaveAttribute('aria-valuenow', '1')
      await expect(page.locator('.q-timer')).toContainText('0s')
      const issuedAttempt = packs.at(-1).attemptId
      await advance(page, 5000)
      await page.locator('button.option').first().click()
      await expect(page.getByRole('button', { name: 'Retry answer check', exact: true })).toBeVisible()
      await expect(page.locator('.qcount')).toHaveText('1/2')
      await expect(page.locator('.next-btn')).toHaveCount(0)
      const frozenTimer = await page.locator('.q-timer').innerText()
      assert.match(frozenTimer, /\b5s\b/)
      await advance(page, 4000)
      await page.waitForTimeout(1200)
      await expect(page.locator('.q-timer')).toHaveText(frozenTimer)
      await advance(page, 3000)
      await page.getByRole('button', { name: 'Retry answer check', exact: true }).click()
      await expect(page.locator('.next-btn')).toBeVisible()
      await expect(page.locator('.q-timer')).toHaveText(frozenTimer)
      await expect(page.locator('.score-pop')).toContainText('+15 pts')
      await page.locator('.next-btn').click()
      await expect(page.locator('.qcount')).toHaveText('2/2')
      await expect(page.getByRole('progressbar', { name: 'Question progress' })).toHaveAttribute('aria-valuenow', '2')
      await expect(page.locator('.q-timer')).toContainText('0s')
      await advance(page, 5000)
      await page.locator('button.option').first().click()
      await expect(page.locator('.score-pop')).toContainText('+16 pts')
      await page.locator('.next-btn').click()
      await expect(page.getByRole('alert')).toContainText('Temporary save failure')
      await expect(page.getByRole('button', { name: 'Retry saving result', exact: true })).toBeVisible()
      assert.equal(submissions.length, 1)
      const first = submissions[0].body
      assert.equal(first.attempt_id, issuedAttempt)
      assert.deepEqual(first.question_ids, [1, 2])
      assert.deepEqual(first.answers, [1, 2].map(question_id => ({ question_id,
        selected_index: 0, seconds_taken: 5, max_streak: 2 })))
      assert.equal(first.duration_seconds, 17)
      assert.equal(first.max_streak, 2)
      assert.equal(checks.length, 3)
      assert.deepEqual(checks, [1, 1, 2].map(question_id => ({ question_id,
        selected_index: 0, attempt_id: issuedAttempt })))
      await advance(page, 7000)
      await page.waitForTimeout(1200)
      assert.equal(submissions.length, 1, 'No automatic duplicate save while waiting')
      await page.getByRole('button', { name: 'Retry saving result', exact: true }).click()
      await expect(page).toHaveURL(/\/summary$/)
      assert.equal(submissions.length, 2)
      assert.equal(submissions[1].wire, submissions[0].wire,
        'Retry must preserve even duration_seconds and all answer times byte-for-byte')
      await expect(page.locator('.big-score')).toContainText('31')
      assertClean(f)
    })

    await run('daily pack ignores populated free-play exclusions in the same SPA session', async () => {
      await page.getByRole('button', { name: 'Play Again', exact: false }).first().click()
      await selectQuiz(page, false)
      assert.equal(packs.at(-1).body.practice_catalogue, true)
      assert.deepEqual(packs.at(-1).body.exclude_ids, [1, 2], 'Free-play history is populated')
      await page.getByRole('button', { name: '‹ Back', exact: true }).click()
      await selectQuiz(page, true)
      const daily = packs.at(-1)
      assert.equal(daily.body.daily, true)
      assert.equal(daily.body.practice_catalogue, false)
      assert.equal(Object.hasOwn(daily.body, 'exclude_ids'), false,
        'Daily requests must not include device/session history')
      await advance(page, 5000)
      await page.locator('button.option').first().click()
      await expect(page.locator('.next-btn')).toBeVisible()
      assert.equal(checks.at(-1).attempt_id, daily.attemptId)
      assert.equal(submissions.length, 2, 'Starting daily play must not resubmit the old result')
      assertClean(f)
    })
  } finally { await f.context.close() }

  await run('valid chooser deep-link topic and sub-topic survive curriculum loading', async () => {
    const f = await fixture()
    try {
      await f.page.goto(`${base}/choose-quiz?class_level=B4&subject=Mathematics&topic=Numbers&sub_topic=Fractions`)
      await expect(f.page.locator('.start-btn')).toBeEnabled()
      const selection = await f.page.locator('.section-row-value').allTextContents()
      assert.deepEqual(selection.map(s => s.replace(/[▴▾]/g, '').trim()), ['BS4', 'Mathematics', 'Numbers', 'Fractions'])
      assertClean(f)
    } finally { await f.context.close() }
  })

  await run('stale subject links require an explicit replacement and class changes clear the selection', async () => {
    const f = await fixture()
    const { page, context } = f
    try {
      await page.setViewportSize({ width: 320, height: 660 })
      await context.route(/\/curriculum\/topics(?:\?.*)?$/, route => route.fulfill({ json: {
        ...curriculum, English: { B4: {} }, Science: { B5: { Light: [] } }, History: { B5: { Trade: [] } },
      } }))
      await page.goto(`${base}/choose-quiz?class_level=B4&subject=Physics&topic=Motion&sub_topic=Speed`)
      const rows = page.locator('.section-row-btn')
      const chips = page.locator('.inline-chip')
      const start = page.locator('.start-btn')
      await expect(page.getByRole('alert')).toContainText('saved subject is unavailable')
      await expect(start).toBeDisabled()
      await rows.nth(1).click()
      await expect(chips).toHaveText(['Mathematics', 'English Language'])
      await page.getByRole('button', { name: 'Mathematics', exact: true }).click()
      await expect(page.getByRole('alert')).toHaveCount(0)
      await expect(rows.nth(2)).toContainText('All topics')
      await expect(start).toBeEnabled()
      await rows.first().click()
      await page.getByRole('button', { name: 'BS5', exact: true }).click()
      await expect(start).toBeDisabled()
      await rows.nth(1).click()
      await expect(chips).toHaveText(['Science', 'History of Ghana', 'All subjects'])
      await page.getByRole('button', { name: 'All subjects', exact: true }).click()
      await expect(start).toBeEnabled()
      await rows.first().click()
      await page.getByRole('button', { name: 'BS6', exact: true }).click()
      await expect(page.getByText(/Choose another class or play mode/)).toBeVisible()
      await expect(rows.nth(1)).toBeDisabled()
      await expect(start).toBeDisabled()
      assertClean(f)
    } finally { await context.close() }
  })

  await run('invalid saved class and a failed subject lookup recover without changing modes', async () => {
    const f = await fixture()
    try {
      let attempts = 0
      await f.context.route(/\/curriculum\/topics(?:\?.*)?$/, route => {
        attempts++
        return attempts === 1 ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: curriculum })
      })
      await f.page.goto(`${base}/choose-quiz?class_level=B1&daily=true&subject=English`)
      await expect(f.page.getByRole('alert')).toContainText('saved class is unavailable')
      await f.page.locator('.section-row-btn').first().click()
      await f.page.getByRole('button', { name: 'BS4', exact: true }).click()
      await expect(f.page.locator('.start-btn')).toBeDisabled()
      await f.page.getByRole('button', { name: 'Retry loading topics' }).click()
      await f.page.locator('.section-row-btn').nth(1).click()
      await f.page.getByRole('button', { name: 'Mathematics', exact: true }).click()
      await expect(f.page.locator('.start-btn')).toBeEnabled()
      await expect(f.page.getByRole('heading', { name: 'Daily Challenge', exact: true })).toBeVisible()
      assert.equal(attempts, 2)
      assertClean(f)
    } finally { await f.context.close() }
  })

  await run('short topics play as practice and cannot inherit a Perfect Run request', async () => {
    const f = await fixture()
    try {
      const { page, context } = f
      await context.route('**/quiz/pack', route => route.fulfill({
        headers: { 'X-Quiz-Player': 'anonymous', 'X-Quiz-Attempt-Id': 'short-practice' }, json: questions,
      }))
      await page.goto(base + '/choose-quiz?class_level=B4&subject=Mathematics&topic=Numbers&sub_topic=Fractions&perfect_run=true')
      await expect(page.getByText(/up to 2 questions/)).toBeVisible()
      const goal = page.locator('.perfect-run-toggle input')
      await expect(goal).toBeDisabled()
      await expect(goal).not.toBeChecked()
      await expect(page.locator('.calculation-toggle')).toHaveCount(0)
      await page.locator('.start-btn').click()
      await expect(page.locator('.qcount')).toHaveText('1/2')
      assert.equal(new URL(page.url()).searchParams.has('perfect_run'), false)
      assertClean(f)
    } finally { await f.context.close() }
  })

  await run('activity and transcript eligibility follow the installed groups', async () => {
    const f = await fixture()
    try {
      const { page, context } = f
      await context.route(/\/curriculum\/topics(?:\?.*)?$/, route => route.fulfill({ json: {
        topics: { English: { B4: { Reading: [] } } }, sizes: { English: { total: 13 } },
        activities: { reading: 0, listening: 12, assisted: 8, calculations: 0 },
      } }))
      await page.goto(base + '/choose-quiz?class_level=B4&subject=English&reading_passages=true')
      await expect(page.getByRole('alert')).toContainText('activity is unavailable')
      await expect(page.locator('.reading-toggle')).toHaveCount(0)
      await expect(page.locator('.start-btn')).toBeDisabled()
      await page.locator('.listening-toggle input').check()
      await expect(page.getByRole('alert')).toHaveCount(0)
      await page.locator('.perfect-run-toggle input').check()
      await page.locator('.listening-setup input').check()
      await expect(page.getByText(/up to 8 questions/)).toBeVisible()
      await expect(page.locator('.perfect-run-toggle input')).toBeDisabled()
      await expect(page.locator('.start-btn')).toBeEnabled()
      assertClean(f)
    } finally { await f.context.close() }
  })

  await run('Daily reloads eligible choices at the server day boundary', async () => {
    const f = await fixture()
    try {
      let beforeMidnight = true
      let refreshed = false
      await f.context.route(/\/curriculum\/topics(?:\?.*)?$/, route => {
        const params = new URL(route.request().url()).searchParams
        assert.equal(params.get('daily'), 'true')
        assert.equal(params.get('class_level'), 'S1')
        assert.equal(params.get('availability'), 'true')
        const today = beforeMidnight
        if (!today) refreshed = true
        return route.fulfill({ json: { topics: today ? {} : { Computing: { S1: { Data: [] } } },
          sizes: today ? {} : { Computing: { total: 10 } }, refresh_in: today ? 1 : 86400 } })
      })
      await f.page.goto(base + '/choose-quiz?class_level=S1&daily=true')
      await expect(f.page.getByText(/No reviewed subjects/)).toBeVisible()
      beforeMidnight = false
      await f.page.locator('.section-row-btn').nth(1).click()
      await f.page.getByRole('button', { name: 'Computing', exact: true }).click()
      await expect(f.page.getByText(/up to 10 questions/)).toBeVisible()
      assert.equal(refreshed, true)
      await expect(f.page.locator('.perfect-run-toggle')).toHaveCount(0)
      assertClean(f)
    } finally { await f.context.close() }
  })

  await run('Daily saved filters use the classic pool and unknown scope cannot widen', async () => {
    const f = await fixture()
    try {
      const modes = []
      await f.context.route(/\/curriculum\/topics(?:\?.*)?$/, route => {
        const canonical = new URL(route.request().url()).searchParams.get('practice_catalogue') === 'true'
        modes.push(canonical)
        return route.fulfill({ json: { Science: { B7: canonical
          ? { Systems: ['Human Body Systems'] }
          : { 'THE HUMAN BODY SYSTEM': ['Organs'], 'The Human Body System': ['General'] } } } })
      })
      await f.page.goto(`${base}/choose-quiz?class_level=B7&subject=Science&topic=THE%20HUMAN%20BODY%20SYSTEM&daily=true`)
      await expect(f.page.locator('.start-btn')).toBeEnabled()
      assert.equal(modes.at(-1), false)
      await expect(f.page.locator('.section-row-value').nth(2)).toContainText('THE HUMAN BODY SYSTEM')
      await f.page.getByRole('button', { name: /Play modes/ }).click()
      await f.page.getByRole('button', { name: 'Free Play', exact: true }).click()
      await expect(f.page.locator('.start-btn')).toBeEnabled()
      assert.equal(modes.at(-1), true)
      await f.page.goto(`${base}/choose-quiz?class_level=B7&subject=Science&topic=Missing&daily=true`)
      await expect(f.page.getByRole('alert')).toContainText('saved topic is unavailable')
      await expect(f.page.locator('.start-btn')).toBeDisabled()
      assertClean(f)
    } finally { await f.context.close() }
  })

  await run('duel menu follows exact available subjects and handles loading, error and retry', async () => {
    const f = await fixture()
    try {
      await f.context.route('**/auth/me', route => route.fulfill({ json: {
        ...registeredLearner(0, 0), class_level: 'S1',
      } }))
      let releaseFirst
      const held = new Promise(resolve => { releaseFirst = resolve })
      // Development StrictMode may start and abort more than one initial request.
      // Hold and fail every request made before the user explicitly retries.
      let retrying = false
      let withdrawn = false
      await f.context.route('**/quiz/challenge/subjects', async route => {
        if (!retrying) {
          await held
          return route.fulfill({ status: 503, json: { detail: 'Unavailable' } })
        }
        return route.fulfill({ json: {
          B4: ['Mathematics', 'Science'], B6: ['Computing'],
          S1: ['Computing', 'ICT', 'Physics'], S2: withdrawn ? ['Physics'] : ['Elective Mathematics', 'Physics'],
        } })
      })
      await f.page.goto(base + '/challenge')
      const create = f.page.locator('button.btn.primary', { hasText: 'Create challenge' })
      const grade = f.page.getByLabel('Your class')
      const subject = f.page.getByLabel('Subject')
      await expect(grade).toHaveValue('S1')
      await expect(create).toBeDisabled()
      await expect(subject).toBeDisabled()
      releaseFirst()
      await expect(f.page.getByText("Couldn't load subjects.")).toBeVisible()
      await expect(create).toBeDisabled()
      retrying = true
      await f.page.getByRole('button', { name: 'Retry', exact: true }).click()
      await expect(subject.locator('option')).toHaveText(['Computing', 'Information Communications Technology', 'Physics'])
      await expect(subject).toHaveValue('Computing')
      await subject.selectOption('Physics')
      await grade.selectOption('B6')
      await expect(subject.locator('option')).toHaveText(['Computing'])
      await expect(subject).toHaveValue('Computing')
      await grade.selectOption('B9')
      await expect(create).toBeDisabled()
      await expect(f.page.getByText('This class does not have a subject with 12 available questions yet.')).toBeVisible()
      await grade.selectOption('S2')
      await expect(subject.locator('option')).toHaveText(['Additional Mathematics', 'Physics'])
      await subject.selectOption('Elective Mathematics')
      let payload
      await f.context.route('**/quiz/challenge/create', route => {
        payload = route.request().postDataJSON()
        withdrawn = true
        return route.fulfill({ status: 400, json: { detail: 'Only 11 questions for S2 Elective Mathematics — need 12' } })
      })
      await expect(create).toBeEnabled()
      await create.click()
      await expect(f.page.getByText('Only 11 questions for S2 Elective Mathematics — need 12')).toBeVisible()
      assert.deepEqual(payload, { class_level: 'S2', subject: 'Elective Mathematics' })
      await expect(subject.locator('option')).toHaveText(['Physics'])
      await expect(subject).toHaveValue('Physics')
      assertClean(f)
    } finally {
      await f.context.close()
    }
  })

  await run('SHS choices survive the quiz picker and guest sign-in without creating a room', async () => {
    const f = await fixture()
    const { page, context } = f
    try {
      await page.setViewportSize({ width: 1366, height: 768 })
      const account = registeredLearner(0, 0)
      let user = { ...account, id: 77, is_guest: true }
      await context.route('**/auth/me', route => route.fulfill({ json: user }))
      await context.route('**/auth/login', route => {
        user = account
        return route.fulfill({ json: { user } })
      })
      const names = ['Agricultural Science', 'Biology', 'Chemistry', 'Economics', 'English',
        'French', 'Geography', 'Government', 'ICT', 'Mathematics', 'Physics',
        'Religious and Moral Education', 'Social Studies']
      await context.route('**/quiz/challenge/subjects', route => route.fulfill({
        json: { B4: ['Science'], S1: names, S2: ['Biology', 'Physics'] },
      }))
      const grade = page.getByLabel('Your class')
      const subject = page.getByLabel('Subject')
      const create = page.locator('button.btn.primary', { hasText: 'Create challenge' })
      const titles = names.map(value => value === 'English' ? 'English Language'
        : value === 'ICT' ? 'Information Communications Technology' : value)
      await context.route(/\/curriculum\/topics(?:\?.*)?$/, route => route.fulfill({
        json: Object.fromEntries(names.map(name => [name, { S1: { Example: ['Detail'] } }])),
      }))
      const fromQuiz = async choice => {
        await page.goto(base + '/choose-quiz?class_level=S1&subject=' + choice)
        await expect(page.getByRole('button', { name: 'Live Duel' })).toHaveCount(0)
        await page.getByRole('button', { name: /Play modes/ }).click()
        await page.getByRole('button', { name: 'Live Duel' }).click()
        await expect(grade).toHaveValue('S1')
        await expect(subject.locator('option:enabled')).toHaveText(titles)
      }
      await fromQuiz('Physics')
      await expect(subject).toHaveValue('Physics')
      await expect(create).toBeDisabled()
      await page.getByText('View all 13 subjects for SHS 1').click()
      await expect(page.locator('.duel-subjects button')).toHaveText(titles)
      await grade.selectOption('S2')
      await expect(page.locator('.duel-subjects button')).toHaveText(['Biology', 'Physics'])
      await subject.selectOption('Biology')
      await page.getByRole('button', { name: 'Sign in to create a challenge' }).click()
      const form = page.locator('.popup-panel')
      await form.getByLabel('Nickname').fill(account.nickname)
      await form.getByLabel('Password').fill('fixture-only')
      await form.getByRole('button', { name: 'Login' }).click()
      await expect(grade).toHaveValue('S2')
      await expect(subject).toHaveValue('Biology')
      await expect(create).toBeEnabled()
      await fromQuiz('Biology')
      await expect(subject).toHaveValue('Biology')
      await fromQuiz('Mixed')
      await expect(subject).toHaveValue('')
      await expect(create).toBeDisabled()
      await subject.selectOption('Physics')
      await expect(create).toBeEnabled()
      assertClean(f)
    } finally { await context.close() }
  })

  await run('challenge submits the answers array and displays base-only scoring', async () => {
    const f = await fixture()
    try {
      const challengeQuestions = [
        { ...questions[0], id: 11, difficulty: 'Easy' },
        { ...questions[1], id: 12, difficulty: 'Hard' },
      ]
      const checked = []
      const submitted = []
      await f.context.route('**/auth/me', route => route.fulfill({ json: registeredLearner(0, 0) }))
      await f.context.route('**/quiz/challenge/AUDIT1/chat', route => route.fulfill({ json: { messages: [] } }))
      await f.context.route('**/quiz/challenge/AUDIT1/play', route => {
        assert.equal(route.request().headers()['x-duel-player'], '42')
        const { action, ...answer } = route.request().postDataJSON()
        if (action === 'resume') return route.fulfill({ json: {
          code: 'AUDIT1', class_level: 'B4', subject: 'Mathematics', questions: challengeQuestions,
          elapsed_ms: 0, answers: [],
        } })
        assert.equal(action, 'answer')
        checked.push(answer)
        return route.fulfill({ json: { ...answer, is_correct: true, correct_index: 0,
          explanation: 'Correct.', elapsed_ms: 5000, next_elapsed_ms: 0 } })
      })
      await f.context.route('**/quiz/challenge/AUDIT1/submit', route => {
        assert.equal(route.request().headers()['x-duel-player'], '42')
        submitted.push(route.request().postDataJSON())
        return route.fulfill({ json: { session_id: 7, total: 2, correct: 2, accuracy: 1, score: 35 } })
      })
      let boardAvailable = false
      await f.context.route('**/quiz/challenge/AUDIT1/compare', route => {
        if (!boardAvailable) return route.fulfill({ status: 503, json: { detail: 'Unavailable' } })
        const score = { score: 35, total: 2, correct: 2, accuracy: 100 }
        return route.fulfill({ json: {
          code: 'AUDIT1', status: 'completed', class_level: 'B4', subject: 'Mathematics',
          leaderboard: [
            { ...score, user_id: 1, nickname: 'One', session_id: 7, is_creator: true },
            { ...score, user_id: 2, nickname: 'Two', session_id: 8, is_creator: false },
          ],
        } })
      })
      await f.page.goto(`${base}/quiz?challenge=AUDIT1`)
      await expect(f.page.locator('.qcount')).toHaveText('1/2')
      for (const [index, expectedPoints] of [10, 25].entries()) {
        await expect(f.page.locator('.qcount')).toHaveText(`${index + 1}/2`)
        await advance(f.page, 5000)
        await f.page.locator('button.option').first().click()
        await expect(f.page.locator('.score-pop')).toHaveText(`+${expectedPoints} pts`)
        await f.page.locator('.next-btn').click()
      }
      await expect(f.page).toHaveURL(/\/summary$/)
      const expectedAnswers = [11, 12].map(question_id => ({ question_id, selected_index: 0 }))
      assert.deepEqual(checked, expectedAnswers)
      assert.deepEqual(submitted, [expectedAnswers], 'Wire body must be an array, not an object wrapper')
      const saved = await f.page.evaluate(() => JSON.parse(localStorage.getItem('kwizbox_last_result')))
      assert.equal(saved.unofficial, undefined)
      assert.equal(saved.score, 35)
      assert.deepEqual(saved.feedback.map(answer => answer.points), [10, 25])
      await expect(f.page.locator('.big-score')).toContainText('35')
      const board = f.page.getByRole('region', { name: 'Duel leaderboard' })
      await expect(board).toContainText('Could not update scores')
      boardAvailable = true
      await board.getByRole('button', { name: 'Retry' }).click()
      await expect(board).toContainText('It’s a tie!')
      await expect(board.locator('.duel-rank')).toHaveText(['#1', '#1'])
      await expect(board.locator('.duel-self')).toHaveCount(0)
      assert.equal(submitted.length, 1, 'Leaderboard retry must never resubmit the quiz')
      assertClean(f)
    } finally { await f.context.close() }
  })

  await run('a missed equation gets a substitution check only after grading', async () => {
    const f = await fixture()
    const { page, context } = f
    try {
      await page.setViewportSize({ width: 320, height: 640 })
      const q = { ...questions[0], class_level: 'S1', question: 'Solve for x: 2x + 5 = 13.',
        options: ['x = 3', 'x = 4', 'x = 6', 'x = 5'] }
      await context.route('**/quiz/pack', route => route.fulfill({
        headers: { 'X-Quiz-Player': 'anonymous', 'X-Quiz-Attempt-Id': 'equation' }, json: [q],
      }))
      await context.route('**/quiz/check', route => route.fulfill({ json: {
        is_correct: false, correct_index: 1, explanation: 'Subtract 5 and then divide by 2.',
      } }))
      await page.goto(base + '/quiz?class_level=S1&subject=Mathematics')
      await expect(page.locator('button.option').first()).toBeVisible()
      await expect(page.getByText(/Try your value/)).toHaveCount(0)
      await page.locator('button.option').first().click()
      await expect(page.locator('.practice-feedback')).toContainText('2 below 13')
      await expect(page.locator('.practice-feedback')).toContainText('Subtract 5')
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      assert.deepEqual(f.errors, [])
      assert.deepEqual(f.unexpected, [])
    } finally { await context.close() }
  })

  await run('Free Play explains checked answers, then offers a delayed unscored retry', async () => {
    const f = await fixture()
    const { page, context } = f
    try {
      const pack = [1, 2, 3, 4].map(id => ({
        ...questions[0], id, question: 'What is ' + id + ' + 1?',
        options: [String(id + 1), String(id + 2), String(id + 3), String(id + 4)],
      }))
      let submitted
      const checked = []
      await context.route('**/quiz/pack', route => route.fulfill({
        headers: { 'X-Quiz-Player': 'anonymous', 'X-Quiz-Attempt-Id': 'practice-test' }, json: pack,
      }))
      await context.route('**/quiz/check', route => {
        const { question_id, selected_index } = route.request().postDataJSON()
        checked.push(question_id)
        return route.fulfill({ json: { is_correct: selected_index === 0, correct_index: 0,
          explanation: 'Count one step forward from ' + question_id + '.' } })
      })
      await context.route('**/quiz/submit', route => {
        submitted = route.request().postDataJSON()
        return route.fulfill({ status: 503, json: { detail: 'Temporary failure' } })
      })
      await page.goto(base + '/quiz?class_level=B4&subject=Mathematics')
      for (const id of [1, 2, 3, 4]) {
        await expect(page.locator('.qcount')).toHaveText(id + '/4')
        await expect(page.locator('.practice-feedback')).toHaveCount(0)
        await page.locator('button.option').nth(id === 1 ? 1 : 0).click()
        await expect(page.locator('.practice-feedback')).toContainText('Count one step forward from ' + id)
        const recall = page.locator('.recall')
        await expect(recall).toHaveCount(id === 3 ? 1 : 0)
        if (id === 3) {
          await recall.locator('summary').click()
          await expect(recall.locator('h3')).toHaveText('What is 1 + 1?')
          await expect(recall).not.toContainText('Count one step')
          await recall.getByRole('button', { name: '2', exact: true }).click()
          await expect(recall).toContainText('You remembered it!')
          await expect(recall).toContainText('Count one step forward from 1.')
          await expect(recall.locator('button:enabled')).toHaveCount(0)
        }
        await page.locator('.next-btn').click()
      }
      await expect(page.getByRole('button', { name: 'Retry saving result' })).toBeVisible()
      assert.deepEqual(checked, [1, 2, 3, 4])
      assert.deepEqual(submitted.question_ids, checked)
      assert.deepEqual(submitted.answers.map(a => a.selected_index), [1, 0, 0, 0])
      await page.goto(base + '/quiz?class_level=B4&subject=Mathematics&daily=true')
      await page.locator('button.option').first().click()
      await expect(page.locator('.next-btn')).toBeVisible()
      await expect(page.locator('.practice-feedback')).toHaveCount(0)
      assertClean(f)
    } finally { await context.close() }
  })

  await run('a missing or mismatched owner prevents play even on a successful pack response', async () => {
    const f = await fixture()
    try {
      const { context, page } = f
      await context.route('**/auth/me', route => route.fulfill({ json: registeredLearner(0, 0) }))
      for (const owner of [null, '43']) {
        await context.route('**/quiz/pack', route => {
          assert.equal(route.request().headers()['x-quiz-player'], '42')
          const headers = { 'X-Quiz-Attempt-Id': 'wrong-owner' }
          if (owner) headers['X-Quiz-Player'] = owner
          return route.fulfill({ headers, json: questions })
        })
        await page.goto(base + '/quiz?class_level=B4&subject=Mathematics')
        await expect(page.getByText(/Could not verify the player/)).toBeVisible()
        await expect(page.locator('button.option')).toHaveCount(0)
        await context.unroute('**/quiz/pack')
      }
      assertClean(f)
    } finally { await f.context.close() }
  })

  await run('expired answer check offers a new quiz without another check or submission', async () => {
    const f = await fixture()
    try {
      let checks = 0
      let submissions = 0
      await f.context.route('**/quiz/pack', route => route.fulfill({
        headers: { 'X-Quiz-Player': 'anonymous', 'X-Quiz-Attempt-Id': 'expired-local-attempt' }, json: questions,
      }))
      await f.context.route('**/quiz/check', route => {
        checks++
        return route.fulfill({ status: 410, json: { detail: 'This quiz attempt has expired.' } })
      })
      await f.context.route('**/quiz/submit', route => {
        submissions++
        return route.fulfill({ status: 410, json: { detail: 'This quiz attempt has expired.' } })
      })
      await f.page.goto(`${base}/quiz?class_level=B4&subject=Mathematics`)
      await f.page.locator('button.option').first().click()
      await expect(f.page.getByRole('alert')).toContainText('This quiz attempt has expired.')
      await expect(f.page.getByRole('button', { name: 'Retry answer check', exact: true })).toHaveCount(0)
      await expect(f.page.locator('.next-btn')).toHaveCount(0)
      await expect(f.page.locator('.qcount')).toHaveText('1/2')
      await f.page.getByRole('button', { name: 'Start a new quiz', exact: true }).click()
      await expect(f.page).toHaveURL(/\/play$/)
      await expect(f.page.getByRole('heading', { name: 'Choose how to play', exact: true })).toBeVisible()
      assert.equal(checks, 1)
      assert.equal(submissions, 0)
      assertClean(f)
    } finally { await f.context.close() }
  })

  await run('saved result opens while progress is pending; released progress awards cumulative badges', async () => {
    const f = await pendingProgressFixture()
    try {
      await finishPendingProgressQuiz(f)
      const badgesBefore = await f.page.evaluate(() => JSON.parse(localStorage.getItem('kwizbox_badges') || '[]'))
      assert.ok(badgesBefore.includes('first_quiz'))
      assert.ok(!badgesBefore.includes('subject_math'), '19 correct answers must not earn Mathlete yet')
      await f.server.held.fulfill({ json: registeredLearner(505, 20) })
      await expect.poll(() => f.page.evaluate(() => JSON.parse(localStorage.getItem('kwizbox_badges') || '[]')))
        .toEqual(expect.arrayContaining(['subject_math']))
      assert.equal(f.server.submits, 1, 'Progress refresh must never resubmit the saved result')
      await expect(f.page).toHaveURL(/\/summary$/)
      assertClean(f)
    } finally { await f.context.close() }
  })

  await run('older quiz refresh cannot overwrite newer Profile progress for the same learner', async () => {
    const f = await pendingProgressFixture()
    try {
      await finishPendingProgressQuiz(f)
      f.server.latestUser = registeredLearner(1200, 25)
      await f.page.getByRole('button', { name: 'Leaderboard', exact: false }).click()
      await f.page.getByRole('button', { name: '‹ Back', exact: true }).click()
      await f.page.getByRole('button', { name: 'My Progress', exact: true }).click()
      const points = f.page.locator('.stat-card').filter({ hasText: 'Total points' }).locator('.stat-card-value')
      await expect(points).toHaveText('1200')
      const oldResponse = f.page.waitForResponse(response => response.request() === f.server.held.request())
      await f.server.held.fulfill({ json: registeredLearner(505, 20) })
      await (await oldResponse).finished()
      // Let the completed fetch and React's pending render finish before
      // asserting that the older response did not replace the newer totals.
      await f.page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      await expect(points).toHaveText('1200')
      assert.equal(f.server.submits, 1)
      assertClean(f)
    } finally { await f.context.close() }
  })

  console.log(`${passed} gameplay audit regressions passed (mocked local API; no production writes).`)
} finally {
  await browser.close()
}
