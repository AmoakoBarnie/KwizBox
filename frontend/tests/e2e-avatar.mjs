// End-to-end wardrobe check. Starts a disposable Rust app on loopback.
// Usage after building the frontend and Rust binaries: node tests/e2e-avatar.mjs
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm, access } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as wait } from 'node:timers/promises'
import { chromium, expect } from '@playwright/test'

const frontend = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const backend = resolve(frontend, '../backend-rust')
const binary = resolve(process.env.KWIZBOX_RUST_BINARY || join(backend, 'target/debug/kwizbox-backend'))
await access(binary)
await access(join(frontend, 'dist/index.html'))
const temp = await mkdtemp(join(tmpdir(), 'kwizbox-avatar-'))
const database = join(temp, 'test.sqlite')
const sql = stmt => execFileSync(process.env.PYTHON || 'python3', ['-c',
  'import sqlite3,sys;db=sqlite3.connect(sys.argv[1]);print(db.execute(sys.argv[2]).fetchone());db.commit()',
  database, stmt], { encoding: 'utf8' }).trim()
let server, browser, page
const shot = async name => {
  if (process.env.AVATAR_QA) await page.screenshot({ path: join(process.env.AVATAR_QA, name + '.png'), fullPage: true })
}
try {
  const socket = createServer()
  socket.listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const port = socket.address().port
  await new Promise(resolve => socket.close(resolve))
  const base = 'http://127.0.0.1:' + port
  server = spawn(binary, [], { cwd: backend, env: {
    ...process.env, PORT: String(port), JWT_SECRET: randomBytes(32).toString('hex'),
    DATABASE_URL: 'sqlite://' + database, ENABLE_FOREIGN_KEYS: 'true', ALLOWED_ORIGINS: base,
    FRONTEND_DIST: join(frontend, 'dist'), STATIC_QUESTIONS_DIR: temp,
    KWIZBOX_REWARDS_ENABLED: '1', RUST_LOG: 'error',
  }, stdio: ['ignore', 'ignore', 'inherit'] })
  for (let i = 0; i <= 100; i++) {
    if (await fetch(base + '/health').then(r => r.ok).catch(() => false)) break
    assert.ok(i < 100 && server.exitCode == null, 'Isolated server failed to start')
    await wait(100)
  }
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--no-sandbox', '--disable-webgl'],
  })
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  await ctx.route('**/*', r => new URL(r.request().url()).origin === base ? r.continue() : r.abort())
  await ctx.addInitScript(() => localStorage.setItem('stem_mute', '1'))
  const created = await ctx.request.post(base + '/auth/register', {
    headers: { Origin: base }, data: { nickname: 'Wardrobe fixture', password: 'local-test-player', class_level: 'B7' },
  })
  assert.equal(created.status(), 200)
  sql("INSERT INTO reward_transactions (user_id,event_key,kind,amount,rules_version,created_at) SELECT id,'demo','first_correct',140,1,1 FROM users WHERE nickname='Wardrobe fixture'")
  const me = async () => (await ctx.request.get(base + '/auth/me')).json()
  const balance = () => sql('SELECT SUM(amount) FROM reward_transactions')
  page = await ctx.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  const button = name => page.getByRole('button', { name, exact: true })
  const avatar = page.locator('.dress-model .mascot-3d')
  // A reduced-motion pose is stable. Check the pixels as well as the
  // selected options so the old fixed-appearance behaviour cannot pass.
  const picture = () => avatar.locator('canvas').evaluate(canvas => {
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
    let hash = 0
    for (const pixel of new Uint32Array(pixels.buffer)) hash = (Math.imul(hash, 31) + pixel) | 0
    return hash
  })
  async function wear(name) {
    const response = page.waitForResponse(r => r.url().endsWith('/auth/me/avatar') && r.request().method() === 'PATCH')
    await button(name).click()
    assert.equal((await response).status(), 200)
    await expect(page.locator('.dress-save')).toHaveText('Auto-saved')
  }
  await page.goto(base + '/profile#avatar')
  await expect(avatar.locator('canvas[data-renderer="software"]')).toBeVisible({ timeout: 12000 })
  await shot('app-start')
  await wear('Girl')
  for (const [tab, name] of [['Hair','Twin puffs'], ['Hats','Kente cap'], ['Extras','Glasses'], ['Skin','Deep']]) {
    await button(tab).click()
    const previous = await picture()
    await wear(name)
    await expect.poll(picture).not.toBe(previous)
  }
  await shot('app-selected')
  const original = await picture()
  await button('Turn left').click()
  await expect.poll(picture).not.toBe(original)
  await button('Turn right').click()
  await expect.poll(picture).toBe(original)
  await page.route('**/auth/me/avatar', route => route.fulfill({
    status: 503, json: { detail: 'Please retry' },
  }), { times: 1 })
  await button('Warm').click()
  await expect(page.locator('.dress-save')).toHaveText('Couldn’t save')
  await expect.poll(picture).toBe(original)
  assert.equal((await me()).avatar.skin, 'deep')
  await wear('Light')
  await wear('Undo')
  await expect.poll(picture).toBe(original)
  await button('Uniform').click()
  await button('Sunrise, try on').click()
  await expect.poll(picture).not.toBe(original)
  await button('Cancel').click()
  await expect.poll(picture).toBe(original)
  console.log('PASS visible changes, rotation, save failure recovery, undo and cancellation')
  await button('Lagoon, try on').click()
  await expect(avatar).toHaveAttribute('data-outfit', 'ocean')
  assert.equal((await me()).avatar.outfit, 'classic')
  assert.equal(balance(), '(140,)')
  await page.locator('.dress-buy').click()
  const modal = page.getByRole('dialog')
  await expect(modal).toBeVisible()
  await expect(modal.locator('[data-outfit="ocean"] canvas')).toBeVisible()
  await shot('app-shop')
  assert.equal(balance(), '(140,)')
  await modal.getByRole('button', { name: /Buy for/ }).click()
  await modal.getByRole('button', { name: 'Wear Lagoon' }).click()
  await expect(avatar).toHaveAttribute('data-outfit', 'ocean')
  await page.reload()
  await expect(avatar.locator('canvas')).toBeVisible()
  assert.deepEqual((await me()).avatar, { gender:'female', hair:'puffs', skin:'deep', hat:'kente_cap', accessory:'glasses', outfit:'ocean' })
  assert.equal(balance(), '(100,)')
  console.log('PASS free try-on, real theme purchase, independent outfit and all six fields persisted')
  await shot('app-reload')
  for (const width of [320, 390, 920]) {
    await page.setViewportSize({ width, height: 844 })
    for (const tab of ['Hair','Hats','Extras','Skin','Uniform']) {
      await button(tab).click()
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), tab + ' overflow at ' + width)
    }
  }
  await shot('app-wide')
  await wear('Shuffle')
  assert.ok(['classic','forest','cocoa','ocean'].includes((await me()).avatar.outfit))
  await wear('Undo')
  assert.equal((await me()).avatar.outfit, 'ocean')
  await wear('Forest')
  await wear('Lagoon')
  assert.equal(balance(), '(100,)')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto(base + '/settings')
  await expect(page.locator('[data-outfit="ocean"][data-hat="kente_cap"] canvas').first()).toBeVisible()
  await page.goto(base + '/')
  await expect(page.locator('[data-outfit="ocean"] canvas').first()).toBeVisible()
  await wait(500)
  await shot('app-home')
  assert.deepEqual(errors, [])
  console.log('PASS 3 widths, re-wear without debit, settings and animated home avatar')
} catch (error) {
  if (page) await shot('app-error')
  throw error
} finally {
  await browser?.close()
  if (server && server.exitCode == null) {
    server.kill()
    await once(server,'exit').catch(() => {})
  }
  await rm(temp, { recursive:true, force:true })
}
