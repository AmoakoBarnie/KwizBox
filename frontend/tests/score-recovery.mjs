// Imported only by e2e-rust-gameplay.mjs, using its throwaway Rust + SQLite server.
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { expect } from '@playwright/test'

const config = { class_level: 'B5', subject: 'Mathematics' }
const viewport = { width: 375, height: 812 }
const settings = { viewport, reducedMotion: 'reduce', serviceWorkers: 'block' }
const password = 'isolated-scoring-123'
const result = page => page.evaluate(() => history.state.usr.result)
const headers = base => ({ Origin: base })

async function post(client, base, path, data) {
  const res = await client.post(base + path, { headers: headers(base), data })
  assert.equal(res.status(), 200, path + ' returned ' + res.status())
  return res.json()
}

async function duelRecovery(browser, base, afterCommit) {
  const host = await browser.newContext(settings)
  const rival = await browser.newContext(settings)
  try {
    const learner = await post(host.request, base, '/auth/register', {
      nickname: afterCommit ? 'Receipt host' : 'Retry host', class_level: 'B5', password,
    })
    const peer = await post(rival.request, base, '/auth/guest', {
      nickname: afterCommit ? 'Receipt rival' : 'Retry rival', class_level: 'B5',
    })
    const { code } = await post(host.request, base, '/quiz/challenge/create', config)
    const path = '/quiz/challenge/' + code
    // Start the two real players at Q12 via the ordinary locked-answer API.
    const [player, opponent] = await Promise.all([host, rival].map(async (ctx, index) => {
      const { questions } = await post(ctx.request, base, path + '/play', { action: 'resume' })
      for (const q of questions.slice(0, 11)) {
        await post(ctx.request, base, path + '/play', {
          action: 'answer', question_id: q.id, selected_index: index,
        })
      }
      const p = await ctx.newPage()
      await p.goto(base + '/quiz?challenge=' + code)
      await expect(p.locator('.qcount')).toHaveText('12/12')
      await expect(p.locator('.duel-strip.open')).toBeVisible()
      return p
    }))
    await player.locator('button.option').first().click()
    await expect(opponent.locator('.duel-rival-progress')).toContainText('12/12 · 12')
    const submissions = []
    await player.route(base + path + '/submit', async route => {
      submissions.push(route.request().postData())
      if (submissions.length > 1) return route.continue()
      if (afterCommit) {
        const saved = await route.fetch()
        assert.equal(saved.status(), 200)
      }
      await route.abort('failed')
    })
    // Hold only the private lookup so the checking state can be inspected.
    let held
    await player.route(base + path + '/compare', route => {
      if (route.request().headers()['x-duel-player'] !== String(learner.user.id) || held) return route.continue()
      held = route
    })
    await player.getByRole('button', { name: /See results/ }).click()
    await expect(player.getByRole('status', { name: 'Checking your result' })).toBeVisible()
    await expect.poll(() => Boolean(held)).toBe(true)
    await expect(player.locator('button.option').first()).toBeDisabled()
    await expect(player.locator('.next-btn')).toBeDisabled()
    const board = async () => {
      const response = await rival.request.get(base + path + '/compare')
      assert.equal(response.status(), 200, 'Compare returned ' + response.status())
      return response.json()
    }
    assert.equal((await board()).leaderboard.length, afterCommit ? 1 : 0)
    if (afterCommit) {
      // The rival can see a committed result while even the first check fails.
      await expect(opponent.locator('.duel-rival-progress')).toContainText('Finished · 12/12')
      await held.abort('failed')
      await player.getByRole('button', { name: 'Check result again' }).click()
      assert.equal(submissions.length, 1)
    } else {
      await expect(opponent.locator('.duel-rival-progress')).not.toContainText('Finished')
      await held.continue()
      await expect(player.getByRole('alert')).toContainText('answers are locked')
      await expect(opponent.locator('.duel-rival-progress')).not.toContainText('Finished')
      await player.getByRole('button', { name: 'Retry saving result' }).click()
    }
    await expect(player).toHaveURL(base + '/summary')
    assert.equal(submissions.length, afterCommit ? 1 : 2)
    assert.equal(new Set(submissions).size, 1)
    await expect(player.locator('.big-score')).toHaveText('120')
    await expect(player.locator('.unofficial-note')).toHaveCount(0)
    await expect(player.locator('.review')).toHaveCount(12)
    const official = await result(player)
    const rows = (await board()).leaderboard
    assert.equal(rows.length, 1)
    assert.equal(rows[0].user_id, learner.user.id)
    assert.equal(official._owner_id, learner.user.id)
    assert.equal(official.session_id, rows[0].session_id)
    assert.equal(official.accuracy, 1)
    assert.equal(official.streak, 12)
    assert.equal(rows[0].max_streak, 12)
    assert.equal(official.score, rows[0].score)
    await expect(opponent.locator('.duel-rival-progress')).toContainText('Finished · 12/12')
    await opponent.reload()
    await expect(opponent.locator('.duel-rival-progress')).toContainText('Finished · 12/12')
    await opponent.locator('button.option').nth(1).click()
    await opponent.locator('.next-btn').click()
    await expect(opponent).toHaveURL(base + '/summary')
    for (const page of [player, opponent]) {
      await expect(page.locator('.duel-points')).toHaveText(['120 pts', '0 pts'], { timeout: 15000 })
      await expect(page.locator('.unofficial-note')).toHaveCount(0)
    }
    assert.deepEqual((await board()).leaderboard.map(row => row.user_id), [learner.user.id, peer.user.id])
    await player.goto(base + '/quiz?challenge=' + code)
    await expect(player.locator('.big-score')).toHaveText('120')
    assert.equal(submissions.length, afterCommit ? 1 : 2)
    console.log('PASS Duo interruption ' + (afterCommit ? 'after save, including lost lookup' : 'before save, including identical retry') + ', rival refresh and one official result each')
  } finally {
    await Promise.all([host.close(), rival.close()])
  }
}

async function sharedBrowser(browser, base) {
  const ctx = await browser.newContext(settings)
  try {
    const picker = await ctx.newPage()
    const switcher = await ctx.newPage()
    await switcher.goto(base)
    const login = (path, nickname) => post(switcher.request, base, '/auth/' + path, {
      nickname, class_level: 'B5', ...(path !== 'guest' && { password }),
    })
    const initial = (await login('register', 'First account')).user
    let owner = initial
    const selection = base + '/choose-quiz?class_level=B5&subject=Mathematics'
    for (const [action, nickname] of [
      ['register', 'Second account'], ['logout'], ['guest', 'New visitor'],
      ['guest', 'Other visitor'], ['login', 'First account'],
    ]) {
      await picker.goto(selection)
      await expect(picker.locator('.start-btn')).toBeEnabled()
      if (owner) await expect.poll(async () => (await (await ctx.request.get(base + '/auth/me')).json()).id).toBe(owner.id)
      const next = action === 'logout' ? null : (await login(action, nickname)).user
      if (!next) assert.ok((await switcher.request.post(base + '/auth/logout', { headers: headers(base) })).ok())
      const issuance = picker.waitForResponse(base + '/quiz/pack')
      await picker.locator('.start-btn').click()
      const rejected = await issuance
      assert.equal(rejected.request().headers()['x-quiz-player'], String(owner?.id ?? 'anonymous'))
      assert.equal(rejected.status(), 409)
      assert.equal(rejected.headers()['x-quiz-attempt-id'], undefined)
      await expect(picker.getByRole('alert')).toContainText('account changed')
      await expect(picker.getByText(next ? 'Now playing as ' + nickname : 'You are signed out.')).toBeVisible()
      await expect(picker.locator('button.option')).toHaveCount(0)
      if (next) assert.equal((await (await ctx.request.get(base + '/auth/me')).json()).lifetime_score, 0)
      owner = next
    }
    assert.equal(owner.id, initial.id)
    await picker.getByRole('button', { name: 'Choose a quiz' }).click()
    await expect(picker).toHaveURL(base + '/play')
    await picker.goto(base + '/quiz?class_level=B5&subject=Mathematics&practice=short')
    await finish(picker, 5)
    const saved = await result(picker)
    assert.equal(saved._owner_id, initial.id)
    assert.ok(saved.score > 0)
    await expect(picker.locator('.review')).toHaveCount(5)
    await picker.reload()
    await expect(picker.locator('.big-score')).toHaveText(String(saved.score))
    const visitor = (await login('guest', 'Scoring visitor')).user
    await picker.reload()
    await expect(picker.locator('.big-score')).toHaveCount(0)
    await picker.goto(base + '/quiz?class_level=B5&subject=Mathematics&practice=short')
    await finish(picker, 5)
    assert.equal((await result(picker))._owner_id, visitor.id)
    await expect(picker.locator('.review')).toHaveCount(5)
    console.log('PASS account switches, logout, anonymous to guest, guest replacement, verified Free Play review and credit')
  } finally { await ctx.close() }
}

async function finish(page, count) {
  for (let i = 1; i <= count; i++) {
    await expect(page.locator('.qcount')).toHaveText(i + '/' + count)
    const checked = page.waitForResponse(res => res.url().endsWith('/quiz/check'))
    await page.locator('button.option').first().click()
    const response = await checked
    if (response.status() === 429) {
      // Two robots share one IP. Respect the server's 30 checks/minute
      // window and exercise the original choice through the normal retry.
      const retry = page.getByRole('button', { name: 'Retry answer check' })
      await expect(retry).toBeVisible()
      console.log('Waiting for the one-minute answer-check window before retrying')
      await delay(61000)
      await retry.click()
    } else {
      assert.equal(response.status(), 200)
    }
    await page.locator('.next-btn').click()
  }
  await expect(page).toHaveURL(/\/summary$/)
}

async function daily(browser, base) {
  const ctx = await browser.newContext(settings)
  try {
    await post(ctx.request, base, '/auth/register', { nickname: 'Daily account', class_level: 'B5', password })
    const pages = await Promise.all([ctx.newPage(), ctx.newPage()])
    const open = async p => {
      await p.goto(base + '/choose-quiz?daily=true&class_level=B5&subject=Mathematics')
      const response = p.waitForResponse(base + '/quiz/pack')
      await p.locator('.start-btn').click()
      const pack = await response
      assert.equal(pack.status(), 200)
      return (await pack.json()).map(q => q.id)
    }
    const [a, b] = await Promise.all(pages.map(open))
    assert.deepEqual(a, b)
    assert.equal(a.length, 12)
    await Promise.all(pages.map(p => finish(p, 12)))
    const rounds = await Promise.all(pages.map(result))
    assert.deepEqual(rounds.map(r => r.daily_practice).sort(), [false, true])
    const credit = rounds.find(r => !r.daily_practice).score
    assert.ok(credit > 0)
    const practice = pages[rounds.findIndex(r => r.daily_practice)]
    await expect(practice.locator('.summary-offline-banner')).toContainText('Daily practice')
    await expect(practice.locator('.big-score')).toHaveText('0')
    await expect(practice.locator('.review')).toHaveCount(12)
    assert.deepEqual(await open(practice), a)
    await expect(practice.getByText(/You already scored this selection/)).toBeVisible()
    await finish(practice, 12)
    await expect(practice.locator('.big-score')).toHaveText('0')
    const me = await (await ctx.request.get(base + '/auth/me')).json()
    assert.equal(me.lifetime_score, credit)
    assert.equal(me.total_questions, 12)
    console.log('PASS Daily 12 of 36, two tabs and repeat via picker, one credited round of ' + credit + ' points')
  } finally { await ctx.close() }
}

export async function scoreRecovery(browser, base) {
  assert.equal(new URL(base).hostname, '127.0.0.1')
  // Space the two-player scenarios around the quiz checks. Each browser
  // shares the loopback IP's normal one-minute comparison limit.
  await sharedBrowser(browser, base)
  await duelRecovery(browser, base, false)
  await daily(browser, base)
  await duelRecovery(browser, base, true)
}
