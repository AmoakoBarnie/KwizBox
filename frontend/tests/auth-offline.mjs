// BUG-035 auth races: exercise the real React AuthProvider with deliberately
// reordered fixture responses. Connectivity hints are controlled so an older
// response can arrive after an offline event. The separate offline-start suite
// tests real network loss, emitted workers and browser-process cold starts.
// No deployed URL, live database or extra package is accepted by this runner.
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer, transformWithEsbuild } from 'vite'
import { chromium } from 'playwright'
import { expect } from '@playwright/test'

const root = fileURLToPath(new URL('../', import.meta.url))
const probeId = '\0kwizbox-auth-probe.jsx'
const probeSource = `
import React from 'react'
import { createRoot } from 'react-dom/client'
import { AuthProvider, useAuth } from '/src/auth.jsx'
function Probe() {
  const auth = useAuth()
  return <main>
    <output id="identity">{auth.user?.nickname || 'anonymous'}</output>
    <output id="loading">{String(auth.loading)}</output>
    <output id="logout-error">{auth.logoutError}</output>
    <button onClick={() => auth.login({nickname:'New learner',password:'fixture-only-password'}).catch(() => {})}>Login</button>
    <button onClick={() => auth.logout().catch(() => {})}>Logout</button>
    <button onClick={() => auth.refreshUser().catch(() => {})}>Refresh</button>
  </main>
}
createRoot(document.getElementById('root')).render(<AuthProvider><Probe /></AuthProvider>)
`
const learner = { id: 1, nickname: 'Verified learner', is_guest: false, class_level: 'B4' }
const nextLearner = { ...learner, id: 2, nickname: 'New learner' }
const unmocked = []
const contexts = new Set()
let browser
let server
let base
let passed = 0

async function fixture({ online = true, initial = learner } = {}) {
  const context = await browser.newContext({ serviceWorkers: 'block' })
  contexts.add(context)
  context.on('close', () => contexts.delete(context))
  const state = { user: initial, holdMe: false, pending: [], meCalls: 0,
    logoutCalls: 0, failLogout: false, holdLogout: false, pendingLogout: null, unexpected: [] }
  await context.addInitScript(value => {
    window.__authTestOnline = value
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => window.__authTestOnline })
    // A local identity must never be used as proof of a server session.
    localStorage.setItem('kwizbox_user', JSON.stringify({ nickname: 'Unverified cached identity' }))
  }, online)
  await context.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin !== new URL(base).origin) {
      state.unexpected.push('External request')
      return route.abort()
    }
    if (!url.pathname.startsWith('/auth/')) return route.continue()
    const json = (value, status = 200) => route.fulfill({ status, json: value })
    if (url.pathname === '/auth/me' && request.method() === 'GET') {
      state.meCalls++
      const snapshot = state.user ? { ...state.user } : null
      if (state.holdMe) { state.pending.push({ route, snapshot }); return }
      return snapshot ? json(snapshot) : json({ detail: 'Not authenticated' }, 401)
    }
    if (url.pathname === '/auth/login' && request.method() === 'POST') {
      state.user = nextLearner
      return json({ user: nextLearner })
    }
    if (url.pathname === '/auth/logout' && request.method() === 'POST') {
      state.logoutCalls++
      if (state.failLogout) return json({ detail: 'Temporary network failure' }, 503)
      if (state.holdLogout) { state.pendingLogout = route; return }
      state.user = null
      return json({ detail: 'logged out' })
    }
    state.unexpected.push(`${request.method()} ${url.pathname}`)
    return json({ detail: 'Unmocked auth request' }, 501)
  })
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(`${base}/__auth-probe`)
  await expect(page.locator('#loading')).toHaveText('false')
  return { context, page, state, errors }
}

async function connectivity(page, online) {
  await page.evaluate(value => {
    window.__authTestOnline = value
    window.dispatchEvent(new Event(value ? 'online' : 'offline'))
  }, online)
}

async function releaseMe(fixture, index = 0) {
  const pending = fixture.state.pending.splice(index, 1)[0]
  assert.ok(pending, 'The race must actually have a pending server response')
  const response = fixture.page.waitForResponse(value => value.url() === `${base}/auth/me`)
  await pending.route.fulfill({ status: pending.snapshot ? 200 : 401,
    json: pending.snapshot || { detail: 'Not authenticated' } })
  await (await response).finished()
  // Give fetch/body parsing, React updates and the next paint a chance to run
  // before asserting that an obsolete response did not restore an identity.
  await fixture.page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
}

async function scenario(name, run) {
  const f = await fixture(run.options)
  try {
    await run(f)
    assert.deepEqual(f.errors, [], 'No uncaught React/browser errors')
    assert.deepEqual(f.state.unexpected, [], 'All API traffic used fixtures')
    passed++
    console.log(`PASS ${name}`)
  } finally { await f.context.close() }
}

try {
  server = await createServer({
    root, define: { 'import.meta.env.VITE_API_URL': JSON.stringify('') },
    server: { host: '127.0.0.1', port: 0, strictPort: true, open: false, hmr: false },
    plugins: [{
      name: 'isolated-auth-probe',
      configResolved(config) { config.server.proxy = {} },
      resolveId(id) { if (id === '/__auth-probe.jsx') return probeId },
      async load(id) {
        if (id === probeId) return (await transformWithEsbuild(probeSource,
          'kwizbox-auth-probe.jsx', { loader: 'jsx', jsx: 'automatic' })).code
      },
      configureServer(vite) {
        vite.middlewares.use(async (request, response, next) => {
          const path = new URL(request.url, 'http://127.0.0.1').pathname
          if (path === '/__auth-probe') {
            const html = await vite.transformIndexHtml('/__auth-probe', '<html><head></head><body><div id="root"></div><script type="module" src="/__auth-probe.jsx"></script></body></html>')
            response.writeHead(200, { 'Content-Type': 'text/html' })
            response.end(html)
            return
          }
          if (/^\/(?:auth|api|admin|curriculum|health|quiz|ws)(?:\/|$)/.test(path)) {
            unmocked.push(`${request.method} ${path}`)
            response.writeHead(501, { 'Content-Type': 'application/json' })
            response.end(JSON.stringify({ detail: 'Unmocked test request; no backend enabled' }))
            return
          }
          next()
        })
      },
    }],
  })
  await server.listen()
  const address = server.httpServer.address()
  assert.equal(address.address, '127.0.0.1')
  base = `http://127.0.0.1:${address.port}`
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--no-sandbox'], headless: true })

  const offlineStart = async f => {
    assert.equal(f.state.meCalls, 0, 'Offline startup must not request a session')
    await expect(f.page.locator('#identity')).toHaveText('anonymous')
    await f.page.getByRole('button', { name: 'Refresh', exact: true }).click()
    await f.page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.equal(f.state.meCalls, 0, 'An optional progress refresh must also stay offline')
    f.state.holdMe = true
    await connectivity(f.page, true)
    await expect.poll(() => f.state.pending.length).toBe(1)
    await expect(f.page.locator('#identity')).toHaveText('anonymous')
    await expect(f.page.locator('#loading')).toHaveText('false')
    await releaseMe(f)
    await expect(f.page.locator('#identity')).toHaveText(learner.nickname)
  }
  offlineStart.options = { online: false }
  await scenario('offline startup never trusts local identity; reconnect validates without restarting initial loading', offlineStart)

  await scenario('offline transition invalidates an older successful session response', async f => {
    f.state.holdMe = true
    await f.page.getByRole('button', { name: 'Refresh', exact: true }).click()
    await expect.poll(() => f.state.pending.length).toBe(1)
    await connectivity(f.page, false)
    await expect(f.page.locator('#identity')).toHaveText('anonymous')
    await releaseMe(f)
    await expect(f.page.locator('#identity')).toHaveText('anonymous')
  })

  await scenario('a later failed reconnect wins over an older successful reconnect', async f => {
    f.state.holdMe = true
    await connectivity(f.page, true)
    await expect.poll(() => f.state.pending.length).toBe(1)
    f.state.user = null
    await connectivity(f.page, true)
    await expect.poll(() => f.state.pending.length).toBe(2)
    await releaseMe(f, 1)
    await expect(f.page.locator('#identity')).toHaveText('anonymous')
    await releaseMe(f)
    await expect(f.page.locator('#identity')).toHaveText('anonymous')
  })

  await scenario('a successful login cannot be overwritten by an older reconnect response', async f => {
    f.state.holdMe = true
    await connectivity(f.page, true)
    await expect.poll(() => f.state.pending.length).toBe(1)
    await f.page.getByRole('button', { name: 'Login', exact: true }).click()
    await expect(f.page.locator('#identity')).toHaveText(nextLearner.nickname)
    await releaseMe(f)
    await expect(f.page.locator('#identity')).toHaveText(nextLearner.nickname)
  })

  await scenario('a session response begun during logout cannot resurrect a revoked identity', async f => {
    f.state.holdLogout = true
    await f.page.getByRole('button', { name: 'Logout', exact: true }).click()
    await expect.poll(() => Boolean(f.state.pendingLogout)).toBe(true)
    f.state.holdMe = true
    await connectivity(f.page, true)
    await expect.poll(() => f.state.pending.length).toBe(1)
    await f.state.pendingLogout.fulfill({ json: { detail: 'logged out' } })
    await expect(f.page.locator('#identity')).toHaveText('anonymous')
    await releaseMe(f)
    await expect(f.page.locator('#identity')).toHaveText('anonymous')
  })

  await scenario('offline and reconnect events cannot cancel a confirmed pending logout', async f => {
    f.state.holdLogout = true
    await f.page.getByRole('button', { name: 'Logout', exact: true }).click()
    await expect.poll(() => Boolean(f.state.pendingLogout)).toBe(true)
    await connectivity(f.page, false)
    await expect(f.page.locator('#identity')).toHaveText('anonymous')
    // The server still sees the old cookie before revocation has committed.
    const recheck = f.page.waitForResponse(value => value.url() === `${base}/auth/me`)
    await connectivity(f.page, true)
    await (await recheck).finished()
    await expect(f.page.locator('#identity')).toHaveText(learner.nickname)
    // Leave another old successful read in flight when logout completes.
    f.state.holdMe = true
    await connectivity(f.page, true)
    await expect.poll(() => f.state.pending.length).toBe(1)
    await f.state.pendingLogout.fulfill({ json: { detail: 'logged out' } })
    await expect(f.page.locator('#identity')).toHaveText('anonymous')
    await releaseMe(f)
    await expect(f.page.locator('#identity')).toHaveText('anonymous')
  })

  await scenario('failed logout retains identity and reports failure; a confirmed retry clears it', async f => {
    f.state.failLogout = true
    await f.page.getByRole('button', { name: 'Logout', exact: true }).click()
    await expect(f.page.locator('#logout-error')).toContainText('Could not confirm logout')
    await expect(f.page.locator('#identity')).toHaveText(learner.nickname)
    f.state.failLogout = false
    await f.page.getByRole('button', { name: 'Logout', exact: true }).click()
    await expect(f.page.locator('#identity')).toHaveText('anonymous')
    await expect(f.page.locator('#logout-error')).toHaveText('')
    assert.equal(f.state.logoutCalls, 2)
  })
  assert.deepEqual(unmocked, [], 'The loopback server received no unmocked API request')
  console.log(`PASS ${passed}/${passed} real AuthProvider race scenarios`)
} finally {
  await Promise.allSettled([...contexts].map(context => context.close()))
  await browser?.close()
  await server?.close()
}
