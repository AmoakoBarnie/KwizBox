/* Built by offlineShellPlugin.js. This is a public app shell, never an API cache.
 * No skipWaiting/claim: a new version waits for all old tabs to close, keeping
 * an open quiz and its lazy chunks on the same release. No background sync.
 */
const VERSION = __KWIZBOX_VERSION__
const PRECACHE = __KWIZBOX_PRECACHE__
const CACHE_PREFIX = 'kwizbox-shell-v1-'
const CACHE_NAME = CACHE_PREFIX + VERSION
const ASSETS = new Set(PRECACHE.map((entry) => entry.url))
const PAGES = new Set([
  '/', '/index.html', '/login', '/signup', '/choose-quiz', '/play', '/quiz',
  '/summary', '/challenge', '/leaderboard', '/learning', '/profile', '/settings', '/about',
  '/privacy-policy', '/terms-and-conditions', '/cookie-policy', '/thembekile',
])

async function fetchPublicFile(entry, signal) {
  const response = await fetch(new Request(new URL(entry.url, self.location.origin), {
    credentials: 'omit', cache: 'reload', redirect: 'error', integrity: entry.integrity, signal,
  }))
  if (response.status !== 200 || response.type !== 'basic' || response.redirected) {
    throw new Error('Incomplete offline shell')
  }
  return response
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    try {
      // Finish every download before writing. Integrity is checked by fetch;
      // redirects, opaque/error responses and missing files reject installation.
      const responses = await Promise.all(PRECACHE.map((entry) => fetchPublicFile(entry)))
      const cache = await caches.open(CACHE_NAME)
      // Await all writes before cleanup on failure (a late put must not recreate
      // a partially populated cache after it has been deleted).
      const writes = await Promise.allSettled(PRECACHE.map((entry, index) => cache.put(entry.url, responses[index])))
      if (writes.some((result) => result.status === 'rejected')) throw new Error('Offline storage unavailable')
    } catch (error) {
      await caches.delete(CACHE_NAME)
      throw error
    }
  })())
})

let repairInFlight
function repairMissingFiles() {
  if (!repairInFlight) repairInFlight = (async () => {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 30000)
    try {
      const cache = await caches.open(CACHE_NAME)
      const existing = await Promise.all(PRECACHE.map((entry) => cache.match(entry.url)))
      const missing = PRECACHE.filter((_, index) => !existing[index])
      const responses = await Promise.all(missing.map((entry) => fetchPublicFile(entry, controller.signal)))
      await Promise.allSettled(missing.map((entry, index) => cache.put(entry.url, responses[index])))
    } catch {
      // A partial eviction must not delete surviving assets. A failed repair
      // keeps the old shell; a new release installs through the normal update.
    } finally {
      clearTimeout(timeout)
    }
  })().finally(() => { repairInFlight = null })
  return repairInFlight
}

self.addEventListener('activate', (event) => {
  // Workbox's old default precache is positively identified by this app's
  // exact registration scope. Other apps' Workbox/runtime caches, downloaded
  // question media, IndexedDB packs and browser storage are left alone.
  const legacyPrecache = `workbox-precache-v2-${self.registration.scope}`
  event.waitUntil(caches.keys().then((names) => Promise.all(names
    .filter((name) => (name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME) || name === legacyPrecache)
    .map((name) => caches.delete(name)))))
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET' || request.headers.has('Authorization') || request.headers.has('Range')) return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // A navigation allowlist prevents JSON, private endpoints, downloads and
  // unknown routes from receiving HTML. Queries stay in the browser URL; they
  // are never cached as separate entries and cannot change the public shell.
  let key
  if (request.mode === 'navigate' && PAGES.has(url.pathname)) key = '/index.html'
  // The tab uses a new URL to retire the old icon in desktop favicon caches.
  else if (ASSETS.has(url.pathname) && url.pathname === '/favicon.svg' && url.search === '?v=quiz-book') key = '/favicon.svg'
  else if (ASSETS.has(url.pathname) && !url.search) key = url.pathname
  else return

  // Lookup only this version's cache, never caches.match across old/private
  // caches. No general runtime caching, retry queue, offline submit or auth fallback.
  event.respondWith(caches.open(CACHE_NAME).then(async (cache) =>
    (await cache.match(key)) || fetch(request)))
})

self.addEventListener('message', (event) => {
  if (!['KWIZBOX_SHELL_STATUS', 'KWIZBOX_SHELL_REPAIR'].includes(event.data?.type) || !event.ports[0]) return
  event.waitUntil((async () => {
    try {
      // Browsers may evict Cache Storage without removing registration. A
      // same-byte worker update does not rerun install, so allow one explicit
      // online repair of missing, integrity-pinned public files only.
      if (event.data.type === 'KWIZBOX_SHELL_REPAIR') await repairMissingFiles()
      const cache = await caches.open(CACHE_NAME)
      const entries = await Promise.all(PRECACHE.map((entry) => cache.match(entry.url)))
      event.ports[0].postMessage({ type: 'KWIZBOX_SHELL_STATUS', ready: entries.every(Boolean), version: VERSION })
    } catch {
      event.ports[0].postMessage({ type: 'KWIZBOX_SHELL_STATUS', ready: false })
    }
  })())
})
