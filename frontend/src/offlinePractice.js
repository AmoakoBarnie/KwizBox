import { questionPoints } from './quizRules.js'

/**
 * Offline Library storage.
 *
 * Learners can save several subject packs on this device (one per
 * class/subject/topic selection) and play them with no connection. Packs live
 * in IndexedDB (database `kwizbox-offline-practice`, store `packs`, keyed by
 * pack id) with a localStorage fallback for browsers where IndexedDB is
 * unavailable. The legacy single-pack record (key `active` / legacy
 * localStorage key) is migrated into the library on first read.
 *
 * Offline packs are device-local practice only: results are graded here and
 * never uploaded, so they cannot affect XP, badges, KwizCoins or leaderboards.
 */
const DB_NAME = 'kwizbox-offline-practice'
const STORE_NAME = 'packs'
const LEGACY_PACK_KEY = 'active'
const REVIEW_RELEASE = '2026-12-reviewed-2'
const FALLBACK_KEY = 'kwizbox_offline_practice_pack'
const LIBRARY_FALLBACK_KEY = 'kwizbox_offline_library'
const PREFS_KEY = 'kwizbox_offline_prefs'
const MEDIA_CACHE = 'kwizbox-offline-media'
const HISTORY_LIMIT = 20

/** Largest pack the offline download endpoint will return (see quiz.rs). */
export const OFFLINE_PACK_MAX_COUNT = 36
/** Pack sizes offered in the library UI. */
export const OFFLINE_PACK_SIZES = [12, 24, 36]

const DEFAULT_PREFS = { wifiOnly: false, lowData: false, packSize: 36 }

/**
 * Deterministic id for a pack selection. Re-downloading the same
 * class/subject/topic selection updates the same library entry.
 */
export function offlinePackId(config = {}) {
  const parts = [config.class_level, config.subject, config.topic, config.sub_topic]
    .map((value) => String(value ?? '').trim())
  return parts.join('|')
}

function sortPacks(packs) {
  return [...packs].sort((a, b) => {
    const byUpdated = String(b.updated_at || '').localeCompare(String(a.updated_at || ''))
    if (byUpdated !== 0) return byUpdated
    return String(b.created_at || '').localeCompare(String(a.created_at || ''))
  })
}

function normalizePack(raw, overrides = {}) {
  const config = raw?.config && typeof raw.config === 'object' ? raw.config : {}
  const createdAt = overrides.created_at || raw?.created_at || new Date().toISOString()
  return {
    id: raw?.id || overrides.id || offlinePackId(config),
    config,
    questions: Array.isArray(raw?.questions) ? raw.questions : [],
    created_at: createdAt,
    updated_at: overrides.updated_at || raw?.updated_at || createdAt,
    history: Array.isArray(overrides.history) ? overrides.history
      : (Array.isArray(raw?.history) ? raw.history : []),
  }
}

function usableRecord(record) {
  return record?.release === REVIEW_RELEASE
    && Array.isArray(record.pack?.questions)
    && record.pack.questions.length > 0
}

/* ---------------- IndexedDB helpers ---------------- */

function openDatabase() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error || new Error('Could not open offline storage'))
  })
}

async function idbEntries() {
  const db = await openDatabase()
  if (!db) return null
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly')
      const store = transaction.objectStore(STORE_NAME)
      const keysRequest = store.getAllKeys()
      const valuesRequest = store.getAll()
      let keys = []
      let values = []
      keysRequest.onsuccess = () => { keys = keysRequest.result || [] }
      valuesRequest.onsuccess = () => { values = valuesRequest.result || [] }
      keysRequest.onerror = () => reject(keysRequest.error || new Error('Could not read offline library'))
      valuesRequest.onerror = () => reject(valuesRequest.error || new Error('Could not read offline library'))
      transaction.oncomplete = () => resolve(keys.map((key, index) => [key, values[index] || null]))
      transaction.onerror = () => reject(transaction.error || new Error('Could not read offline library'))
      transaction.onabort = () => reject(transaction.error || new Error('Could not read offline library'))
    })
  } finally {
    db.close()
  }
}

async function idbPut(key, record) {
  const db = await openDatabase()
  if (!db) return false
  try {
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite')
      transaction.objectStore(STORE_NAME).put(record, key)
      transaction.oncomplete = resolve
      transaction.onerror = () => reject(transaction.error || new Error('Could not save offline pack'))
      transaction.onabort = () => reject(transaction.error || new Error('Could not save offline pack'))
    })
    return true
  } finally {
    db.close()
  }
}

async function idbDelete(key) {
  const db = await openDatabase()
  if (!db) return false
  try {
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite')
      transaction.objectStore(STORE_NAME).delete(key)
      transaction.oncomplete = resolve
      transaction.onerror = () => reject(transaction.error || new Error('Could not remove offline pack'))
      transaction.onabort = () => reject(transaction.error || new Error('Could not remove offline pack'))
    })
    return true
  } finally {
    db.close()
  }
}

async function idbClear() {
  const db = await openDatabase()
  if (!db) return false
  try {
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite')
      transaction.objectStore(STORE_NAME).clear()
      transaction.oncomplete = resolve
      transaction.onerror = () => reject(transaction.error || new Error('Could not clear offline library'))
      transaction.onabort = () => reject(transaction.error || new Error('Could not clear offline library'))
    })
    return true
  } finally {
    db.close()
  }
}

/**
 * Migrate the legacy single-pack record atomically: the library copy is
 * written and the legacy key deleted in ONE transaction, so a failed write
 * can never erase the only saved pack. The legacy record is retried on the
 * next library load if this transaction does not commit.
 */
async function idbMigrateLegacy(pack) {
  const db = await openDatabase()
  if (!db) return false
  try {
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite')
      const store = transaction.objectStore(STORE_NAME)
      store.put({ release: REVIEW_RELEASE, pack }, pack.id)
      store.delete(LEGACY_PACK_KEY)
      transaction.oncomplete = resolve
      transaction.onerror = () => reject(transaction.error || new Error('Could not migrate offline pack'))
      transaction.onabort = () => reject(transaction.error || new Error('Could not migrate offline pack'))
    })
    return true
  } finally {
    db.close()
  }
}

/* ---------------- localStorage fallback ---------------- */

function readFallbackJson(key) {
  try {
    const saved = globalThis.localStorage?.getItem(key)
    return saved ? JSON.parse(saved) : null
  } catch {
    return null
  }
}

/**
 * Read the fallback library, migrating the legacy single-pack key (if still
 * present) into the library list exactly once.
 */
function readFallbackLibrary() {
  const record = readFallbackJson(LIBRARY_FALLBACK_KEY)
  const packs = record?.release === REVIEW_RELEASE && Array.isArray(record.packs)
    ? record.packs.filter((pack) => Array.isArray(pack?.questions) && pack.questions.length).map((pack) => normalizePack(pack))
    : []

  const legacy = readFallbackJson(FALLBACK_KEY)
  if (legacy) {
    if (usableRecord(legacy)) {
      const migrated = normalizePack(legacy.pack)
      if (!packs.some((pack) => pack.id === migrated.id)) packs.push(migrated)
      // Consume the legacy key only once the migrated library is safely
      // stored. If the write fails (e.g. storage quota), the legacy pack
      // stays in place and remains readable on the next load.
      if (writeFallbackLibrary(packs)) {
        try { globalThis.localStorage?.removeItem(FALLBACK_KEY) } catch {}
      }
    } else {
      try { globalThis.localStorage?.removeItem(FALLBACK_KEY) } catch {}
    }
  }
  return packs
}

function writeFallbackLibrary(packs) {
  try {
    globalThis.localStorage?.setItem(
      LIBRARY_FALLBACK_KEY,
      JSON.stringify({ release: REVIEW_RELEASE, packs }),
    )
    return Boolean(globalThis.localStorage)
  } catch {
    return false
  }
}

/* ---------------- Library reads (with legacy migration) ---------------- */

async function readLibraryFromIdb() {
  let entries
  try {
    entries = await idbEntries()
  } catch {
    return { available: false, packs: [] }
  }
  if (!entries) return { available: false, packs: [] }

  const packs = []
  for (const [key, record] of entries) {
    if (key === LEGACY_PACK_KEY) {
      // Migrate the pre-library single pack atomically (or drop it when
      // stale). A failed migration leaves the legacy record untouched so
      // the pack is still there on the next load.
      if (usableRecord(record)) {
        const migrated = normalizePack(record.pack)
        packs.push(migrated)
        try {
          await idbMigrateLegacy(migrated)
        } catch {}
      } else {
        try { await idbDelete(LEGACY_PACK_KEY) } catch {}
      }
      continue
    }
    if (usableRecord(record)) packs.push(normalizePack(record.pack))
    // Stale-release records are ignored; a fresh download replaces them.
  }
  return { available: true, packs }
}

/**
 * Combine the IndexedDB and localStorage copies by pack id. The most
 * recently updated copy wins (IndexedDB wins ties); a pack saved to
 * localStorage while IndexedDB was failing therefore stays visible
 * instead of being hidden behind unrelated IndexedDB packs, and a newer
 * IndexedDB copy replaces a stale localStorage one. Removals delete from
 * both stores, so merged-away packs do not resurrect.
 */
export function mergeOfflinePacks(idbPacks = [], fallbackPacks = []) {
  const byId = new Map()
  for (const pack of fallbackPacks || []) byId.set(pack.id, pack)
  for (const pack of idbPacks || []) {
    const existing = byId.get(pack.id)
    if (!existing || String(pack.updated_at || '') >= String(existing.updated_at || '')) {
      byId.set(pack.id, pack)
    }
  }
  return sortPacks([...byId.values()])
}

/** All saved packs, most recently saved/updated first. */
export async function getOfflineLibrary() {
  const fromIdb = await readLibraryFromIdb()
  let fromFallback = []
  try {
    fromFallback = readFallbackLibrary()
  } catch {
    fromFallback = []
  }
  return mergeOfflinePacks(fromIdb.available ? fromIdb.packs : [], fromFallback)
}

/** The most recently saved/updated pack (backwards-compatible helper). */
export async function getOfflinePack() {
  const library = await getOfflineLibrary()
  return library[0] || null
}

export async function getOfflinePackById(id) {
  if (!id) return null
  const library = await getOfflineLibrary()
  return library.find((pack) => pack.id === id) || null
}

/* ---------------- Library writes ---------------- */

async function persistPack(pack) {
  try {
    if (await idbPut(pack.id, { release: REVIEW_RELEASE, pack })) return true
  } catch {
    // Fall through to the localStorage fallback.
  }
  const packs = readFallbackLibrary()
  const index = packs.findIndex((entry) => entry.id === pack.id)
  if (index >= 0) packs[index] = pack
  else packs.push(pack)
  return writeFallbackLibrary(packs)
}

/**
 * Save (or update) a pack in the library. Re-saving the same
 * class/subject/topic selection replaces that entry and keeps its original
 * saved date and revision history.
 */
export async function saveOfflinePack(pack) {
  if (!pack || !Array.isArray(pack.questions) || pack.questions.length === 0) {
    throw new Error('There are no questions to save for offline practice.')
  }
  const id = pack.id || offlinePackId(pack.config || {})
  const library = await getOfflineLibrary()
  const existing = library.find((entry) => entry.id === id)
  const saved = normalizePack(pack, {
    id,
    created_at: existing?.created_at || pack.created_at,
    updated_at: new Date().toISOString(),
    history: existing?.history,
  })
  if (!(await persistPack(saved))) {
    throw new Error('This browser could not save the offline pack. Check device storage and try again.')
  }
  // Verify the saved version can be read back before reporting success, so
  // a pack is never announced as saved when a later read would miss it.
  const verified = await getOfflinePackById(saved.id)
  if (
    !verified
    || verified.updated_at !== saved.updated_at
    || verified.questions.length !== saved.questions.length
  ) {
    throw new Error('This browser could not save the offline pack. Check device storage and try again.')
  }
  return saved
}

async function pruneMediaCache(packs) {
  if (typeof caches === 'undefined' || typeof location === 'undefined') return
  try {
    const keep = new Set()
    for (const pack of packs) {
      for (const question of pack.questions || []) {
        if (question?.image_url) {
          try { keep.add(new URL(question.image_url, location.origin).href) } catch {}
        }
      }
    }
    const cache = await caches.open(MEDIA_CACHE)
    const requests = await cache.keys()
    await Promise.allSettled(requests
      .filter((request) => !keep.has(request.url))
      .map((request) => cache.delete(request)))
  } catch {
    // Best effort: orphaned media is harmless and expires with the cache.
  }
}

/** Remove one pack from the library and prune media only it referenced. */
export async function removeOfflinePack(id) {
  try { await idbDelete(id) } catch {}
  try {
    const packs = readFallbackLibrary().filter((pack) => pack.id !== id)
    writeFallbackLibrary(packs)
  } catch {}
  const remaining = await getOfflineLibrary()
  if (remaining.some((pack) => pack.id === id)) throw new Error('Pack could not be removed.')
  await pruneMediaCache(remaining)
  return remaining
}

/** Remove every saved pack, the media cache, and offline preferences. */
export async function clearOfflinePack() {
  const results = await Promise.allSettled([
    idbClear(),
    ...[FALLBACK_KEY, LIBRARY_FALLBACK_KEY, PREFS_KEY].map(async (key) => {
      globalThis.localStorage?.removeItem(key)
    }),
    globalThis.caches?.delete(MEDIA_CACHE),
  ])
  if (results.some((result) => result.status === 'rejected')) {
    throw new Error('Some offline data could not be removed.')
  }
}

/* ---------------- Revision history ---------------- */

/**
 * Record a locally graded attempt against a pack so learners can see their
 * offline revision progress. Device-local only; never uploaded.
 */
export async function recordOfflineAttempt(packId, result) {
  if (!result || typeof result !== 'object') return null
  const library = await getOfflineLibrary()
  // Only fall back to the most recent pack when no ID was supplied. An
  // explicit ID that no longer exists (e.g. the pack was removed in
  // another tab) must leave every other pack's history unchanged.
  const pack = packId ? library.find((entry) => entry.id === packId) : library[0]
  if (!pack) return null
  const total = Number(result.total) || 0
  const correct = Number(result.correct) || 0
  const entry = {
    at: new Date().toISOString(),
    correct,
    total,
    score: Number(result.score) || 0,
    accuracy: total ? correct / total : 0,
  }
  const updated = normalizePack(pack, {
    id: pack.id,
    created_at: pack.created_at,
    updated_at: entry.at,
    history: [...(pack.history || []), entry].slice(-HISTORY_LIMIT),
  })
  try {
    await persistPack(updated)
  } catch {
    return null
  }
  return updated
}

/**
 * Question count for a pack download or update. Low-data mode caps every
 * request at 12 — including updates of packs originally saved larger —
 * while normal mode respects the pack's current size up to the endpoint
 * maximum.
 */
export function effectiveDownloadCount(currentQuestionCount, prefs = {}) {
  const cap = prefs.lowData ? 12 : OFFLINE_PACK_MAX_COUNT
  const requested = Number.isFinite(currentQuestionCount) && currentQuestionCount > 0
    ? Math.floor(currentQuestionCount)
    : cap
  return Math.min(cap, Math.max(1, requested))
}

/** Offline-pack ceiling of older backends (before the 36-question cap). */
export const LEGACY_OFFLINE_PACK_MAX_COUNT = 20

/**
 * Request an offline pack, tolerating a rolled-back backend: if a
 * server still capped at the legacy 20 rejects a larger request with
 * 422, retry once at 20 so downloads keep working after a rollback
 * (and older clients, which never ask for more than 20, are unaffected
 * by the newer 36 cap in the other direction).
 */
export async function requestOfflinePack(fetchPack, payload) {
  let questions
  try {
    questions = await fetchPack(payload)
  } catch (error) {
    const count = Number(payload?.count) || 0
    if (error?.status !== 422 || count <= LEGACY_OFFLINE_PACK_MAX_COUNT) throw error
    questions = await fetchPack({ ...payload, count: LEGACY_OFFLINE_PACK_MAX_COUNT })
  }
  // Older servers may ignore text_only, even on a successful request.
  return payload?.text_only && Array.isArray(questions)
    ? questions.filter((q) => !q.image_url)
    : questions
}

/* ---------------- Preferences & connection ---------------- */

export function getOfflinePrefs() {
  const stored = readFallbackJson(PREFS_KEY)
  const packSize = OFFLINE_PACK_SIZES.includes(stored?.packSize) ? stored.packSize : DEFAULT_PREFS.packSize
  return {
    wifiOnly: stored?.wifiOnly === true,
    lowData: stored?.lowData === true,
    packSize,
  }
}

export function saveOfflinePrefs(prefs = {}) {
  const merged = {
    ...getOfflinePrefs(),
    wifiOnly: prefs.wifiOnly === undefined ? getOfflinePrefs().wifiOnly : prefs.wifiOnly === true,
    lowData: prefs.lowData === undefined ? getOfflinePrefs().lowData : prefs.lowData === true,
    packSize: OFFLINE_PACK_SIZES.includes(prefs.packSize) ? prefs.packSize : getOfflinePrefs().packSize,
  }
  try { globalThis.localStorage?.setItem(PREFS_KEY, JSON.stringify(merged)) } catch {}
  return merged
}

/**
 * True when the current connection looks cellular/metered, so Wi-Fi-only
 * downloads can be held back. An explicit Wi-Fi/ethernet type always wins;
 * otherwise data-saver mode, a cellular-class type, or a slow effective
 * type counts as metered. Unknown capability information never blocks.
 */
export function connectionIsMetered(connection) {
  const conn = connection !== undefined
    ? connection
    : (typeof navigator !== 'undefined' ? navigator.connection : undefined)
  if (!conn) return false
  if (conn.type === 'wifi' || conn.type === 'ethernet') return false
  if (conn.saveData) return true
  if (conn.type === 'cellular' || conn.type === 'bluetooth' || conn.type === 'wimax') return true
  return conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g' || conn.effectiveType === '3g'
}

/* ---------------- Storage statistics ---------------- */

function packBytes(pack) {
  try {
    const json = JSON.stringify(pack)
    return typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(json).length : json.length
  } catch {
    return 0
  }
}

/** Totals for the library header: packs, questions and approximate size. */
export function offlineLibraryStats(packs = []) {
  const list = Array.isArray(packs) ? packs : []
  return {
    pack_count: list.length,
    question_count: list.reduce((sum, pack) => sum + (pack?.questions?.length || 0), 0),
    total_bytes: list.reduce((sum, pack) => sum + packBytes(pack), 0),
  }
}

/* ---------------- Media caching ---------------- */

// Check the actual image, including legacy entries that may contain an HTML fallback.
async function diagramUrl(response) {
  if (!response?.ok || !response.headers.get('content-type')?.startsWith('image/')) return null
  const blob = await response.blob()
  if (!blob.size) return null
  const url = URL.createObjectURL(blob)
  try {
    if (typeof Image !== 'undefined') {
      const image = new Image()
      image.src = url
      await image.decode()
    }
    return url
  } catch {
    URL.revokeObjectURL(url)
    return null
  }
}

async function usableDiagram(response) {
  const url = await diagramUrl(response)
  if (!url) return false
  URL.revokeObjectURL(url)
  return true
}

/** Count every required diagram, including ones the browser cannot store. */
export async function cacheOfflineMedia(questions, optionsOrOnProgress) {
  const options = typeof optionsOrOnProgress === 'function'
    ? { onProgress: optionsOrOnProgress }
    : (optionsOrOnProgress || {})
  const onProgress = typeof options.onProgress === 'function' ? options.onProgress : null
  if (options.skipMedia) return { cached: 0, total: 0, skipped: true }
  const paths = [...new Set((questions || []).map(q => q.image_url).filter(Boolean))]
  const total = paths.length
  if (!total) return { cached: 0, total, skipped: false }
  let cache
  try { cache = await caches.open(MEDIA_CACHE) } catch { return { cached: 0, total, skipped: false } }
  let cached = 0
  onProgress?.({ done: 0, total })
  for (const path of paths) {
    try {
      const url = new URL(path, location.origin)
      if (url.origin !== location.origin) continue
      if (!await usableDiagram(await cache.match(url.href))) {
        const response = await fetch(url.href, { cache: 'no-store' })
        if (!await usableDiagram(response.clone())) continue
        await cache.put(url.href, response)
        if (!await usableDiagram(await cache.match(url.href))) continue
      }
      cached++
    } catch {
      // Report the shortfall to the caller. Preserve any previous pack.
    } finally {
      onProgress?.({ done: cached, total })
    }
  }
  return { cached, total, skipped: false }
}

/**
 * Resolve question images from the offline media cache as object URLs.
 *
 * Downloaded diagrams are separate from the service worker's public shell.
 * Read only this pack's media cache, never another app/version's response.
 * Callers revoke the returned object URLs on unmount.
 */
export async function offlineMediaUrls(questions) {
  const map = {}
  if (
    typeof caches === 'undefined' ||
    typeof location === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) return map

  await Promise.allSettled((questions || []).filter((question) => question?.image_url).map(async (question) => {
    try {
      const href = new URL(question.image_url, location.origin).href
      const cache = await caches.open(MEDIA_CACHE)
      const response = await cache.match(href)
      const url = await diagramUrl(response)
      if (url) map[question.id] = url
    } catch {
      // The player checks for incomplete media before starting the clock.
    }
  }))
  return map
}

// Retain the public practice helper for existing consumers and tests.
export const offlineQuestionPoints = questionPoints

export function buildOfflineResult(questions, answers, meta = {}) {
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
    ...(meta?.pack_id ? { offline_pack_id: meta.pack_id } : {}),
    ...(meta?.config ? { offline_config: meta.config } : {}),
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
