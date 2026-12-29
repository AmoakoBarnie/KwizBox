import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildOfflineResult,
  cacheOfflineMedia,
  clearOfflinePack,
  connectionIsMetered,
  effectiveDownloadCount,
  getOfflineLibrary,
  getOfflinePack,
  getOfflinePackById,
  getOfflinePrefs,
  mergeOfflinePacks,
  offlineLibraryStats,
  offlinePackId,
  offlineQuestionPoints,
  offlineMediaUrls,
  recordOfflineAttempt,
  removeOfflinePack,
  requestOfflinePack,
  saveOfflinePack,
  saveOfflinePrefs,
} from '../src/offlinePractice.js'

const questions = [
  {
    id: 1,
    question: 'What is 2 + 2?',
    options: ['3', '4', '5', '6'],
    answer_index: 1,
    difficulty: 'Easy',
    topic: 'Addition',
    explanation: 'Add the two numbers.',
  },
  {
    id: 2,
    question: 'Which planet is known as the Red Planet?',
    options: ['Earth', 'Mars', 'Venus', 'Jupiter'],
    answer_index: 1,
    difficulty: 'Hard',
    topic: 'Space',
    explanation: 'Mars appears red because of iron-rich dust.',
  },
  {
    id: 3,
    question: 'The sun is a star.',
    options: ['True', 'False'],
    answer_index: 0,
    difficulty: 'Medium',
    topic: 'Space',
    explanation: 'The sun is the star at the centre of our solar system.',
  },
]

test('offline scoring applies the same base, speed, and streak rules', () => {
  assert.equal(offlineQuestionPoints('Easy', 12, 1), 15)
  assert.equal(offlineQuestionPoints('Hard', 36, 2), 28)
  assert.equal(offlineQuestionPoints('Medium', 60, 5), 30)
})

test('offline results include answer review and do not look like a server session', () => {
  const result = buildOfflineResult(questions, [
    { question_id: 1, selected_index: 1, seconds_taken: 12 },
    { question_id: 2, selected_index: 1, seconds_taken: 36 },
    { question_id: 3, selected_index: 1, seconds_taken: 8 },
  ])

  assert.equal(result.offline, true)
  assert.equal(result.session_id, 0)
  assert.equal(result.total, 3)
  assert.equal(result.correct, 2)
  assert.equal(result.accuracy, 2 / 3)
  assert.equal(result.score, 43)
  assert.equal(result.streak, 2)
  assert.deepEqual(result.points_breakdown, { Easy: 15, Hard: 28 })
  assert.equal(result.feedback[2].is_correct, false)
  assert.equal(result.feedback[2].correct_index, 0)
  assert.equal(result.feedback[2].explanation, questions[2].explanation)
  assert.deepEqual(result.points_breakdown_list, [
    { question_id: 1, points: 15 },
    { question_id: 2, points: 28 },
    { question_id: 3, points: 0 },
  ])
})

test('offline results reject answers for questions that are not in the saved pack', () => {
  assert.throws(
    () => buildOfflineResult(questions, [{ question_id: 99, selected_index: 0 }]),
    /missing from the offline pack/,
  )
})

function installStorage(values = new Map()) {
  const originalStorage = globalThis.localStorage
  const storage = {
    getItem(key) { return values.has(key) ? values.get(key) : null },
    setItem(key, value) { values.set(key, String(value)) },
    removeItem(key) { values.delete(key) },
  }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage })
  return function restore() {
    if (originalStorage === undefined) delete globalThis.localStorage
    else Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: originalStorage })
  }
}

test('a saved offline pack can be loaded and removed using the storage fallback', async () => {
  const restore = installStorage()

  try {
    const values = globalThis.localStorage
    const saved = { config: { class_level: 'B9', subject: 'Mathematics' }, questions }
    values.setItem('kwizbox_offline_practice_pack', JSON.stringify(saved))
    assert.equal(await getOfflinePack(), null, 'pre-review packs must be downloaded again')
    values.setItem('kwizbox_offline_practice_pack', JSON.stringify({ release: '2026-12-reviewed-1', pack: saved }))
    assert.equal(await getOfflinePack(), null, 'previous question-bank releases must be downloaded again')
    const stored = await saveOfflinePack(saved)
    const loaded = await getOfflinePack()
    assert.deepEqual(loaded.config, saved.config)
    assert.deepEqual(loaded.questions, saved.questions)
    assert.equal(loaded.id, offlinePackId(saved.config))
    assert.equal(stored.id, loaded.id)
    assert.ok(loaded.created_at, 'library entries gain a saved date')
    await clearOfflinePack()
    assert.equal(await getOfflinePack(), null)
  } finally {
    restore()
  }
})

test('the library keeps multiple packs, updates in place, and reports totals', async () => {
  const restore = installStorage()

  try {
    await clearOfflinePack()
    const maths = { config: { class_level: 'B9', subject: 'Mathematics' }, questions }
    const science = {
      config: { class_level: 'B9', subject: 'Science', topic: 'Space' },
      questions: [questions[1], questions[2]],
    }
    await saveOfflinePack(maths)
    await saveOfflinePack(science)

    const library = await getOfflineLibrary()
    assert.equal(library.length, 2)
    const stats = offlineLibraryStats(library)
    assert.equal(stats.pack_count, 2)
    assert.equal(stats.question_count, 5)
    assert.ok(stats.total_bytes > 0)

    const mathsId = offlinePackId(maths.config)
    assert.equal((await getOfflinePackById(mathsId)).questions.length, 3)
    assert.equal(await getOfflinePackById('missing'), null)

    // Re-saving the same selection updates that entry instead of duplicating it.
    const refreshed = { config: maths.config, questions: [questions[0]] }
    const updated = await saveOfflinePack(refreshed)
    assert.equal(updated.id, mathsId)
    const after = await getOfflineLibrary()
    assert.equal(after.length, 2)
    assert.equal(after.find((pack) => pack.id === mathsId).questions.length, 1)
    assert.ok(after[0].id === mathsId, 'the most recently updated pack sorts first')

    // Removing one pack leaves the others untouched.
    const remaining = await removeOfflinePack(offlinePackId(science.config))
    assert.equal(remaining.length, 1)
    assert.equal(remaining[0].id, mathsId)
    assert.equal(await getOfflinePackById(offlinePackId(science.config)), null)
  } finally {
    restore()
  }
})

test('a legacy single pack migrates into the library exactly once', async () => {
  const restore = installStorage()

  try {
    await clearOfflinePack()
    const legacy = { config: { class_level: 'B6', subject: 'English' }, questions }
    globalThis.localStorage.setItem(
      'kwizbox_offline_practice_pack',
      JSON.stringify({ release: '2026-12-reviewed-2', pack: legacy }),
    )
    const library = await getOfflineLibrary()
    assert.equal(library.length, 1)
    assert.equal(library[0].id, offlinePackId(legacy.config))
    assert.equal(globalThis.localStorage.getItem('kwizbox_offline_practice_pack'), null, 'legacy key is consumed')

    // A second read must not duplicate the migrated pack.
    assert.equal((await getOfflineLibrary()).length, 1)

    // Stale-release legacy packs are dropped, not migrated.
    await clearOfflinePack()
    globalThis.localStorage.setItem(
      'kwizbox_offline_practice_pack',
      JSON.stringify({ release: '2026-12-reviewed-1', pack: legacy }),
    )
    assert.deepEqual(await getOfflineLibrary(), [])
    assert.equal(globalThis.localStorage.getItem('kwizbox_offline_practice_pack'), null)
  } finally {
    restore()
  }
})

test('offline attempts are recorded per pack and capped', async () => {
  const restore = installStorage()

  try {
    await clearOfflinePack()
    assert.equal(await recordOfflineAttempt(null, { correct: 1, total: 2, score: 10 }), null)
    const saved = await saveOfflinePack({ config: { class_level: 'B9', subject: 'Computing' }, questions })
    await recordOfflineAttempt(saved.id, { correct: 2, total: 3, score: 43 })
    await recordOfflineAttempt(saved.id, { correct: 3, total: 3, score: 60 })
    let pack = await getOfflinePackById(saved.id)
    assert.equal(pack.history.length, 2)
    assert.deepEqual(
      [pack.history[0].correct, pack.history[0].total, pack.history[0].score],
      [2, 3, 43],
    )
    assert.equal(pack.history[1].accuracy, 1)

    for (let i = 0; i < 25; i += 1) {
      await recordOfflineAttempt(saved.id, { correct: 1, total: 3, score: 5 })
    }
    pack = await getOfflinePackById(saved.id)
    assert.equal(pack.history.length, 20, 'history keeps only the latest 20 attempts')

    // Updating the pack preserves its revision history.
    await saveOfflinePack({ config: { class_level: 'B9', subject: 'Computing' }, questions: [questions[0]] })
    pack = await getOfflinePackById(saved.id)
    assert.equal(pack.history.length, 20)
    assert.equal(pack.questions.length, 1)
  } finally {
    restore()
  }
})

test('offline results can carry their pack identity without looking like a server session', () => {
  const result = buildOfflineResult(questions, [{ question_id: 1, selected_index: 1 }], {
    pack_id: 'B9|Mathematics||',
    config: { class_level: 'B9', subject: 'Mathematics' },
  })
  assert.equal(result.offline_pack_id, 'B9|Mathematics||')
  assert.equal(result.offline_config.subject, 'Mathematics')
  assert.equal(result.session_id, 0)

  const plain = buildOfflineResult(questions, [{ question_id: 1, selected_index: 1 }])
  assert.equal('offline_pack_id' in plain, false)
})

test('download preferences round-trip and validate pack sizes', async () => {
  const restore = installStorage()

  try {
    await clearOfflinePack()
    assert.deepEqual(getOfflinePrefs(), { wifiOnly: false, lowData: false, packSize: 36 })
    saveOfflinePrefs({ wifiOnly: true, packSize: 24 })
    assert.deepEqual(getOfflinePrefs(), { wifiOnly: true, lowData: false, packSize: 24 })
    saveOfflinePrefs({ packSize: 999 })
    assert.equal(getOfflinePrefs().packSize, 24, 'unsupported pack sizes are ignored')
    saveOfflinePrefs({ lowData: true })
    assert.deepEqual(getOfflinePrefs(), { wifiOnly: true, lowData: true, packSize: 24 })
    await clearOfflinePack()
    assert.deepEqual(getOfflinePrefs(), { wifiOnly: false, lowData: false, packSize: 36 }, 'clearing local data resets prefs')
  } finally {
    restore()
  }
})

test('metered connections are detected for Wi-Fi-only downloads', () => {
  assert.equal(connectionIsMetered(undefined), false)
  assert.equal(connectionIsMetered({}), false)
  assert.equal(connectionIsMetered({ type: 'wifi', effectiveType: '3g' }), false)
  assert.equal(connectionIsMetered({ type: 'ethernet' }), false)
  assert.equal(connectionIsMetered({ type: 'cellular', effectiveType: '4g' }), true)
  assert.equal(connectionIsMetered({ saveData: true }), true)
  assert.equal(connectionIsMetered({ effectiveType: '3g' }), true)
  assert.equal(connectionIsMetered({ effectiveType: '2g' }), true)
  assert.equal(connectionIsMetered({ effectiveType: '4g' }), false)
})

test('downloaded diagrams are read only from the practice media cache', async () => {
  const originalCache = globalThis.caches
  const originalLocation = globalThis.location
  const opened = []
  globalThis.location = { origin: 'https://kwizbox.test' }
  globalThis.caches = {
    async match() { assert.fail('Must not search unrelated caches') },
    async open(name) {
      opened.push(name)
      return { async match(href) {
        assert.equal(href, 'https://kwizbox.test/media/questions/q.svg')
        return new Response('<svg xmlns="http://www.w3.org/2000/svg"/>', { headers: { 'Content-Type': 'image/svg+xml' } })
      } }
    },
  }
  try {
    const urls = await offlineMediaUrls([{ id: 4, image_url: '/media/questions/q.svg' }])
    assert.match(urls[4], /^blob:/)
    URL.revokeObjectURL(urls[4])
    assert.deepEqual(opened, ['kwizbox-offline-media'])
  } finally {
    if (originalCache === undefined) delete globalThis.caches
    else globalThis.caches = originalCache
    if (originalLocation === undefined) delete globalThis.location
    else globalThis.location = originalLocation
  }
})

test('legacy migration keeps the old key when the library write fails', async () => {
  const originalStorage = globalThis.localStorage
  const values = new Map()
  let quotaFull = true
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key) { return values.has(key) ? values.get(key) : null },
      setItem(key, value) {
        if (quotaFull && key === 'kwizbox_offline_library') throw new Error('QuotaExceededError')
        values.set(key, String(value))
      },
      removeItem(key) { values.delete(key) },
    },
  })

  try {
    await clearOfflinePack()
    const legacy = { config: { class_level: 'B6', subject: 'English' }, questions }
    globalThis.localStorage.setItem('kwizbox_offline_practice_pack', JSON.stringify({ release: '2026-12-reviewed-2', pack: legacy }))
    assert.equal((await getOfflineLibrary()).length, 1, 'pack remains readable from the legacy copy')
    assert.ok(
      globalThis.localStorage.getItem('kwizbox_offline_practice_pack'),
      'legacy key survives a failed migration write',
    )
    assert.equal((await getOfflineLibrary()).length, 1, 'pack is still there on the next load')
    quotaFull = false
    assert.equal((await getOfflineLibrary()).length, 1)
    assert.equal(
      globalThis.localStorage.getItem('kwizbox_offline_practice_pack'),
      null,
      'legacy key is consumed after a successful write',
    )
  } finally {
    if (originalStorage === undefined) delete globalThis.localStorage
    else Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: originalStorage })
  }
})

test('library merge combines both stores by most recent update', () => {
  const older = { id: 'a', updated_at: '2026-01-01T00:00:00.000Z', questions: [1] }
  const newer = { id: 'a', updated_at: '2026-02-01T00:00:00.000Z', questions: [1, 2] }
  const other = { id: 'b', updated_at: '2026-01-15T00:00:00.000Z', questions: [1] }

  // A newer localStorage copy beats an older IndexedDB copy, and distinct
  // packs from both stores are unioned (nothing saved becomes invisible).
  const merged = mergeOfflinePacks([older], [newer, other])
  assert.equal(merged.length, 2)
  assert.equal(merged.find((pack) => pack.id === 'a').questions.length, 2)

  // IndexedDB wins when both copies are equally recent.
  const tie = mergeOfflinePacks(
    [{ id: 'a', updated_at: newer.updated_at, questions: [1, 2, 3] }],
    [newer],
  )
  assert.equal(tie[0].questions.length, 3)

  // An older fallback copy never hides a newer IndexedDB copy.
  const idbNewer = mergeOfflinePacks([newer], [older])
  assert.equal(idbNewer[0].questions.length, 2)
})

test('recording an attempt for a removed pack leaves other histories unchanged', async () => {
  const restore = installStorage()

  try {
    await clearOfflinePack()
    const maths = await saveOfflinePack({ config: { class_level: 'B9', subject: 'Mathematics' }, questions })
    const english = await saveOfflinePack({ config: { class_level: 'B9', subject: 'English' }, questions })
    await removeOfflinePack(maths.id)

    const result = await recordOfflineAttempt(maths.id, { correct: 7, total: 10, score: 99 })
    assert.equal(result, null, 'a missing explicit pack id records nothing')
    assert.equal((await getOfflinePackById(english.id)).history.length, 0)

    // With no id supplied, the attempt still lands on the most recent pack.
    const recorded = await recordOfflineAttempt(null, { correct: 1, total: 3, score: 5 })
    assert.equal(recorded.id, english.id)
    assert.equal((await getOfflinePackById(english.id)).history.length, 1)
  } finally {
    restore()
  }
})

test('offline pack requests fall back to the legacy 20 cap after a rollback', async () => {
  const payload = { class_level: 'B9', subject: 'Mathematics', count: 36 }
  const calls = []
  const fetchPack = async (p) => {
    calls.push(p.count)
    if (p.count > 20) {
      const error = new Error('count must be between 1 and 20')
      error.status = 422
      throw error
    }
    return [{ id: 1 }]
  }
  // Rolled-back backend (20 cap): a 36 request is retried once at 20.
  assert.deepEqual(await requestOfflinePack(fetchPack, payload), [{ id: 1 }])
  assert.deepEqual(calls, [36, 20])
  // Requests already at/under the legacy cap are not retried.
  calls.length = 0
  await assert.rejects(
    requestOfflinePack(async () => {
      const error = new Error('bad selection')
      error.status = 422
      throw error
    }, { count: 12 }),
    /bad selection/,
  )
  // Non-validation failures propagate untouched.
  await assert.rejects(
    requestOfflinePack(async () => {
      const error = new Error('offline')
      error.status = 503
      throw error
    }, payload),
    /offline/,
  )
})

test('download counts respect the low-data cap for new packs and updates', () => {
  assert.equal(effectiveDownloadCount(36, { lowData: true }), 12)
  assert.equal(effectiveDownloadCount(24, { lowData: true }), 12)
  assert.equal(effectiveDownloadCount(36, { lowData: false }), 36)
  assert.equal(effectiveDownloadCount(18, { lowData: false }), 18)
  assert.equal(effectiveDownloadCount(0, { lowData: false }), 36)
  assert.equal(effectiveDownloadCount(undefined, { lowData: true }), 12)
  assert.equal(effectiveDownloadCount(3.9, { lowData: false }), 3)
})

test('low-data packs exclude diagrams when a legacy server ignores text_only', async () => {
  const fetchPack = async () => [{ id: 4, image_url: '/diagram.svg' }, { id: 5 }]
  assert.deepEqual(await requestOfflinePack(fetchPack, { count: 12, text_only: true }), [{ id: 5 }])
  assert.equal((await requestOfflinePack(fetchPack, { count: 12 })).length, 2)
})

test('diagram caching counts unavailable, duplicate, failed and unreadable media before saving', async () => {
  const original = { caches: globalThis.caches, location: globalThis.location, fetch: globalThis.fetch }
  const questions = ['a.svg', 'a.svg', 'bad.svg', 'lost.svg', 'https://elsewhere.test/not-local'].map(image_url => ({ image_url }))
  try {
    delete globalThis.caches
    assert.deepEqual(await cacheOfflineMedia(questions), { total: 4, cached: 0, skipped: false })
    assert.deepEqual(await cacheOfflineMedia([{ id: 1 }]), { total: 0, cached: 0, skipped: false })
    const calls = []
    const entries = new Map()
    globalThis.location = { origin: 'https://kwizbox.test' }
    globalThis.caches = { async open() { return {
      async match(href) { return entries.get(href)?.clone() },
      async put(href, response) { if (href.endsWith('a.svg')) entries.set(href, response) },
    } } }
    globalThis.fetch = async href => {
      calls.push(href)
      return href.endsWith('/bad.svg')
        ? new Response('<html>Not found</html>')
        : new Response('<svg xmlns="http://www.w3.org/2000/svg"/>', { headers: { 'Content-Type': 'image/svg+xml' } })
    }
    assert.deepEqual(await cacheOfflineMedia(questions), { total: 4, cached: 1, skipped: false })
    assert.equal((await cacheOfflineMedia(questions.slice(0, 2))).cached, 1)
    assert.deepEqual(calls.map(href => new URL(href).pathname), ['/a.svg', '/bad.svg', '/lost.svg'])
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
    }
  }
})
