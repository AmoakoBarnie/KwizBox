// M3 offline regression using disposable API fixtures. The browser serves a
// local shell to model bundled Android startup; this is not a device APK test.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { expect } from '@playwright/test'

const base = process.argv[2] || 'http://127.0.0.1:5186'
if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(base).hostname)) {
  throw new Error('Offline regression requires a disposable loopback frontend')
}
const blockWasm = process.env.M3_TEST_WASM_BLOCKED === '1'
const allowWebgl = process.env.M3_TEST_WEBGL === '1' || blockWasm
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
  args: ['--no-sandbox', ...(allowWebgl ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [])],
})
const context = await browser.newContext({ viewport: { width: 412, height: 915 }, reducedMotion: 'reduce' })
const requestsWhileOffline = []
const pageErrors = []
const unexpectedNetwork = []
let offlinePhase = false
let failMedia = false
let downloadOrigin
const questions = [
  { id: 1, question: 'How many sides does a triangle have?', options: ['3', '4'], answer_index: 0,
    difficulty: 'Easy', topic: 'Shapes', explanation: 'A triangle has three sides.',
    image_url: '/media/questions/m3-fixture.svg' },
  { id: 2, question: 'One plus one?', options: ['2', '3'], answer_index: 0,
    difficulty: 'Easy', topic: 'Numbers', explanation: 'One plus one equals two.' },
]
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><path d="M50 5 L95 95 L5 95 Z" fill="green"/></svg>'
let passed = 0
const check = message => { passed++; console.log(`PASS ${message}`) }

await context.addInitScript(({ allowWebgl, blockWasm }) => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get() {
    try { return localStorage.getItem('__m3_offline') !== '1' } catch { return true }
  } })
  try { localStorage.setItem('stem_mute', '1') } catch {}
  if (blockWasm) {
    WebAssembly.compile = () => {
      window.__m3WasmProbeDenied = true
      return Promise.reject(new Error('Synthetic older-WebView WASM policy denial'))
    }
  }
  const original = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
    return !allowWebgl && String(kind).includes('webgl') ? null : original.call(this, kind, ...args)
  }
}, { allowWebgl, blockWasm })
context.on('page', page => {
  page.on('pageerror', error => pageErrors.push({
    message: error.message, stack: error.stack, url: page.url(),
  }))
  page.on('websocket', socket => {
    if (offlinePhase && new URL(socket.url()).pathname.startsWith('/ws/duel/')) {
      requestsWhileOffline.push(`WS ${socket.url()}`)
    }
  })
})
await context.route('**/*', route => {
  const url = new URL(route.request().url())
  if (url.origin === new URL(base).origin) return route.continue()
  unexpectedNetwork.push(`${route.request().method()} ${url.origin}${url.pathname}`)
  return route.abort()
})
await context.routeWebSocket('**/ws/duel/**', socket => {
  unexpectedNetwork.push(`WS ${new URL(socket.url()).pathname}`)
  socket.close()
})
await context.route('https://fonts.googleapis.com/**', route => route.abort())
await context.route('https://fonts.gstatic.com/**', route => route.abort())
await context.route(/\/(auth|curriculum)\/|\/quiz\/(pack|check|submit|offline-pack|challenge)/, async route => {
  const request = route.request()
  const url = new URL(request.url())
  if (offlinePhase) {
    requestsWhileOffline.push(`${request.method()} ${url.pathname}`)
    return route.abort()
  }
  if (request.method() === 'OPTIONS') {
    return route.fulfill({ status: 204, headers: {
      'Access-Control-Allow-Origin': new URL(base).origin,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Headers': 'content-type',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    } })
  }
  const headers = { 'Access-Control-Allow-Origin': new URL(base).origin, 'Access-Control-Allow-Credentials': 'true' }
  if (url.pathname === '/auth/me') return route.fulfill({ status: 401, headers, json: { detail: 'Not authenticated' } })
  if (url.pathname === '/curriculum/topics') {
    return route.fulfill({ headers, json: { Mathematics: { B4: { Shapes: ['Triangles'] } } } })
  }
  if (url.pathname === '/quiz/offline-pack') {
    downloadOrigin = url.origin
    return route.fulfill({ headers, json: failMedia
      ? questions.map(question => question.image_url ? { ...question, image_url: '/media/questions/m3-failure.svg' } : question)
      : questions })
  }
  throw new Error(`Unexpected API request ${request.method()} ${url.pathname}`)
})
await context.route('**/media/questions/m3-*.svg', route => {
  if (offlinePhase) {
    requestsWhileOffline.push(`GET ${new URL(route.request().url()).pathname}`)
    return route.abort()
  }
  return route.fulfill({ status: failMedia ? 503 : 200, contentType: failMedia ? 'text/html' : 'image/svg+xml',
    headers: { 'Access-Control-Allow-Origin': new URL(base).origin }, body: failMedia ? '<h1>Unavailable</h1>' : svg })
})

async function readPack(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open('kwizbox-offline-practice', 1)
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const request = db.transaction('packs').objectStore('packs').get('active')
      request.onsuccess = () => { db.close(); resolve(request.result?.pack) }
      request.onerror = () => { db.close(); reject(request.error) }
    }
  }))
}

try {
  let page = await context.newPage()
  await page.goto(`${base}/choose-quiz?offline=true&class_level=B4&subject=Mathematics`)
  if (blockWasm) {
    await expect(page.locator('.mascot-3d[data-anim]').first()).toBeVisible({ timeout: 20000 })
    assert.equal(await page.locator('[data-mascot-unavailable=decoder]').count(), 0)
    assert.ok(!await page.evaluate(() => window.__m3WasmProbeDenied))
    check('Android loads a bundled animated mascot without runtime WASM compilation')
  } else if (allowWebgl) {
    await expect(page.locator('.mascot-3d[data-anim]').first()).toBeVisible({ timeout: 20000 })
    check('default 3D mascot decodes its bundled model and starts an animation under the shipped CSP')
    // Rapid preference changes can unmount Canvas while its separate React
    // renderer is still committing. Exercise that lifecycle before proceeding
    // through the real route changes below, without suppressing page errors.
    await page.evaluate(async () => {
      const style = value => {
        localStorage.setItem('kwiz_mascot_style', value)
        window.dispatchEvent(new CustomEvent('kwizbox:mascot-style', { detail: value }))
      }
      for (let i = 0; i < 4; i++) {
        style('2d')
        await new Promise(requestAnimationFrame)
        style('3d')
        await new Promise(requestAnimationFrame)
      }
    })
    await expect(page.locator('.mascot-3d[data-anim]').first()).toBeVisible({ timeout: 20000 })
    assert.deepEqual(pageErrors, [])
    check('3D animation survives rapid display-style unmounts and remounts without renderer errors')
  }
  const save = page.getByRole('button', { name: 'Save for offline', exact: true })
  await expect(save).toBeEnabled()
  await save.click()
  await expect(page.getByRole('button', { name: /Practise offline/ })).toBeVisible()
  const saved = await readPack(page)
  assert.equal(saved.questions[0].image_url, `${downloadOrigin}/media/questions/m3-fixture.svg`)
  assert.match(saved.media_cache, /^kwizbox-offline-media-/)
  check('complete pack is activated with a canonical API image and its own cache')

  failMedia = true
  await page.getByRole('button', { name: 'Save current selection', exact: true }).click()
  await expect(page.locator('.offline-practice-status')).toContainText('Could not save an offline pack')
  assert.deepEqual(await readPack(page), saved)
  check('failed replacement preserves the exact prior IndexedDB pack')

  await page.evaluate(() => localStorage.setItem('__m3_offline', '1'))
  await page.close()
  offlinePhase = true
  page = await context.newPage()
  // The local shell is intentionally still served. All APIs are unavailable,
  // and navigator.onLine is false before React mounts.
  await page.goto(base)
  await page.getByRole('button', { name: 'Offline Practice', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Practise offline', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Practise offline', exact: true }).click()
  await expect(page.locator('button.option').first()).toBeVisible()
  const image = page.locator('.q-image')
  await expect(image).toHaveAttribute('src', /^blob:/)
  await expect.poll(() => image.evaluate(element => element.complete && element.naturalWidth > 0)).toBe(true)
  check('reopened local shell offers practice without login and reads image pixels from Cache Storage')

  for (let i = 0; i < questions.length; i++) {
    await page.locator('button.option').first().click()
    await expect(page.locator('.next-btn')).toBeVisible()
    await page.locator('.next-btn').click()
  }
  await expect(page.locator('.summary-offline-banner')).toBeVisible()
  const result = await page.evaluate(() => JSON.parse(localStorage.getItem('kwizbox_last_result')))
  assert.equal(result.offline, true)
  assert.equal(result.session_id, 0)
  assert.equal(result.correct, questions.length)
  assert.equal(await page.getByRole('button', { name: /Leaderboard/ }).count(), 0)
  assert.deepEqual(requestsWhileOffline, [])
  check('practice finishes locally with zero auth, quiz, curriculum or media API requests')

  await page.evaluate(async name => { await caches.delete(name) }, saved.media_cache)
  await page.goto(`${base}/quiz?offline=true&challenge=ABC123`)
  await expect(page.getByText('A saved image is missing. Reconnect and download this pack again.')).toBeVisible()
  assert.deepEqual(requestsWhileOffline, [])
  check('evicted media produces a visible recovery message without network fallback')
  assert.deepEqual(pageErrors, [])
  assert.deepEqual(unexpectedNetwork, [])
  check('no uncaught browser errors or unmocked external network requests')
} finally {
  await browser.close()
}
console.log(`${passed} M3 offline browser checks passed (local-shell model, not Android device acceptance)`)
