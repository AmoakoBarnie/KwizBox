// Browser regression for BUG-036/038/039/040/041/049/050/051.
// All API responses are isolated fixtures. Refuse non-local origins so this
// diagnostic cannot create accounts or submit scores in a deployed app.
import { checkStudio } from './avatar-studio.mjs'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { expect } from '@playwright/test'

const base = process.argv[2] || 'http://127.0.0.1:5174'
if (!['127.0.0.1', 'localhost', '[::1]'].includes(new URL(base).hostname)) {
  throw new Error('UI regression tests require a disposable loopback origin')
}
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
  args: ['--no-sandbox'],
})
let passed = 0
const cfg = { class_level: 'B4', subject: 'Mathematics', daily: false }
const result = {
  _owner_id: 42,
  total: 12, correct: 12, accuracy: 1, score: 208, streak: 1, best_streak: 12,
  daily_streak: 1, lifetime_score: 1200,
  feedback: Array.from({ length: 12 }, (_, i) => ({ question_id: i + 1,
    question: `Fixture ${i + 1}: one plus one?`, options: ['2', '3'],
    selected_index: 0, correct_index: 0, is_correct: true, points: 10,
    explanation: 'One plus one equals two.' })),
}
const makeUser = (overrides = {}) => ({
  id: 42, nickname: 'Audit learner', class_level: 'B4', is_guest: false,
  lifetime_score: 1200, total_questions: 24, total_correct: 24,
  current_streak: 1, longest_streak: 1,
  avatar: { skin: 'warm', hat: 'none', accessory: 'none', gender: 'male' },
  progress: {
    overall: { lifetime_score: 1200, questions_answered: 24, correct: 24,
      accuracy: 1, current_streak: 1, longest_streak: 1 },
    subjects: [{ class_level: 'B4', subject: 'Mathematics', correct: 24,
      questions_answered: 24, accuracy: 1, topics: [] }],
    topics_mastered: 0, activity: [],
    xp: { icon: '', name: 'Whiz', level: 5, progress: 0.4, points: 1200, next_threshold: 1500 },
  },
  ...overrides,
})

async function fixture(options = {}) {
  const context = await browser.newContext({
    viewport: { width: 412, height: 915 }, reducedMotion: 'reduce',
    hasTouch: !!options.touch, isMobile: !!options.touch,
  })
  const server = { user: options.user || null, logoutCalls: 0, logoutFailures: 0,
    registerCalls: 0, registerFailures: 0, meCalls: 0, deleteCalls: 0 }
  await context.addInitScript(({ webgl, summary }) => {
    localStorage.setItem('stem_mute', '1')
    const nativeContext = HTMLCanvasElement.prototype.getContext
    let attempts = 0
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      if (String(kind).includes('webgl')) {
        attempts++
        window.__webglAttempts = attempts
        if (webgl === 'late-failure') {
          if (attempts === 1) return { getExtension: () => null }
          throw new Error('Synthetic WebGL renderer failure')
        }
        return null
      }
      return nativeContext.call(this, kind, ...args)
    }
    Object.defineProperty(navigator, 'clipboard', { configurable: true,
      value: { writeText: async (text) => { window.__copiedResult = text } } })
    if (summary && location.pathname === '/summary') {
      if (summary.revisionItems) summary.revisionTimeOrigin = performance.timeOrigin
      history.replaceState({ usr: summary, key: 'audit-summary', idx: 0 }, '', location.href)
    }
  }, { webgl: options.webgl || 'disabled', summary: options.summary || null })
  await context.route('https://fonts.googleapis.com/**', route => route.abort())
  await context.route('https://fonts.gstatic.com/**', route => route.abort())
  await context.route('**/auth/**', async route => {
    const path = new URL(route.request().url()).pathname
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (path === '/auth/me' && route.request().method() === 'DELETE') {
      server.deleteCalls++
      server.user = null
      return route.fulfill({ status: 204 })
    }
    if (path === '/auth/me') {
      server.meCalls++
      if (options.onMe) await options.onMe(server)
      return server.user ? json(server.user) : json({ detail: 'Not authenticated' }, 401)
    }
    if (path === '/auth/logout') {
      server.logoutCalls++
      if (server.logoutCalls <= server.logoutFailures) return json({ detail: 'Temporary logout failure' }, 503)
      server.user = null
      return json({ detail: 'logged out' })
    }
    if (path === '/auth/register') {
      server.registerCalls++
      if (server.registerCalls <= server.registerFailures) return json({ detail: 'Registration temporarily unavailable' }, 503)
      const body = route.request().postDataJSON()
      server.user = makeUser({ nickname: body.nickname })
      return json({ detail: 'ok', user: server.user })
    }
    return json({ detail: `Unmocked auth endpoint ${path}` }, 501)
  })
  await context.route(/\/curriculum\/topics(?:\?.*)?$/, route => route.fulfill({ json: {
    activities: { reading: 12, listening: 12, assisted: 12 },
    topics: { Mathematics: { B4: { Numbers: ['Addition'] } },
    Science: { B4: { Cycles: ['Earth Science'] } },
    English: { B5: { 'Oral Language': ['Listening Comprehension'] } } },
  } }))
  await context.route('**/quiz/leaderboard**', route => route.fulfill({ json: [] }))
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  return { context, page, server, errors }
}

async function run(name, fn) {
  await fn()
  passed++
  console.log(`PASS ${name}`)
}

try {
  await run('calculation strokes stay on the paper while swipes starting above and below scroll the page', async () => {
    const f = await fixture({ user: makeUser(), touch: true })
    const { page, context } = f
    try {
      await page.setViewportSize({ width: 320, height: 640 })
      await page.route('**/quiz/pack', route => route.fulfill({
        headers: { 'X-Quiz-Attempt-Id': 'working-space' },
        json: [{
          id: 31, question_type: 'calculation', subject: 'Mathematics', class_level: 'B4',
          question: 'What is 24 × 3?', options: [],
          calculation: { unit: '', format: 'number', hints: ['Split the tens.', 'Multiply each part.'] },
        }],
      }))
      await page.goto(base + '/quiz?subject=Mathematics&class_level=B4&calculations=true')
      await page.locator('.calc-work-toggle').tap()
      const paper = page.locator('.calc-paper')
      const strokes = paper.locator('polyline')
      const scroll = () => page.evaluate(() => scrollY)
      const client = await context.newCDPSession(page)
      const touch = (type, ...touchPoints) => client.send('Input.dispatchTouchEvent', { type, touchPoints })
      const swipe = async (from, to) => {
        await touch('touchStart', { x: 140, y: from })
        for (let i = 1; i <= 10; i++) {
          await touch('touchMove', { x: 140, y: from + (to - from) * i / 10 })
        }
        await touch('touchEnd')
      }
      await paper.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().top - 170))
      await expect.poll(scroll).toBeGreaterThan(0)
      const before = await scroll()
      const { y, height } = await paper.boundingBox()
      const middle = y + height / 2
      await swipe(middle, y - 35)
      await expect(strokes).toHaveCount(1)
      assert.equal(await scroll(), before)

      // A second contact must not reset the active pointer when it lifts.
      const first = { x: 110, y: middle, id: 1 }
      const other = { x: 195, y: middle, id: 2 }
      await touch('touchStart', first)
      await touch('touchStart', first, other)
      await touch('touchEnd', other)
      const initial = await strokes.last().getAttribute('points')
      await touch('touchMove', { ...first, y: middle + 38 })
      await expect(strokes.last()).not.toHaveAttribute('points', initial)
      await touch('touchCancel')
      await swipe(middle, y + height + 35)
      await expect(strokes).toHaveCount(3)
      assert.equal(await scroll(), before)

      const work = await page.locator('.calc-work').boundingBox()
      // Wait for the swipe's momentum to finish before resetting the page.
      await page.evaluate(() => {
        document.addEventListener('scrollend', () => { window.__swipeFinished = true }, { once: true })
      })
      await swipe(work.y + work.height + 12, middle)
      await page.waitForFunction(() => window.__swipeFinished, null, { timeout: 5000 })
      await expect.poll(scroll).toBeGreaterThan(before)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await expect.poll(scroll).toBe(0)
      const top = (await page.locator('.calc-work').boundingBox()).y
      await swipe(top - 15, top - 115)
      await expect.poll(scroll).toBeGreaterThan(0)
      await expect(strokes).toHaveCount(3)
      assert.deepEqual(f.errors, [])
    } finally { await context.close() }
  })

  await run('mobile landing controls and glows fit the screen in both themes', async () => {
    const f = await fixture({ user: makeUser() })
    try {
      await f.page.goto(base)
      await expect(f.page.getByRole('button', { name: 'My Progress' })).toBeVisible()
      await expect(f.page.getByRole('button', { name: 'Theme Shop' })).toHaveCount(0)
      const intro = 'Master your subjects, challenge your friends and track your progress from Primary 4 to SHS 3.'
      await expect(f.page.getByRole('heading', { name: 'Choose how to play' })).toBeVisible()
      await expect(f.page.locator('meta[name="description"]')).toHaveAttribute('content', intro)
      await expect(f.page.locator('.mode-tile strong')).toHaveText(['Live Duel', 'Offline Practice', 'Daily Challenge', 'Free Play'])
      for (const width of [414, 320]) {
        await f.page.setViewportSize({ width, height: 740 })
        await expect(f.page.locator('.orb').first()).toHaveCSS('filter', 'none')
        await expect(f.page.locator('.landing .card').first()).toHaveCSS('border-radius', '20px')
        // Resizing the viewport can precede the media query reflow and
        // the final frame of the landing transition on the browser runner.
        await expect.poll(() => f.page.evaluate(() => {
          const box = selector => document.querySelector(selector).getBoundingClientRect()
          const shield = box('.admin-shield'), title = box('.hero-title-anim')
          const modes = [...document.querySelectorAll('.mode-tile')].map(e => e.getBoundingClientRect())
          return {
            pageWidth: document.documentElement.scrollWidth,
            shieldAboveTitle: shield.bottom <= title.top,
            modesInView: modes.filter(r => r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight).length,
            modeRows: new Set(modes.map(r => Math.round(r.top))).size,
            fallbackFont: getComputedStyle(document.body).fontFamily.includes('system-ui'),
          }
        })).toEqual({
          pageWidth: width, shieldAboveTitle: true, modesInView: 4, modeRows: 2, fallbackFont: true,
        })
        await f.page.locator('.theme-toggle').click()
      }
      assert.deepEqual(f.errors, [])
    } finally { await f.context.close() }
  })

  await run('campus adapts to desktop, motion preferences and independent greetings', async () => {
    const f = await fixture()
    try {
      const { page } = f
      await page.setViewportSize({ width: 1280, height: 800 })
      await page.goto(base)
      await expect(page.getByRole('heading', { name: 'KwizBox' })).toBeVisible()
      await expect(page.locator('.hero-stage canvas')).toHaveCount(2, { timeout: 15000 })
      const scene = await page.locator('.hero-stage').boundingBox()
      const menu = await page.locator('.mode-grid').boundingBox()
      assert.ok(scene.x + scene.width <= menu.x)
      await expect(page.locator('.campus-cloud').first()).toHaveCSS('animation-name', 'none')
      await expect(page.locator('.mascot-greet')).toHaveCount(0)

      await page.setViewportSize({ width: 375, height: 812 })
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await expect(page.locator('.campus-cloud').first()).toHaveCSS('animation-name', 'cloud-drift')
      await expect(page.locator('.mascot-greet')).toHaveCount(2)
      await expect(page.locator('.mascot-3d[data-anim^="walk"] canvas')).toHaveCount(2)
      // Tap the moving silhouettes at their current positions, not the
      // transparent canvas margins. The other walker must stay interactive.
      await expect.poll(() => page.evaluate(() => {
        const buttons = [...document.querySelectorAll('.mascot-greet')]
        return buttons.every(button => {
          const { x, y, width, height } = button.getBoundingClientRect()
          return document.elementFromPoint(x + width / 2, y + height / 2) === button
        })
      })).toBe(true)
      for (const student of ['boy', 'girl']) {
        const button = page.getByRole('button', { name: 'Wave to the ' + student })
        await button.press('Enter')
        await expect(button.locator('.wave-spark')).toHaveCount(1)
      }
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await expect(page.locator('.wave-spark, .mascot-greet')).toHaveCount(0)
      await expect(page.locator('.mascot-3d[data-anim^="idle"] canvas')).toHaveCount(2)
      await expect(page.locator('.mode-tile').first()).toHaveCSS('animation-name', 'none')
      assert.deepEqual(f.errors, [])
    } finally { await f.context.close() }
  })

  await run('offline mode and keyboard selection work on a narrow phone', async () => {
    const f = await fixture()
    try {
      const { page, context } = f
      await page.setViewportSize({ width: 320, height: 700 })
      await page.goto(base)
      await expect(page.locator('.mode-tile')).toHaveCount(4)
      // Finish lazy campus imports before testing the transition to offline.
      await expect(page.locator('.hero-stage canvas')).toHaveCount(2, { timeout: 15000 })
      await context.setOffline(true)
      await expect(page.locator('.mode-tile:disabled')).toHaveCount(3)
      await expect(page.getByRole('button', { name: 'Offline Practice' })).toBeEnabled()
      await context.setOffline(false)
      await page.getByRole('button', { name: 'Free Play' }).click()
      const grade = page.getByRole('button', { name: /Your class/ })
      await grade.press('Enter')
      await expect(grade).toHaveAttribute('aria-expanded', 'true')
      await expect(page.locator('.class-grid button')).toHaveCount(9)
      const cells = await page.locator('.class-grid button').evaluateAll(buttons =>
        buttons.map(b => b.getBoundingClientRect().toJSON()))
      assert.equal(new Set(cells.map(r => r.y)).size, 3)
      assert.ok(cells.every(r => r.height >= 44 && r.width >= 44 && r.right <= 320))
      await page.getByRole('button', { name: 'BS4', exact: true }).press('Enter')
      await expect(grade).toBeFocused()
      await expect(grade).toHaveAttribute('aria-expanded', 'false')
      const subject = page.getByRole('button', { name: /^Subject/ })
      await expect(subject).toBeEnabled()
      await subject.press('Enter')
      await page.getByRole('button', { name: 'Science', exact: true }).press('Escape')
      await expect(subject).toBeFocused()
      await expect(subject).toHaveAttribute('aria-expanded', 'false')
      await subject.press('Enter')
      await page.getByRole('button', { name: 'Mathematics', exact: true }).press('Enter')
      await expect(page.locator('.start-btn')).toBeEnabled()
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      assert.deepEqual(f.errors, [])
    } finally { await f.context.close() }
  })

  await run('detail pages fit narrow screens and keep the chosen theme through Results', async () => {
    const f = await fixture({ user: makeUser(), summary: { result, cfg } })
    const { page } = f
    try {
      await page.setViewportSize({ width: 320, height: 720 })
      await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
      await f.context.addInitScript(() => localStorage.setItem('stem_mode', 'light'))
      await f.context.route('**/quiz/challenge/subjects', route => route.fulfill({ json: { B4: ['Science'] } }))
      await f.context.route('**/quiz/learning?*', route => route.fulfill({ json: {
        learner_id: 42, today: '2026-12-28', subjects: [], mistakes: [], activity: [],
        topics: [{ subject: 'Science', topic: 'Light', correct: 0, questions_answered: 0, today: 0, today_correct: 0 }],
      } }))
      const routes = [
        ['/challenge', '.challenge-screen .tabs'], ['/leaderboard', '.tabs-5'],
        ['/settings', '.settings-tabs'], ['/profile', '.settings-gear'], ['/learning', '.learn-plan'],
        ['/privacy-policy', '.policy-title'], ['/terms-and-conditions', '.policy-title'],
        ['/cookie-policy', '.policy-title'], ['/thembekile', '.policy-title'],
        ['/admin', '.admin-login'], ['/summary', '.summary-heading'],
      ]
      for (const [path, selector] of routes) {
        await page.goto(base + path)
        await expect(page.locator(selector)).toBeVisible()
        await expect(page.locator('.campus-view')).toHaveCount(1)
        await expect(page.locator('html')).toHaveAttribute('data-mode', 'light')
        const fit = await page.evaluate(() => {
          const sound = document.querySelector('.sound-toggle').getBoundingClientRect()
          const back = document.querySelector('.back')?.getBoundingClientRect()
          const header = document.querySelector('.campus-view').getBoundingClientRect()
          return document.documentElement.scrollWidth <= innerWidth && sound.bottom <= header.top
            && (!back || back.right < sound.left)
        })
        assert.ok(fit, path + ' fits within the viewport and leaves the controls clear')
        if (path === '/learning') {
          const heading = page.locator('.learn-plan h2')
          assert.equal(await heading.evaluate(el => getComputedStyle(el).color),
            await page.locator('.learning').evaluate(el => getComputedStyle(el).color))
        }
      }
      await expect(page.locator('.result-confetti')).toHaveCount(0)
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await expect(page.locator('.result-confetti')).toHaveCount(1)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await expect(page.locator('.result-confetti')).toHaveCount(0)
      await page.setViewportSize({ width: 1280, height: 820 })
      const score = await page.locator('.summary-left').boundingBox()
      const review = await page.locator('.summary-right').boundingBox()
      assert.ok(score.x + score.width <= review.x)
      assert.deepEqual(f.errors, [])
    } finally { await f.context.close() }
  })

  await run('staff navigation keeps wide tables inside the phone viewport', async () => {
    const f = await fixture()
    try {
      const { page, context } = f
      await page.setViewportSize({ width: 320, height: 720 })
      await context.addInitScript(() => localStorage.setItem('ghana_admin_token', 'local-fixture'))
      await context.route('**/admin/me', r => r.fulfill({ json: { role: 'staff', permissions: ['users'] } }))
      await context.route('**/admin/dashboard', r => r.fulfill({ json: {
        registered_users: 2, active_players: 1, online_players: 1, total_questions: 24,
        active_questions: 20, schools: 1, games_played: 1, avg_accuracy: 0.75, recent_activity: [],
      } }))
      await context.route('**/admin/users?*', r => r.fulfill({ json: [] }))
      await context.route('**/admin/chat-reports', r => r.fulfill({ json: [
        { player: 2, reports: 1, latest: 555, guest: false },
        { player: 6, reports: 1, latest: 333, guest: true },
      ] }))
      let active = true
      await context.route('**/admin/users/2', r => r.fulfill({ json: {
        id: 2, games: [], accuracy: 0, nickname: 'Fixture', account_status: active ? 'active' : 'disabled',
      } }))
      await context.route('**/admin/users/2/status', r => {
        active = r.request().postDataJSON().is_active
        return r.fulfill({ json: {} })
      })
      await page.goto(base + '/admin')
      await expect(page.locator('.stat-grid > .stat-card')).toHaveCount(8)
      await page.getByRole('button', { name: 'Users', exact: true }).click()
      await page.getByText(/Duel chat reports/).click()
      await expect(page.getByText('Guest #6', { exact: true })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Review player #6' })).toHaveCount(0)
      await page.getByRole('button', { name: 'Review player #2' }).click()
      await page.getByRole('button', { name: 'Disable account' }).click()
      await page.getByRole('button', { name: 'Activate account' }).click()
      await expect(page.getByRole('button', { name: 'Disable account' })).toBeVisible()
      await page.locator('.modal').getByRole('button', { name: 'Close' }).click()
      const table = page.locator('.grid-table')
      await expect(table).toBeVisible()
      assert.ok(await table.evaluate(el => el.scrollWidth > el.clientWidth && document.documentElement.scrollWidth <= innerWidth))
      assert.deepEqual(f.errors, [])
    } finally { await f.context.close() }
  })

  await run('English listening keeps the transcript choice and untimed player on narrow screens', async () => {
    const f = await fixture()
    try {
      const { page, context } = f
      await page.setViewportSize({ width: 320, height: 720 })
      await context.route('**/quiz/pack', route => route.fulfill({
        headers: { 'X-Quiz-Attempt-Id': 'local-listening' },
        json: [{ id: 1, subject: 'English', class_level: 'B5', question_type: 'listening',
          question: 'What colour is the bag?', options: ['Blue', 'Green', 'Red', 'Pink'],
          audio: { category: 'Listening comprehension', url: '/listening/u6-01.mp3', transcript: 'The bag is blue.' } }],
      }))
      await page.goto(base + '/choose-quiz?class_level=B5&subject=English')
      const reading = page.locator('.reading-toggle input')
      await reading.check()
      const back = await page.locator('.quiz-setup > .back').boundingBox()
      const crest = await page.locator('.page-emblem .theme-mark').boundingBox()
      assert.ok(back && crest && back.x + back.width < crest.x, 'Play modes must leave room for the theme emblem')
      await page.locator('.listening-toggle input').check()
      await expect(reading).not.toBeChecked()
      await page.locator('.listening-setup input').check()
      await page.locator('.start-btn').click()
      await expect(page.locator('.listening-play')).toBeVisible()
      await expect(page.locator('.question-card > .badge')).toHaveText('English Language')
      await expect(page.locator('.q-timer')).toHaveText('Untimed')
      assert.equal(new URL(page.url()).searchParams.get('transcript_assist'), 'true')
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      assert.deepEqual(f.errors, [])
    } finally { await f.context.close() }
  })

  await run('3D models render without WebGL and survive reload', async () => {
    const f = await fixture()
    try {
      await f.page.goto(base)
      await expect(f.page.getByRole('button', { name: 'Play as Guest', exact: true })).toBeVisible()
      await expect(f.page.locator('.mascot-2d')).toHaveCount(0)
      await expect(f.page.locator('.mascot-3d canvas[data-renderer="software"]')).toHaveCount(2, { timeout: 15000 })
      await expect(f.page.getByRole('heading', { name: 'React Error' })).toHaveCount(0)
      await f.page.evaluate(() => localStorage.setItem('kwiz_mascot_style', '2d'))
      await f.page.reload()
      await expect(f.page.getByRole('button', { name: 'Play as Guest', exact: true })).toBeVisible()
      await expect(f.page.locator('.mascot-3d[data-anim^="idle"] canvas')).toHaveCount(2, { timeout: 15000 })
      await expect.poll(() => f.page.locator('.mascot-3d canvas').evaluateAll(canvases => canvases.every(c => {
        const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
        return pixels.filter((v, i) => i % 4 === 3 && v > 0).length > 1000
      }))).toBe(true)
      assert.deepEqual(f.errors, [])
    } finally { await f.context.close() }
  })

  await run('renderer failure after successful capability probe stays inside mascot boundary', async () => {
    const f = await fixture({ webgl: 'late-failure' })
    try {
      await f.page.goto(base)
      await expect(f.page.getByRole('button', { name: 'Play as Guest', exact: true })).toBeVisible()
      await expect.poll(() => f.page.evaluate(() => window.__webglAttempts || 0)).toBeGreaterThan(1)
      await expect(f.page.locator('.mascot-2d')).toHaveCount(0)
      await expect(f.page.locator('.mascot-3d canvas[data-renderer="software"]')).toHaveCount(2, { timeout: 15000 })
      assert.equal(await f.page.evaluate(() => localStorage.getItem('kwiz_mascot_style')), null)
      await expect(f.page.getByRole('heading', { name: 'React Error' })).toHaveCount(0)
    } finally { await f.context.close() }
  })

  await run('SHS profile uses the selected 3D model and preserves saved avatar fields', async () => {
    const avatar = { gender: 'male', skin: 'deep', hat: 'school_cap', accessory: 'watch' }
    const f = await fixture({ user: makeUser({ class_level: 'S2', avatar }) })
    try {
      await f.context.route('**/auth/me/avatar', route => {
        f.server.user.avatar = route.request().postDataJSON()
        return route.fulfill({ json: f.server.user })
      })
      await f.page.goto(base + '/profile')
      await expect(f.page.locator('.mascot-3d[data-stage="shs"][data-model="male"] canvas')).toHaveCount(1, { timeout: 15000 })
      await f.page.getByRole('link', { name: 'Avatar', exact: true }).click()
      await expect(f.page.locator('.mascot-3d[data-stage="shs"][data-model="male"] canvas')).toHaveCount(2, { timeout: 15000 })
      await expect(f.page.getByRole('button', { name: /2D/ })).toHaveCount(0)
      await f.page.getByRole('button', { name: /Girl/ }).click()
      await expect(f.page.locator('.mascot-3d[data-stage="shs"][data-model="female"] canvas')).toHaveCount(2, { timeout: 15000 })
      assert.deepEqual(f.server.user.avatar, { ...avatar, gender: 'female' })
      assert.deepEqual(f.errors, [])
    } finally { await f.context.close() }
  })

  await run('wardrobe, poses, local preview, save retry and locked presets', async () => {
    const f = await fixture({ user: makeUser() })
    try { await checkStudio(f, base) }
    finally { await f.context.close() }
  })

  await run('one missing model cannot break the other mascot or guest entry', async () => {
    const f = await fixture()
    try {
      await f.context.route('**/youth_mascot.glb', route => route.abort())
      await f.page.goto(base)
      await expect(f.page.locator('.mascot-3d[data-model="female"] canvas')).toHaveCount(1, { timeout: 15000 })
      await expect(f.page.locator('.mascot-2d')).toHaveCount(0)
      await f.page.getByRole('button', { name: 'Play as Guest', exact: true }).click()
      await expect(f.page.locator('.popup-panel')).toBeVisible()
    } finally { await f.context.close() }
  })

  await run('logout failure stays visible; successful logout remains signed out after reload', async () => {
    const f = await fixture({ user: makeUser() })
    f.server.logoutFailures = 1
    try {
      await f.page.goto(base)
      await f.page.getByRole('button', { name: 'Log out', exact: true }).click()
      await expect(f.page.getByRole('alert')).toContainText('Could not confirm logout')
      await expect(f.page.getByRole('button', { name: 'My Progress', exact: true })).toBeVisible()
      await f.page.getByRole('button', { name: 'Log out', exact: true }).click()
      await expect(f.page.getByRole('button', { name: 'Play as Guest', exact: true })).toBeVisible()
      await f.page.reload()
      await expect(f.page.getByRole('button', { name: 'Play as Guest', exact: true })).toBeVisible()
      assert.equal(f.server.logoutCalls, 2)
      assert.equal(f.server.user, null)
      assert.deepEqual(f.errors, [])
    } finally { await f.context.close() }
  })

  await run('guest notices distinguish server progress, signup and offline results', async () => {
    const f = await fixture()
    async function checkNotice(locator) {
      await expect(locator).toContainText('We save your online guest progress on our server.')
      await expect(locator).toContainText('It won’t transfer when you sign up.')
      await expect(locator).toContainText('Offline Practice results stay on this device.')
      await expect(f.page.locator('body')).not.toContainText(/device-only|forever|only on this device|on this device only/i)
    }
    try {
      await f.page.goto(base)
      await f.page.getByRole('button', { name: 'Play as Guest', exact: true }).click()
      const notice = f.page.locator('.popup-panel form .hint:has(+ button[type="submit"])')
      await expect(notice).toBeVisible()
      await checkNotice(notice)
      f.server.user = makeUser({ is_guest: true })
      for (const path of ['/profile', '/settings']) {
        await f.page.goto(base + path)
        await checkNotice(f.page.locator('.guest-nudge'))
      }
      await expect(f.page.getByText('Guest session', { exact: true })).toBeVisible()
      f.server.user = makeUser()
      await f.page.goto(base + '/settings')
      await expect(f.page.getByText('Registered account', { exact: true })).toBeVisible()
      await expect(f.page.locator('.guest-nudge')).toHaveCount(0)
      assert.deepEqual(f.errors, [])
    } finally { await f.context.close() }
  })

  await run('guest summary opens signup and retains the form after failed registration', async () => {
    const f = await fixture({ user: makeUser({ id: 9, is_guest: true }), summary: { result: { ...result, _owner_id: 9 }, cfg } })
    f.server.registerFailures = 1
    try {
      await f.page.goto(`${base}/summary`)
      await f.page.getByRole('button', { name: 'Create account & continue', exact: true }).click()
      await expect(f.page.getByRole('button', { name: 'Create account', exact: true })).toBeVisible()
      await f.page.getByLabel('Nickname', { exact: true }).fill('New learner')
      await f.page.getByLabel('Password', { exact: true }).fill('isolated-test-password')
      await f.page.getByRole('button', { name: 'Create account', exact: true }).click()
      await expect(f.page.getByText('Registration temporarily unavailable', { exact: true })).toBeVisible()
      await expect(f.page.getByLabel('Nickname', { exact: true })).toHaveValue('New learner')
      assert.equal(f.server.user.is_guest, true)
      await f.page.getByRole('button', { name: 'Create account', exact: true }).click()
      await expect(f.page).toHaveURL(/\/play$/)
      await expect(f.page.getByRole('heading', { name: 'Choose how to play', exact: true })).toBeVisible()
      assert.equal(f.server.registerCalls, 2)
      assert.equal(f.server.user.is_guest, false)
      assert.deepEqual(f.errors, [])
    } finally { await f.context.close() }
  })

  await run('shared devices hide another account’s score and do not award its badges', async () => {
    const f = await fixture({ user: makeUser({ id: 43 }), summary: { result, cfg } })
    try {
      await f.page.goto(`${base}/summary`)
      await expect(f.page.getByText('No results to show.')).toBeVisible()
      assert.equal(await f.page.evaluate(() => localStorage.getItem('kwizbox_badges')), null)
      assert.deepEqual(f.errors, [])
    } finally { await f.context.close() }
  })

  await run('server trophies stay separate from local badges on Summary and Profile', async () => {
    const user = makeUser()
    user.progress.rewards = { achievements: [] }
    user.progress.xp.icon = '\u{1F4A1}'
    user.progress.league = { icon: '\u{1F947}', name: 'Gold', weekly_points: 420 }
    const f = await fixture({ user, summary: { result: { ...result, rewards: { new_badges: [] } }, cfg } })
    try {
      await f.page.goto(`${base}/summary`)
      await expect(f.page.getByRole('button', { name: 'Share Result', exact: false })).toBeVisible()
      assert.equal(await f.page.evaluate(() => localStorage.getItem('kwizbox_badges')), null)
      await f.page.goto(`${base}/profile`)
      await expect(f.page.getByText('Audit learner', { exact: true }).first()).toBeVisible()
      await expect(f.page.locator('.section-title .kw-icon').first()).toBeVisible()
      await expect(f.page.locator('.league-chip .kw-icon')).toBeVisible()
      assert.doesNotMatch(await f.page.locator('body').innerText(), /\p{Emoji_Presentation}/u)
      assert.equal(await f.page.evaluate(() => localStorage.getItem('kwizbox_badges')), null)
      assert.deepEqual(f.errors, [])
    } finally { await f.context.close() }
  })

  await run('first badge, share modal/text/PNG, and Profile remain usable in one SPA session', async () => {
    const f = await fixture({ user: makeUser(), summary: { result, cfg } })
    try {
      await f.page.goto(`${base}/summary`)
      await expect.poll(() => f.page.evaluate(() => JSON.parse(localStorage.getItem('kwizbox_badges') || '[]')))
        .toEqual(expect.arrayContaining(['first_quiz', 'subject_math', 'score_500', 'score_1000']))
      await f.page.getByRole('button', { name: 'Share Result', exact: false }).click()
      const preview = f.page.locator('img.result-preview')
      await expect(preview).toBeVisible()
      await expect(preview).toHaveAttribute('alt', /BEST STREAK: 12/)
      await expect(preview).toHaveAttribute('alt', /Free Play.*BS4 · Mathematics/s)
      await expect(preview).not.toHaveAttribute('alt', /Audit learner/)
      const checkbox = f.page.getByLabel('Include my nickname')
      await checkbox.check()
      await expect(preview).toHaveAttribute('alt', /Audit learner/)
      await checkbox.uncheck()
      await expect(preview).not.toHaveAttribute('alt', /Audit learner/)
      await expect(preview).toBeVisible()
      await f.page.getByRole('button', { name: 'Copy Text', exact: false }).click()
      const shared = await f.page.evaluate(() => window.__copiedResult)
      assert.match(shared, /BEST STREAK: 12/)
      assert.equal(shared, await preview.getAttribute('alt'))
      assert.doesNotMatch(shared, /Audit learner/)
      assert.doesNotMatch(shared, /[\p{Emoji_Presentation}\uFE0F]/u)
      assert.match(shared, /Play now: https:\/\/kwizbox-gh\.fly\.dev\//)
      const downloadPromise = f.page.waitForEvent('download')
      await f.page.getByRole('button', { name: 'Save PNG', exact: false }).click()
      const download = await downloadPromise
      assert.match(download.suggestedFilename(), /\.png$/)
      const bytes = await readFile(await download.path())
      assert.ok(bytes.length > 20000)
      assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [1080, 1350])
      const seen = await preview.evaluate(async image => {
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = image.naturalWidth
        canvas.height = image.naturalHeight
        const ctx = canvas.getContext('2d')
        ctx.drawImage(image, 0, 0)
        for (const x of [0, canvas.width - 1]) {
          const edge = ctx.getImageData(x, 0, 1, canvas.height).data
          for (let i = 3; i < edge.length; i += 4) {
            if (edge[i] !== 255) throw new Error(`Transparent card edge at ${x}, ${(i - 3) / 4}`)
          }
        }
        const blob = await (await fetch(image.src)).blob()
        return new Promise(resolve => {
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result.split(',')[1])
          reader.readAsDataURL(blob)
        })
      })
      assert.equal(bytes.equals(Buffer.from(seen, 'base64')), true, 'saved bytes match preview')
      await f.page.getByRole('button', { name: 'Close', exact: true }).click()
      await f.page.getByRole('button', { name: 'Leaderboard', exact: false }).click()
      await f.page.getByRole('button', { name: '‹ Back', exact: true }).click()
      await f.page.getByRole('button', { name: 'My Progress', exact: true }).click()
      await expect(f.page.locator('.profile-name')).toHaveText('Audit learner')
      await expect(f.page.locator('.stat-card').filter({ hasText: 'Total points' }).locator('.stat-card-value')).toHaveText('1200')
      await expect(f.page.getByRole('heading', { name: 'React Error' })).toHaveCount(0)
      assert.deepEqual(f.errors, [])
    } finally { await f.context.close() }
  })

  await run('Profile refreshes authoritative progress and exposes a retry after failure', async () => {
    const f = await fixture({ user: makeUser({ progress: { overall: { lifetime_score: 50 }, subjects: [], activity: [] } }) })
    let rejectRefresh = false
    let refreshed = false
    await f.context.route('**/auth/me', async route => {
      f.server.meCalls++
      if (rejectRefresh) return route.fulfill({ status: 503, json: { detail: 'Temporary failure' } })
      return route.fulfill({ json: refreshed ? makeUser() : f.server.user })
    })
    try {
      await f.page.goto(base)
      await expect(f.page.getByRole('button', { name: 'My Progress', exact: true })).toBeVisible()
      rejectRefresh = true
      await f.page.getByRole('button', { name: 'My Progress', exact: true }).click()
      await expect(f.page.getByRole('alert')).toContainText('Could not refresh your progress')
      rejectRefresh = false
      refreshed = true
      await f.page.getByRole('button', { name: 'Retry progress refresh', exact: true }).click()
      await expect(f.page.locator('.stat-card').filter({ hasText: 'Total points' }).locator('.stat-card-value')).toHaveText('1200')
      await expect(f.page.getByRole('alert')).toHaveCount(0)
      assert.deepEqual(f.errors, [])
    } finally { await f.context.close() }
  })
  await run('My Progress puts scores first and keeps topics, missions, badges and avatar controls reachable', async () => {
    const user = makeUser({ nickname: 'Example learner with a long name', school_code: 'SAMPLE' })
    user.progress.subjects[0].topics = [{ topic: 'Fractions', accuracy: 1, mastered: true }]
    user.progress.activity = [{ day: new Date().toISOString().slice(0, 10), score: 0 }]
    user.progress.rewards = {
      achievements: [{ badge_id: 'score_1000' }], balance: 12,
      missions: [{ id: 'one', period_kind: 'daily', progress: 2, target: 5, title: 'Keep going', reward_coins: 5 }],
      personal_records: { sessions_completed: 1, best_score: 98, best_accuracy_percent: null },
    }
    const f = await fixture({ user })
    const { page } = f
    try {
      await page.setViewportSize({ width: 320, height: 640 })
      await page.goto(base + '/profile')
      await expect(page.getByRole('heading', { name: 'My Progress' })).toBeVisible()
      const identity = await page.locator('.profile-identity').boundingBox()
      const gear = await page.locator('.settings-gear').boundingBox()
      assert.ok(identity && gear && identity.x + identity.width < gear.x, 'name clears Settings')
      await expect(page.locator('.progress-highlights')).toBeInViewport({ ratio: 1 })
      await expect(page.locator('.stat-card').filter({ hasText: 'Questions done' }).locator('.stat-card-value')).toHaveText('24')
      await expect(page.locator('.progress-activity .heat-grid .heat-cell')).toHaveCount(56)
      await expect(page.locator('.heat-grid .h1')).toHaveCount(1)
      await expect(page.locator('.progress-records')).toContainText('98 pts')
      await expect(page.locator('.progress-subject .topics')).toBeHidden()
      await page.locator('.progress-subject summary').press('Enter')
      await expect(page.getByText('Fractions', { exact: true })).toBeVisible()
      await page.getByRole('link', { name: 'Rewards' }).click()
      await expect(page.getByRole('progressbar', { name: /Keep going/ })).toHaveAttribute('aria-valuenow', '2')
      await expect(page.locator('.badge-item')).toHaveCount(6)
      await expect(page.locator('.badge-item').first()).toContainText('Master')
      await page.getByRole('button', { name: 'Show all 32 badges' }).click()
      await expect(page.locator('.badge-item')).toHaveCount(32)
      await page.locator('.badge-item').last().scrollIntoViewIfNeeded()
      await expect(page.locator('.progress-nav')).toBeInViewport()
      await page.getByRole('button', { name: 'Show fewer badges' }).click()
      await expect(page.locator('.badge-item')).toHaveCount(6)
      await page.getByRole('button', { name: 'Settings' }).click()
      await page.getByRole('button', { name: /Edit my avatar/ }).click()
      await expect(page.getByRole('link', { name: 'Avatar' })).toHaveAttribute('aria-current', 'page')
      await expect(page.getByRole('button', { name: 'Boy' })).toHaveAttribute('aria-pressed', 'true')
      await page.reload()
      await expect(page.getByRole('heading', { name: 'My Avatar' })).toBeVisible()
      await page.getByRole('link', { name: 'Overview' }).click()
      await expect(page.locator('.progress-highlights')).toBeVisible()
      assert.deepEqual(f.errors, [])
    } finally { await f.context.close() }
  })

  await run('medals distinguish earned and locked badges, respect motion settings and never change the account', async () => {
    const user = makeUser()
    user.progress.rewards = {
      balance: 25,
      achievements: [{ badge_id: 'streak_3' }],
      themes: { equipped_theme: 'royal', themes: [{ id: 'royal', owned: true, price: 90 }] },
    }
    const f = await fixture({ user })
    const { page } = f
    const writes = []
    page.on('request', req => {
      if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method())) writes.push(req.url())
    })
    try {
      await page.setViewportSize({ width: 320, height: 640 })
      await page.goto(base + '/profile')
      await expect(page.locator('.progress-highlights .stat-art')).toHaveCount(3)
      await expect(page.locator('.xp-track [role=progressbar]')).toHaveAttribute('aria-valuenow', '40')
      await expect(page.locator('.xp-marker')).toHaveCSS('animation-name', 'none')
      await page.getByRole('link', { name: 'Badges' }).click()
      const medal = page.getByRole('button', { name: /Earned On Fire/ })
      const detail = page.getByRole('dialog')
      await medal.press('Enter')
      await expect(detail).toHaveAccessibleName('On Fire')
      await expect(detail).toContainText('Badge earned')
      await expect(detail.locator('.campus-view')).toHaveAttribute('data-scene', 'royal')
      await expect(detail.locator('.badge-medal')).toHaveCSS('animation-name', 'none')
      await expect(detail.locator('.result-confetti')).toHaveCount(0)
      await page.keyboard.press('Escape')
      await expect(medal).toBeFocused()
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await medal.click()
      await expect(detail.locator('.badge-medal')).toHaveCSS('animation-name', 'reveal-medal')
      await expect(detail.locator('.result-confetti')).toHaveAttribute('data-burst', 'royal')
      await detail.getByRole('button', { name: 'Back to badges' }).click()
      await expect(medal).toBeFocused()
      const locked = page.getByRole('button', { name: /Locked First Quiz/ })
      await locked.click()
      await expect(detail).toContainText('How to unlock')
      await expect(detail).toContainText('Complete your first quiz')
      await expect(detail.locator('.result-confetti')).toHaveCount(0)
      assert.ok(await detail.evaluate(el => el.scrollWidth <= el.clientWidth))
      await page.keyboard.press('Escape')
      await expect(locked).toBeFocused()
      await expect(page.locator('.profile-meta-row')).toContainText('25 KwizCoins')
      await expect(page.locator('.badge-item.earned')).toHaveCount(1)
      assert.deepEqual(writes, [])
      assert.deepEqual(f.errors, [])
    } finally { await f.context.close() }
  })

  await run('a guest opening an unavailable shop returns to an empty progress overview', async () => {
    const f = await fixture({ user: makeUser({ is_guest: true, progress: { subjects: [], overall: { lifetime_score: 0 } } }) })
    try {
      const { page } = f
      await page.goto(base + '/profile#theme-shop')
      await expect(page.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page')
      await expect(page.locator('#theme-shop, .progress-nav [data-view="theme-shop"]')).toHaveCount(0)
      await expect(page.locator('.progress-subjects')).toContainText('Finish a quiz')
      await expect(page.locator('.guest-nudge')).toBeVisible()
      await page.getByRole('link', { name: 'Badges' }).click()
      await expect(page.getByRole('button', { name: 'Show all 31 badges' })).toBeVisible()
      assert.deepEqual(f.errors, [])
    } finally { await f.context.close() }
  })

  await run('a free preview never spends coins, equips a theme or loses the shop scroll position', async () => {
    const user = makeUser()
    const ids = ['classic', 'mono', 'ocean', 'sunset', 'royal', 'neon']
    user.progress.rewards = { balance: 45, themes: {
      equipped_theme: 'mono',
      themes: ids.map((id, i) => ({ id, price: [0, 30, 40, 60, 90, 120][i], owned: i < 2 })),
    } }
    const f = await fixture({ user })
    const { page } = f
    const writes = []
    await page.route('**/shop/**', route => {
      writes.push(route.request().url())
      return route.abort()
    })
    try {
      await page.setViewportSize({ width: 320, height: 640 })
      await page.goto(base)
      const shortcut = page.getByRole('button', { name: 'Theme Shop' })
      await expect(shortcut).toBeVisible()
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
      await shortcut.click()
      await expect(page.getByRole('link', { name: 'Shop', exact: true })).toHaveAttribute('aria-current', 'page')
      const shop = page.locator('#theme-shop')
      await expect(shop).toBeInViewport()
      await expect(shop.locator('.theme-card')).toHaveCount(6)
      await expect(shop.getByText('2 of 6 owned')).toBeVisible()
      await expect(shop.locator('[aria-current]')).toHaveAttribute('data-palette', 'mono')
      const trigger = page.getByRole('button', { name: /Preview Classic/ })
      await trigger.click()
      const dialog = page.getByRole('dialog')
      const skies = new Set()
      const savedMode = await page.evaluate(() => localStorage.getItem('stem_mode'))
      for (const id of ids) {
        const scene = dialog.locator('.campus-view')
        await expect(scene).toHaveAttribute('data-scene', id)
        const sky = await scene.evaluate(el => getComputedStyle(el).backgroundImage)
        skies.add(sky)
        const surface = await dialog.evaluate(el => getComputedStyle(el).backgroundColor)
        await dialog.getByRole('button', { name: 'Preview light mode' }).click()
        await expect(scene).not.toHaveCSS('background-image', sky)
        await expect(dialog).not.toHaveCSS('background-color', surface)
        await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark')
        await dialog.getByRole('button', { name: 'Preview dark mode' }).click()
        await expect(scene).toHaveCSS('background-image', sky)
        assert.equal(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth), true)
        await expect(page.locator('html')).toHaveAttribute('data-shop-theme', 'mono')
        if (id === 'ocean') {
          await expect(scene.locator('.theme-shoal').first()).toHaveCSS('animation-name', 'none')
          await page.emulateMedia({ reducedMotion: 'no-preference' })
          await expect(scene.locator('.theme-shoal').first()).toHaveCSS('animation-name', 'reef-swim')
          await page.emulateMedia({ reducedMotion: 'reduce' })
        }
        if (id !== 'neon') await page.keyboard.press('ArrowRight')
      }
      assert.equal(skies.size, ids.length)
      assert.equal(await page.evaluate(() => localStorage.getItem('stem_mode')), savedMode)
      await expect(dialog.getByRole('button', { name: /Buy for/ })).toBeDisabled()
      await expect(dialog.getByRole('status')).toContainText('75 KwizCoins more')
      await page.keyboard.press('Escape')
      await expect(trigger).toBeFocused()
      await expect(trigger).toBeInViewport()
      const shirt = shop.getByRole('button', { name: 'Try Lagoon uniform' })
      await shirt.click()
      await expect(dialog.locator('.shop-outfit [data-outfit=ocean] canvas')).toBeVisible()
      await dialog.getByRole('button', { name: 'Zoom in' }).click()
      await expect(dialog.locator('.outfit-stage')).toHaveAttribute('data-zoom', 'true')
      await page.keyboard.press('Escape')
      await expect(shirt).toBeFocused()
      assert.equal(await page.evaluate(() => localStorage.getItem('kwiz_shop_theme')), 'mono')
      assert.deepEqual(writes, [])
      await page.route('**/shop/equip', route => {
        writes.push(route.request().postDataJSON())
        user.progress.rewards.themes.equipped_theme = 'classic'
        return route.fulfill({ json: { status: 'equipped' } })
      })
      await trigger.click()
      await dialog.getByRole('button', { name: 'Equip Classic' }).click()
      await expect(page.locator('.profile-header .campus-view')).toHaveAttribute('data-scene', 'classic')
      assert.equal(await page.locator('html').getAttribute('data-shop-theme'), null)
      assert.equal(await page.evaluate(() => localStorage.getItem('kwiz_shop_theme')), null)
      assert.deepEqual(writes, [{ theme_id: 'classic' }])
      assert.deepEqual(f.errors, [])
    } finally { await f.context.close() }
  })

  await run('Journey puts the current topic first, lets the learner switch and never locks a completed topic', async () => {
    const f = await fixture({ user: makeUser() })
    const { page } = f
    const topics = Array.from({ length: 9 }, (_, i) => ({
      subject: 'Science', topic: 'Topic ' + (i + 1), mastered: i < 6,
      questions_answered: i < 7 ? 10 : 0, correct: i < 6 ? 9 : i === 6 ? 6 : 0,
      mastery_score: i < 6 ? 0.83 : i === 6 ? 0.58 : 0, today: 0, today_correct: 0,
    }))
    try {
      await page.setViewportSize({ width: 320, height: 640 })
      await page.route('**/quiz/learning*', route => route.fulfill({ json: {
        learner_id: 42, class_level: 'B4', today: new Date().toISOString().slice(0, 10),
        topics, subjects: [], reviewed: [], mistakes: [], activity: [],
      } }))
      await page.goto(base + '/learning?view=journey&subject=Science')
      await expect(page.locator('.journey-focus h2')).toHaveText('Topic 7')
      await expect(page.locator('.journey-mastery')).toContainText('58% mastery')
      await expect(page.locator('.journey-actions .learn-cta')).toBeInViewport({ ratio: 1 })
      await expect(page.locator('.learn-path li')).toHaveCount(9)
      await expect(page.locator('.trail-stop')).toHaveCount(5)
      await page.locator('.trail-stop').last().click()
      await expect(page.locator('.journey-focus h2')).toHaveText('Topic 9')
      await page.locator('.journey-select').first().click()
      await expect(page.locator('.journey-focus h2')).toHaveText('Topic 1')
      await expect(page.locator('.journey-actions .learn-cta')).toContainText('Review')
      await expect(page.locator('[aria-current=step]')).toContainText('Topic 7')
      assert.deepEqual(f.errors, [])
    } finally { await f.context.close() }
  })

  await run('results preserve original numbers, retry only eligible questions and keep the score fixed', async () => {
    const feedback = result.feedback.map((q, n) => n === 3 || n === 11
      ? { ...q, selected_index: 1, is_correct: false, points: 0 } : q)
    const round = { ...result, session_id: 71, correct: 10, total: 12, score: 100, accuracy: 10 / 12, feedback }
    const f = await fixture({ user: makeUser(), summary: {
      result: round, cfg, revisionItems: round.feedback.filter(q => !q.is_correct),
    } })
    const { page } = f
    try {
      const submissions = []
      page.on('request', r => { if (r.method() === 'POST') submissions.push(r.url()) })
      await page.setViewportSize({ width: 320, height: 640 })
      await page.goto(base + '/summary')
      const toggle = page.locator('.mistake-revision-toggle')
      await expect(toggle).toBeInViewport({ ratio: 1 })
      await expect(toggle).toContainText('Retry 2 questions')
      await expect(page.locator('.round-strip [data-result=missed]')).toHaveText(['4', '12'])
      await expect(page.locator('.review .rq-num').first()).toHaveText('4')
      await page.getByLabel('Answer order').selectOption('original')
      await expect(page.locator('.review .rq-num').first()).toHaveText('1')
      await toggle.click()
      await expect(page.locator('.revision-item')).toHaveCount(2)
      await page.locator('.revision-option').first().click()
      await expect(page.locator('.revision-progress')).toContainText('1 of 2 revised')
      await expect(page.locator('.big-score')).toHaveText('100')
      assert.deepEqual(submissions, [])
      assert.deepEqual(f.errors, [])
    } finally { await f.context.close() }
  })


  await run('each theme previews its own progress and victory without playing or spending', async () => {
    const user = makeUser()
    const ids = ['classic', 'mono', 'ocean', 'sunset', 'royal', 'neon']
    user.progress.rewards = { balance: 75, themes: { equipped_theme: 'neon',
      themes: ids.map((id, i) => ({ id, price: [0, 30, 40, 60, 90, 120][i], owned: i === 0 || i === 5 })),
    } }
    const f = await fixture({ user })
    const { page } = f
    const writes = []
    page.on('request', r => { if (r.method() === 'POST') writes.push(r.url()) })
    try {
      await page.setViewportSize({ width: 320, height: 660 })
      await page.goto(base + '/profile#theme-shop')
      await page.getByRole('button', { name: /Preview Classic/ }).click()
      const dialog = page.getByRole('dialog')
      const ribbons = new Set()
      const bursts = new Set()
      for (const id of ids) {
        await expect(dialog).toHaveAttribute('data-palette', id)
        await dialog.getByRole('button', { name: 'Trail', exact: true }).click()
        await expect(dialog.locator('.topic-trail')).toHaveAttribute('data-trail', id)
        await expect(dialog.locator('.trail-stone[data-complete]')).toHaveCount(2)
        await dialog.getByRole('button', { name: 'Quiz', exact: true }).click()
        await expect(dialog.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '3')
        ribbons.add(await dialog.locator('.progress-fill').evaluate(el => getComputedStyle(el).backgroundImage))
        await dialog.locator('.option').first().click()
        await expect(dialog.getByText('Try again', { exact: true })).toBeVisible()
        await dialog.locator('.option').last().click()
        await expect(dialog.getByText('Correct!', { exact: true })).toBeVisible()
        await dialog.getByRole('button', { name: 'Victory' }).click()
        await expect(dialog.locator('.theme-trophy')).toBeVisible()
        await expect(dialog.locator('.result-confetti')).toHaveCount(0)
        await page.emulateMedia({ reducedMotion: 'no-preference' })
        const burst = dialog.locator('.result-confetti')
        await expect(burst).toHaveAttribute('data-burst', id)
        bursts.add(await burst.locator('svg').first().evaluate(el => getComputedStyle(el).animationName))
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await expect(burst).toHaveCount(0)
        assert.ok(await dialog.evaluate(el => el.clientWidth >= el.scrollWidth))
        await dialog.getByRole('button', { name: 'Next theme' }).click()
      }
      assert.equal(ribbons.size, ids.length)
      assert.equal(bursts.size, ids.length)
      assert.deepEqual(writes, [])
      await expect(page.locator('.launch-shell')).toHaveAttribute('data-palette', 'neon')
      await expect(dialog.locator('.preview-wallet')).toContainText('75 KwizCoins')
      assert.deepEqual(f.errors, [])
    } finally { await f.context.close() }
  })

  await run('theme purchases and equip require server confirmation, survive reload and clear at logout', async () => {
    const user = makeUser()
    const ocean = { id: 'ocean', price: 40, owned: false }
    const rewards = { balance: 60, themes: {
      equipped_theme: 'classic', themes: [{ id: 'classic', price: 0, owned: true }, ocean],
    } }
    user.progress.rewards = rewards
    const f = await fixture({ user })
    const { page } = f
    const purchases = []
    const equips = []
    let rejectRead = false
    await page.route('**/auth/me', route => rejectRead
      ? route.fulfill({ status: 503, json: { detail: 'Temporary failure' } }) : route.fallback())
    await page.route('**/shop/purchase', route => {
      purchases.push(route.request().postDataJSON())
      ocean.owned = true
      rewards.balance = 20
      rejectRead = true
      return route.fulfill({ json: { status: 'purchased', balance: 20 } })
    })
    await page.route('**/shop/equip', route => {
      equips.push(route.request().postDataJSON())
      if (equips.length === 1) return route.fulfill({ status: 503, json: { detail: 'Temporary failure' } })
      rewards.themes.equipped_theme = equips.at(-1).theme_id
      return route.fulfill({ json: { status: 'equipped' } })
    })
    try {
      await page.goto(base + '/profile')
      await page.getByRole('link', { name: 'Shop', exact: true }).click()
      await page.getByRole('button', { name: /Preview Ocean/ }).click()
      const dialog = page.getByRole('dialog')
      await dialog.getByRole('button', { name: /Buy for 40 KwizCoins/ }).click()
      await expect(dialog.getByRole('button', { name: 'Refresh shop' })).toBeVisible()
      rejectRead = false
      await dialog.getByRole('button', { name: 'Refresh shop' }).click()
      await expect(dialog.locator('.preview-wallet')).toContainText('20 KwizCoins')
      assert.equal(purchases.length, 1)
      assert.equal(purchases[0].theme_id, 'ocean')
      assert.ok(purchases[0].idempotency_key.length > 0)
      assert.deepEqual(Object.keys(purchases[0]).sort(), ['idempotency_key', 'theme_id'])
      const equip = dialog.getByRole('button', { name: 'Equip Ocean' })
      await equip.click()
      await expect(dialog.getByRole('status')).toContainText('Could not equip Ocean')
      await expect(page.locator('.profile-header .campus-view')).toHaveAttribute('data-scene', 'classic')
      await equip.click()
      await expect(page.locator('.profile-header .campus-view')).toHaveAttribute('data-scene', 'ocean')
      await expect(page.locator('html')).toHaveAttribute('data-shop-theme', 'ocean')
      assert.deepEqual(equips, [{ theme_id: 'ocean' }, { theme_id: 'ocean' }])
      await page.goto(base)
      const shell = page.locator('.launch-shell')
      await expect(page.locator('.hero-stage .campus-view')).toHaveAttribute('data-scene', 'ocean')
      const before = await shell.evaluate(el => getComputedStyle(el).backgroundColor)
      await page.locator('.theme-toggle').click()
      await expect(shell).not.toHaveCSS('background-color', before)
      await expect(page.locator('html')).toHaveAttribute('data-shop-theme', 'ocean')
      await page.getByRole('button', { name: 'Log out', exact: true }).click()
      await expect(page.locator('.hero-stage .campus-view')).toHaveAttribute('data-scene', 'classic')
      await expect(page.getByRole('button', { name: 'Theme Shop' })).toHaveCount(0)
      assert.equal(await page.evaluate(() => localStorage.getItem('kwiz_shop_theme')), null)
      assert.deepEqual(f.errors, [])
    } finally { await f.context.close() }
  })
  await run('successful account deletion clears auth without logging out a deleted identity', async () => {
    const f = await fixture({ user: makeUser() })
    try {
      await f.page.goto(`${base}/settings`)
      await f.page.getByRole('button', { name: 'Security', exact: true }).click()
      await f.page.getByLabel('Enter password to confirm', { exact: true }).fill('isolated-test-password')
      await f.page.getByRole('checkbox', { name: /I understand this will permanently delete/ }).check()
      await f.page.getByRole('button', { name: 'Delete My Account', exact: true }).click()
      await expect(f.page.getByRole('button', { name: 'Play as Guest', exact: true })).toBeVisible()
      assert.equal(f.server.deleteCalls, 1)
      assert.equal(f.server.logoutCalls, 0)
      await f.page.reload()
      await expect(f.page.getByRole('button', { name: 'Play as Guest', exact: true })).toBeVisible()
      assert.deepEqual(f.errors, [])
    } finally { await f.context.close() }
  })
  console.log(`${passed} gameplay UI regressions passed (mocked local API; no production writes).`)
} finally {
  await browser.close()
}
