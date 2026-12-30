import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import { renderOfflineWorker } from '../build/offlineShellPlugin.js'

const template = await readFile(new URL('../src/service-worker.js', import.meta.url), 'utf8')
const origin = 'https://kwizbox.test'
const files = [
  { url: '/index.html', source: '<html><script src="/assets/app-abc.js"></script></html>' },
  { url: '/assets/app-abc.js', source: 'console.log("public shell")' },
  { url: '/assets/app-abc.css', source: 'body{color:black}' },
  { url: '/favicon.svg', source: '<svg/>' },
  { url: '/manifest.webmanifest', source: '{"name":"KwizBox"}' },
]
const generated = renderOfflineWorker(template, files)
const version = JSON.parse(generated.match(/const VERSION = (.+)/)[1])
const cacheName = `kwizbox-shell-v1-${version}`
const href = (value) => new URL(typeof value === 'string' ? value : value.url, origin).href

function harness({ fetchFailure, corrupt, putFailure, responseStatus = 200, responseType = 'basic', redirected = false } = {}) {
  const events = new Map()
  const stores = new Map()
  const fetched = []
  const deleted = []
  const network = new Map(files.map((entry) => [href(entry.url), entry.source]))
  const caches = {
    async keys() { return [...stores.keys()] },
    async delete(name) { deleted.push(name); return stores.delete(name) },
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map())
      const store = stores.get(name)
      return {
        async put(key, response) {
          if (putFailure && href(key).endsWith('.css')) throw new Error('quota')
          // A slower successful put must finish before failed-install cleanup.
          await Promise.resolve()
          store.set(href(key), response.clone())
        },
        async match(key) { return store.get(href(key))?.clone() },
      }
    },
  }
  const fetch = async (request) => {
    fetched.push(request)
    const url = href(request)
    if (url.endsWith(fetchFailure || '/never')) throw new Error('network')
    const body = url.endsWith(corrupt || '/never') ? 'wrong deployment bytes' : network.get(url)
    if (body === undefined) throw new Error('offline')
    if (request.integrity && request.integrity !== `sha256-${createHash('sha256').update(body).digest('base64')}`) {
      throw new Error('integrity mismatch')
    }
    const response = new Response(body, { status: responseStatus, headers: { 'Content-Security-Policy': "default-src 'self'" } })
    Object.defineProperty(response, 'type', { value: responseType })
    Object.defineProperty(response, 'redirected', { value: redirected })
    return response
  }
  const self = {
    location: { origin },
    registration: { scope: `${origin}/` },
    addEventListener(name, callback) { events.set(name, callback) },
    skipWaiting() { assert.fail('Must not activate over an open quiz') },
    clients: { claim() { assert.fail('Must not claim old clients') } },
  }
  vm.runInNewContext(generated, { self, caches, fetch, URL, Request, Set, Promise, AbortController, setTimeout, clearTimeout })
  async function lifetime(name, extras = {}) {
    let done
    events.get(name)({ ...extras, waitUntil(value) { done = value } })
    assert.ok(done, `${name} must wait for completion`)
    await done
  }
  async function request(path, { mode = 'cors', method = 'GET', headers = {} } = {}) {
    const request = { url: href(path), mode, method, headers: new Headers(headers) }
    let response
    events.get('fetch')({ request, respondWith(value) { response = value } })
    return response ? await response : null
  }
  return { stores, fetched, deleted, network, caches, lifetime, request }
}

test('shell version pins emitted contents and worker code, deterministically', () => {
  assert.equal(renderOfflineWorker(template, [...files].reverse()), generated)
  assert.notEqual(renderOfflineWorker(`${template}\n// policy revision`, files), generated)
  assert.notEqual(renderOfflineWorker(template, files.map((file) => ({ ...file, source: file.source + ' ' }))), generated)
  assert.doesNotMatch(generated, /__KWIZBOX_(?:VERSION|PRECACHE)__/)
})

test('install caches the complete public build with anonymous, integrity-checked requests', async () => {
  const h = harness()
  await h.lifetime('install')
  assert.equal(h.stores.get(cacheName).size, files.length)
  assert.equal(h.fetched.length, files.length)
  for (const request of h.fetched) {
    assert.equal(request.credentials, 'omit')
    assert.equal(request.cache, 'reload')
    assert.equal(request.redirect, 'error')
    assert.match(request.integrity, /^sha256-/)
  }
  const messages = []
  await h.lifetime('message', { data: { type: 'KWIZBOX_SHELL_STATUS' }, ports: [{ postMessage(value) { messages.push(value) } }] })
  assert.equal(messages[0].ready, true)
})

for (const [label, options] of [
  ['missing chunk', { fetchFailure: '.css' }],
  ['mixed-deployment HTML', { corrupt: 'index.html' }],
  ['quota failure during writes', { putFailure: true }],
  ['HTTP error', { responseStatus: 404 }],
  ['opaque response', { responseType: 'opaque' }],
  ['redirected response', { redirected: true }],
]) {
  test(`failed install (${label}) preserves old shell and downloads without partial new cache`, async () => {
    const h = harness(options)
    await h.caches.open('kwizbox-shell-v1-old')
    await h.caches.open('kwizbox-offline-media')
    await assert.rejects(h.lifetime('install'))
    assert.deepEqual([...h.stores.keys()].sort(), ['kwizbox-offline-media', 'kwizbox-shell-v1-old'])
    assert.deepEqual(h.deleted, [cacheName])
  })
}

test('activation cleans only prior shell versions and this scope legacy precache', async () => {
  const h = harness()
  const legacy = `workbox-precache-v2-${origin}/`
  for (const name of ['kwizbox-shell-v1-old', legacy, 'workbox-precache-v2-other', 'workbox-runtime-other', 'kwizbox-offline-media', 'unrelated-app']) {
    await h.caches.open(name)
  }
  await h.lifetime('install')
  assert.equal(h.deleted.length, 0, 'Installing does not evict the active release')
  await h.lifetime('activate')
  assert.deepEqual(h.deleted.sort(), ['kwizbox-shell-v1-old', legacy].sort())
  assert.ok(h.stores.has(cacheName))
  for (const name of ['kwizbox-offline-media', 'workbox-precache-v2-other', 'workbox-runtime-other', 'unrelated-app']) assert.ok(h.stores.has(name))
})

test('offline deep links receive exact shell and its CSP, without changing query or hash', async () => {
  const h = harness()
  await h.lifetime('install')
  h.network.clear()
  const response = await h.request('/quiz?offline=true&challenge=ABC123&topic=Fractions#answer', { mode: 'navigate' })
  assert.equal(await response.text(), files[0].source)
  assert.equal(response.headers.get('Content-Security-Policy'), "default-src 'self'")
  for (const path of ['/about', '/settings#data']) {
    const page = await h.request(path, { mode: 'navigate' })
    assert.equal(await page.text(), files[0].source)
  }
  const learning = await h.request('/learning?view=notebook', { mode: 'navigate' })
  assert.equal(await learning.text(), files[0].source)
  assert.equal(h.fetched.length, files.length)
  assert.deepEqual([...h.stores.get(cacheName).keys()].sort(), files.map((file) => href(file.url)).sort())
})

test('the tab can load the quiz book offline without caching unknown query strings', async () => {
  const h = harness()
  await h.lifetime('install')
  h.network.clear()
  assert.equal(await (await h.request('/favicon.svg?v=quiz-book')).text(), '<svg/>')
  assert.equal(await h.request('/favicon.svg?v=other'), null)
  assert.equal(await h.request('/favicon.svg?v=quiz-book&other=1'), null)
})

test('auth/admin/API/media/WS/mutations, credentials and unknown paths always bypass the worker', async () => {
  const h = harness()
  await h.lifetime('install')
  for (const path of ['/api', '/api/auth/me', '/auth/me', '/quiz/check', '/quiz/submit', '/quiz/learning?class_level=S1', '/api/quiz/learning', '/quiz/challenge/ABC123/questions', '/admin', '/admin/me', '/curriculum/topics', '/media/questions/q.svg', '/ws/duel/ABC123', '/health', '/ready', '/sw.js', '/unknown', '/assets/missing.js', '/%61dmin', '/assets/app-abc.js?auth=private', 'https://other.test/']) {
    assert.equal(await h.request(path, { mode: 'navigate' }), null, path)
    assert.equal(await h.request(path), null, path)
  }
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'HEAD']) assert.equal(await h.request('/', { method }), null, method)
  assert.equal(await h.request('/index.html', { headers: { Authorization: 'Bearer synthetic' } }), null)
  assert.equal(await h.request('/assets/app-abc.js', { headers: { Range: 'bytes=0-10' } }), null)
  assert.equal(h.fetched.length, files.length)
})

test('cached lookups cannot replay a response from another or historical cache', async () => {
  const h = harness()
  await h.lifetime('install')
  const poisoned = await h.caches.open('unrelated-app')
  await poisoned.put('/index.html', new Response('private data'))
  await poisoned.put('/auth/me', new Response('{"is_admin":true}'))
  assert.equal(await (await h.request('/', { mode: 'navigate' })).text(), files[0].source)
  assert.equal(await h.request('/auth/me'), null)
})

test('cache eviction is reported as not ready and network fallback never creates runtime entries', async () => {
  const h = harness()
  await h.lifetime('install')
  h.stores.get(cacheName).delete(href('/assets/app-abc.js'))
  const response = await h.request('/assets/app-abc.js')
  assert.equal(await response.text(), files[1].source)
  assert.equal(h.stores.get(cacheName).size, files.length - 1)
  let status
  await h.lifetime('message', { data: { type: 'KWIZBOX_SHELL_STATUS' }, ports: [{ postMessage(value) { status = value } }] })
  assert.equal(status.ready, false)
})

test('explicit repair restores only missing integrity-pinned shell entries after browser eviction', async () => {
  const h = harness()
  await h.lifetime('install')
  h.stores.get(cacheName).delete(href('/assets/app-abc.js'))
  let status
  await h.lifetime('message', { data: { type: 'KWIZBOX_SHELL_REPAIR' }, ports: [{ postMessage(value) { status = value } }] })
  assert.equal(status.ready, true)
  assert.equal(h.fetched.length, files.length + 1)
  assert.equal(h.fetched.at(-1).credentials, 'omit')
  assert.equal(h.stores.get(cacheName).size, files.length)
  assert.deepEqual(h.deleted, [])
})

test('a failed repair preserves surviving active files and cannot mark incomplete storage ready', async () => {
  const h = harness()
  await h.lifetime('install')
  h.stores.get(cacheName).delete(href('/index.html'))
  h.network.set(href('/index.html'), 'different deployment')
  let status
  await h.lifetime('message', { data: { type: 'KWIZBOX_SHELL_REPAIR' }, ports: [{ postMessage(value) { status = value } }] })
  assert.equal(status.ready, false)
  assert.equal(h.stores.get(cacheName).size, files.length - 1)
  assert.deepEqual(h.deleted, [])
})

test('production worker precache pins every emitted bundle and excludes private/media/model paths', async () => {
  const build = await readFile(new URL('../dist/sw.js', import.meta.url), 'utf8')
  const entries = JSON.parse(build.match(/const PRECACHE = (.+)/)[1])
  assert.ok(entries.some((entry) => entry.url === '/index.html'))
  assert.ok(entries.some((entry) => entry.url === '/manifest.webmanifest'))
  assert.ok(entries.some((entry) => /^\/assets\/.+\.js$/.test(entry.url)))
  const brandAssets = [
    '/favicon.svg', '/favicon.ico', '/apple-touch-icon.png', '/kwizbox-logo.svg',
    '/kwizbox-192.png', '/kwizbox-512.png', '/kwizbox-maskable.png',
  ]
  for (const path of brandAssets) assert.ok(entries.some(entry => entry.url === path), path)
  for (const entry of entries) {
    if (!brandAssets.includes(entry.url)) assert.match(entry.url, /^(?:\/index\.html|\/manifest\.webmanifest|\/assets\/[^/]+\.(?:js|css))$/)
    const bytes = await readFile(new URL(`../dist${entry.url}`, import.meta.url))
    assert.equal(entry.integrity, `sha256-${createHash('sha256').update(bytes).digest('base64')}`, entry.url)
  }
})
