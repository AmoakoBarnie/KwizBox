import { questionPoints } from './quizRules.js'
import { publicMediaFetch } from './nativeTransport.js'

// Match the web question-bank release. Older saved answers may have changed.
const REVIEW_RELEASE = '2026-12-reviewed-2'

function currentPack(record) {
  return record?.release === REVIEW_RELEASE ? record.pack : null
}

const DB_NAME = 'kwizbox-offline-practice'
const STORE_NAME = 'packs'
const ACTIVE_PACK_KEY = 'active'
const FALLBACK_KEY = 'kwizbox_offline_practice_pack'
const MEDIA_CACHE = 'kwizbox-offline-media'
const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const MAX_PACK_MEDIA_BYTES = 20 * 1024 * 1024
const MEDIA_TIMEOUT_MS = 20000
const IMAGE_TYPES = new Set(['image/svg+xml', 'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'])
let storageQueue = Promise.resolve()

function withStorageLock(operation) {
  // Serialize a second tap/removal, and other same-origin tabs where Web Locks
  // is available. A failed replacement never changes the active pack pointer.
  const run = () => globalThis.navigator?.locks
    ? navigator.locks.request(DB_NAME, operation)
    : operation()
  const pending = storageQueue.then(run, run)
  storageQueue = pending.catch(() => {})
  return pending
}

function openDatabase() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    let blocked = false
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME)
    }
    request.onsuccess = () => {
      if (blocked) request.result.close()
      else resolve(request.result)
    }
    request.onerror = () => reject(request.error || new Error('Could not open offline storage'))
    request.onblocked = () => {
      blocked = true
      reject(new Error('Offline storage is busy in another window. Close it and retry.'))
    }
  })
}

function readFallback() {
  try {
    const saved = globalThis.localStorage?.getItem(FALLBACK_KEY)
    return saved ? currentPack(JSON.parse(saved)) : null
  } catch { return null }
}

function packTransaction(db, mode, action) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, mode)
    const request = action(transaction.objectStore(STORE_NAME))
    let value = null
    request.onsuccess = () => { value = request.result || null }
    transaction.oncomplete = () => resolve(value)
    transaction.onerror = () => reject(transaction.error || new Error('Could not update offline storage'))
    transaction.onabort = () => reject(transaction.error || new Error('Could not update offline storage'))
  })
}

export async function getOfflinePack() {
  try {
    const db = await openDatabase()
    if (db) {
      try {
        return currentPack(await packTransaction(db, 'readonly', store => store.get(ACTIVE_PACK_KEY))) || readFallback()
      } finally { db.close() }
    }
  } catch {
    // A fallback saved on devices without IndexedDB remains useful.
  }
  return readFallback()
}

async function persistPack(pack) {
  // Do not fall back after an IndexedDB write fails: the previous IDB pack
  // would otherwise hide a newer localStorage pack on the next launch.
  const db = await openDatabase()
  if (db) {
    try {
      await packTransaction(db, 'readwrite', store => store.put({ release: REVIEW_RELEASE, pack }, ACTIVE_PACK_KEY))
    } finally { db.close() }
    try { globalThis.localStorage?.removeItem(FALLBACK_KEY) } catch {}
    return
  }
  if (!globalThis.localStorage) throw new Error('Offline storage is unavailable on this device.')
  globalThis.localStorage.setItem(FALLBACK_KEY, JSON.stringify({ release: REVIEW_RELEASE, pack }))
}

/** Only public images on the configured API origin may become offline media. */
export function canonicalOfflineMediaUrl(path, apiOrigin) {
  let origin
  let url
  try {
    origin = new URL(apiOrigin)
    url = new URL(path, origin.origin)
  } catch { throw new Error('The offline image address is invalid.') }
  // A loopback Vite test/dev server is the only cleartext exception. The
  // shipped APK supplies its fixed HTTPS API origin, never localhost.
  const localDevelopment = origin.protocol === 'http:'
    && ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)
    && globalThis.location?.origin === origin.origin
  if ((origin.protocol !== 'https:' && !localDevelopment)
    || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash
    || url.origin !== origin.origin || url.username || url.password
    || !url.pathname.startsWith('/media/') || url.search || url.hash
    || /[\\]|%(?:2e|2f|5c)/i.test(String(path))) {
    throw new Error('Offline images must come from the configured API media origin.')
  }
  return url.href
}

function validateQuestions(questions) {
  if (!Array.isArray(questions) || !questions.length || questions.length > 100) {
    throw new Error('There are no usable questions to save for offline practice.')
  }
  const ids = new Set()
  for (const question of questions) {
    if (!question || ids.has(question.id) || !Number.isInteger(question.id)
      || !Array.isArray(question.options) || question.options.length < 2
      || !Number.isInteger(question.answer_index) || question.answer_index < 0
      || question.answer_index >= question.options.length) {
      throw new Error('This offline pack has an invalid question or answer key.')
    }
    ids.add(question.id)
  }
}

async function validateDecodedImage(blob) {
  if (typeof Image === 'undefined' || typeof URL.createObjectURL !== 'function') return
  const objectUrl = URL.createObjectURL(blob)
  try {
    await new Promise((resolve, reject) => {
      const image = new Image()
      const timeout = setTimeout(() => { image.src = ''; reject(new Error('An offline image could not be decoded.')) }, 10000)
      image.onload = () => { clearTimeout(timeout); resolve() }
      image.onerror = () => { clearTimeout(timeout); reject(new Error('An offline image is not a readable image.')) }
      image.src = objectUrl
    })
  } finally { URL.revokeObjectURL(objectUrl) }
}

async function fetchImage(url, fetchMedia) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), MEDIA_TIMEOUT_MS)
  try {
    const response = await fetchMedia(url, {
      method: 'GET', credentials: 'omit', mode: 'cors', redirect: 'error', signal: controller.signal,
    })
    const type = (response.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase()
    const length = Number(response.headers.get('Content-Length'))
    if (!response.ok || response.type === 'opaque' || response.redirected
      || (response.url && response.url !== url) || !IMAGE_TYPES.has(type)) {
      throw new Error('An offline image could not be downloaded as a readable image.')
    }
    if (length > MAX_IMAGE_BYTES) throw new Error('An offline image exceeds the 5 MB limit.')
    const chunks = []
    let size = 0
    if (response.body?.getReader) {
      const reader = response.body.getReader()
      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          size += value.byteLength
          if (size > MAX_IMAGE_BYTES) {
            await reader.cancel()
            throw new Error('An offline image exceeds the 5 MB limit.')
          }
          chunks.push(value)
        }
      } finally { reader.releaseLock() }
    } else {
      const bytes = await response.arrayBuffer()
      size = bytes.byteLength
      if (size > MAX_IMAGE_BYTES) throw new Error('An offline image exceeds the 5 MB limit.')
      chunks.push(bytes)
    }
    if (!size) throw new Error('An offline image is empty.')
    const blob = new Blob(chunks, { type })
    await validateDecodedImage(blob)
    return { blob, size }
  } finally { clearTimeout(timeout) }
}

/** Stage a complete media generation; this does not activate a question pack. */
export async function cacheOfflineMedia(questions, { apiOrigin, fetchMedia = publicMediaFetch } = {}) {
  const canonicalQuestions = questions.map(question => ({
    ...question,
    ...(question.image_url ? { image_url: canonicalOfflineMediaUrl(question.image_url, apiOrigin) } : {}),
  }))
  const urls = [...new Set(canonicalQuestions.map(question => question.image_url).filter(Boolean))]
  if (!urls.length) return { questions: canonicalQuestions, media_cache: null }
  if (!globalThis.caches || typeof fetchMedia !== 'function') {
    throw new Error('This device cannot store the images needed by this pack.')
  }
  const cacheName = `${MEDIA_CACHE}-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`}`
  try {
    const cache = await caches.open(cacheName)
    let totalBytes = 0
    // Sequential downloads bound memory and make cancellation/quota failures
    // discard one staged generation without modifying the last usable one.
    for (const url of urls) {
      const { blob, size } = await fetchImage(url, fetchMedia)
      totalBytes += size
      if (totalBytes > MAX_PACK_MEDIA_BYTES) throw new Error('This pack exceeds the 20 MB offline image limit.')
      await cache.put(url, new Response(blob, { status: 200, headers: { 'Content-Type': blob.type } }))
    }
    return { questions: canonicalQuestions, media_cache: cacheName }
  } catch (error) {
    await caches.delete(cacheName).catch(() => {})
    throw error
  }
}

export function saveOfflinePack(pack, options = {}) {
  return withStorageLock(async () => {
    validateQuestions(pack?.questions)
    const previous = await getOfflinePack()
    const staged = await cacheOfflineMedia(pack.questions, options)
    const saved = { ...pack, ...staged, schema_version: 2, api_origin: options.apiOrigin || null }
    try {
      await persistPack(saved)
    } catch {
      if (staged.media_cache) await globalThis.caches?.delete(staged.media_cache).catch(() => {})
      throw new Error('This device could not save the offline pack. The previous pack was kept. Check device storage and try again.')
    }
    // Activation precedes cleanup: interruption here leaves a valid new pack.
    const oldCache = previous?.media_cache || MEDIA_CACHE
    if (oldCache !== staged.media_cache) await globalThis.caches?.delete(oldCache).catch(() => {})
    return saved
  })
}

export function clearOfflinePack() {
  return withStorageLock(async () => {
    const previous = await getOfflinePack()
    const db = await openDatabase()
    if (db) {
      try { await packTransaction(db, 'readwrite', store => store.delete(ACTIVE_PACK_KEY)) }
      finally { db.close() }
    }
    globalThis.localStorage?.removeItem(FALLBACK_KEY)
    await globalThis.caches?.delete(previous?.media_cache || MEDIA_CACHE).catch(() => {})
  })
}

/** Read only this pack's cache; never fall back to an online image request. */
export async function offlineMediaUrls(pack) {
  const map = {}
  const questions = pack?.questions || []
  validateQuestions(questions)
  if (!questions.some(question => question.image_url)) return map
  if (!globalThis.caches || typeof URL.createObjectURL !== 'function') {
    throw new Error('Saved images are unavailable. Reconnect and download this pack again.')
  }
  const cache = await caches.open(pack.media_cache || MEDIA_CACHE)
  try {
    for (const question of questions.filter(question => question.image_url)) {
      const href = canonicalOfflineMediaUrl(question.image_url, pack.api_origin || globalThis.location?.origin)
      const response = await cache.match(href)
      if (!response || !IMAGE_TYPES.has((response.headers.get('Content-Type') || '').split(';')[0])) {
        throw new Error('A saved image is missing. Reconnect and download this pack again.')
      }
      const blob = await response.blob()
      if (!blob.size || blob.size > MAX_IMAGE_BYTES) throw new Error('A saved image is invalid. Download this pack again.')
      map[question.id] = URL.createObjectURL(blob)
    }
    return map
  } catch (error) {
    Object.values(map).forEach(url => URL.revokeObjectURL(url))
    throw error
  }
}

// Retain the public practice helper for existing consumers and tests.
export const offlineQuestionPoints = questionPoints

export function buildOfflineResult(questions, answers) {
  const questionById = new Map((questions || []).map((question) => [question.id, question]))
  let correct = 0
  let currentStreak = 0
  let longestStreak = 0
  let score = 0
  const pointsBreakdown = {}
  const pointsBreakdownList = []

  const feedback = (answers || []).map((answer) => {
    const question = questionById.get(answer.question_id)
    if (!question) throw new Error(`Question ${answer.question_id} is missing from the offline pack.`)

    const isCorrect = answer.selected_index === question.answer_index
    let points = 0
    if (isCorrect) {
      correct += 1
      currentStreak += 1
      longestStreak = Math.max(longestStreak, currentStreak)
      points = offlineQuestionPoints(question.difficulty, answer.seconds_taken, currentStreak)
      score += points
      pointsBreakdown[question.difficulty] = (pointsBreakdown[question.difficulty] || 0) + points
    } else {
      currentStreak = 0
    }
    pointsBreakdownList.push({ question_id: question.id, points })

    return {
      question_id: question.id,
      selected_index: answer.selected_index,
      correct_index: question.answer_index,
      is_correct: isCorrect,
      explanation: question.explanation || '',
      question: question.question,
      options: question.options || [],
      points,
      topic: question.topic || null,
    }
  })

  const total = feedback.length
  return {
    offline: true,
    session_id: 0,
    total,
    correct,
    accuracy: total ? correct / total : 0,
    score,
    streak: longestStreak,
    points_breakdown: pointsBreakdown,
    feedback,
    points_breakdown_list: pointsBreakdownList,
  }
}
