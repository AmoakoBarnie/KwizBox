// Browser regression for BUG-036/038/039/040/041/049/050/051.
// All API responses are isolated fixtures. Refuse non-local origins so this
// diagnostic cannot create accounts or submit scores in a deployed app.
import assert from 'node:assert/strict'
import { stat } from 'node:fs/promises'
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
  const context = await browser.newContext({ viewport: { width: 412, height: 915 }, reducedMotion: 'reduce' })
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
    Mathematics: { B4: { Numbers: ['Addition'] } },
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
  await run('mobile landing controls and glows fit the screen in both themes', async () => {
    const f = await fixture({ user: makeUser() })
    try {
      await f.page.goto(base)
      await expect(f.page.getByRole('button', { name: 'My Progress' })).toBeVisible()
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
      await expect(f.page.locator('.mascot-3d[data-stage="shs"][data-model="male"] canvas')).toHaveCount(2, { timeout: 15000 })
      await expect(f.page.getByRole('button', { name: /2D/ })).toHaveCount(0)
      await f.page.getByRole('button', { name: /Girl/ }).click()
      await expect(f.page.locator('.mascot-3d[data-stage="shs"][data-model="female"] canvas')).toHaveCount(2, { timeout: 15000 })
      assert.deepEqual(f.server.user.avatar, { ...avatar, gender: 'female' })
      assert.deepEqual(f.errors, [])
    } finally { await f.context.close() }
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
      await checkNotice(f.page.locator('.popup-panel form'))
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
      await expect(f.page.locator('.share-stat').filter({ hasText: 'Best Streak' }).locator('.share-stat-num')).toHaveText('12')
      await f.page.getByRole('button', { name: 'Copy Text', exact: false }).click()
      const shared = await f.page.evaluate(() => window.__copiedResult)
      assert.match(shared, /BEST STREAK: 12/)
      assert.doesNotMatch(shared, /[\p{Emoji_Presentation}\uFE0F]/u)
      assert.match(shared, /Play now: https:\/\/kwizbox-gh\.fly\.dev\//)
      const downloadPromise = f.page.waitForEvent('download')
      await f.page.getByRole('button', { name: 'Save PNG', exact: false }).click()
      const download = await downloadPromise
      assert.match(download.suggestedFilename(), /\.png$/)
      assert.ok((await stat(await download.path())).size > 1000)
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
  console.log(`${passed}/13 gameplay UI regressions passed (mocked local API; no production writes).`)
} finally {
  await browser.close()
}
