import test from 'node:test'
import assert from 'node:assert/strict'
import { buildOfflineResult, offlineQuestionPoints, canonicalOfflineMediaUrl, getOfflinePack, saveOfflinePack, offlineMediaUrls, clearOfflinePack } from '../src/offlinePractice.js'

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

test('a saved offline pack can be loaded and removed using the storage fallback', async () => {
  const originalStorage = globalThis.localStorage
  const values = new Map()
  const storage = {
    getItem(key) { return values.has(key) ? values.get(key) : null },
    setItem(key, value) { values.set(key, String(value)) },
    removeItem(key) { values.delete(key) },
  }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage })

  try {
    const { clearOfflinePack, getOfflinePack, saveOfflinePack } = await import('../src/offlinePractice.js')
    const saved = { config: { class_level: 'B9', subject: 'Mathematics' }, questions }
    values.set('kwizbox_offline_practice_pack', JSON.stringify(saved))
    assert.equal(await getOfflinePack(), null, 'pre-review packs must be downloaded again')
    values.set('kwizbox_offline_practice_pack', JSON.stringify({ release: '2026-12-reviewed-1', pack: saved }))
    assert.equal(await getOfflinePack(), null, 'previous question-bank releases must be downloaded again')
    const stored = await saveOfflinePack(saved)
    assert.deepEqual(await getOfflinePack(), stored)
    assert.deepEqual(stored.questions, saved.questions)
    assert.equal(stored.schema_version, 2)
    await clearOfflinePack()
    assert.equal(await getOfflinePack(), null)
  } finally {
    if (originalStorage === undefined) delete globalThis.localStorage
    else Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: originalStorage })
  }
})


const API_ORIGIN = 'https://kwizbox-gh.fly.dev'
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>'
const imageQuestions = [{ ...questions[0], image_url: '/media/questions/diagram.svg' }]

async function withOfflineStorage(run) {
  const originals = new Map(['localStorage', 'caches', 'location'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]))
  const values = new Map()
  const cacheValues = new Map()
  const state = { failStorage: false, failCache: false }
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem(key, value) { if (state.failStorage) throw new Error('quota'); values.set(key, String(value)) },
    removeItem: key => values.delete(key),
  }
  const cacheStorage = {
    async open(name) {
      if (!cacheValues.has(name)) cacheValues.set(name, new Map())
      const cache = cacheValues.get(name)
      return {
        async put(key, response) { if (state.failCache) throw new Error('quota'); cache.set(key, response.clone()) },
        async match(key) { return cache.get(key)?.clone() },
      }
    },
    async delete(name) { return cacheValues.delete(name) },
  }
  for (const [key, value] of Object.entries({ localStorage: storage, caches: cacheStorage, location: { origin: 'https://localhost' } })) {
    Object.defineProperty(globalThis, key, { configurable: true, value })
  }
  try { await run({ ...state, state, values, cacheValues }) }
  finally {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else delete globalThis[key]
    }
  }
}

const fetchSvg = async () => new Response(svg, { headers: { 'Content-Type': 'image/svg+xml' } })

test('offline media URLs use the API origin and reject other hosts, schemes, credentials and non-media paths', () => {
  assert.equal(canonicalOfflineMediaUrl('/media/questions/a.svg', API_ORIGIN), `${API_ORIGIN}/media/questions/a.svg`)
  assert.equal(canonicalOfflineMediaUrl(`${API_ORIGIN}/media/a.png`, API_ORIGIN), `${API_ORIGIN}/media/a.png`)
  for (const path of [
    'https://evil.example/media/a.svg', 'https://kwizbox-gh.fly.dev.evil.example/media/a.svg',
    '//evil.example/media/a.svg', 'http://kwizbox-gh.fly.dev/media/a.svg',
    'https://kwizbox-gh.fly.dev:444/media/a.svg', 'https://user@kwizbox-gh.fly.dev/media/a.svg',
    '/auth/me', '/media/a.svg?token=secret', '/media/a.svg#x', '/media/%2e%2e/auth/me',
  ]) assert.throws(() => canonicalOfflineMediaUrl(path, API_ORIGIN), /configured API media origin/)
})

test('saving a native-origin pack stages canonical public media before activating and resolves cached blobs', async () => {
  await withOfflineStorage(async ({ cacheValues }) => {
    const calls = []
    const saved = await saveOfflinePack({ questions: imageQuestions }, {
      apiOrigin: API_ORIGIN,
      fetchMedia: async (url, options) => { calls.push({ url, options }); return fetchSvg() },
    })
    assert.equal(saved.questions[0].image_url, `${API_ORIGIN}/media/questions/diagram.svg`)
    assert.equal((await getOfflinePack()).media_cache, saved.media_cache)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].options.credentials, 'omit')
    assert.equal(calls[0].options.redirect, 'error')
    assert.equal(calls[0].options.mode, 'cors')
    assert.ok(calls[0].options.signal instanceof AbortSignal)
    assert.equal(cacheValues.size, 1)
    const images = await offlineMediaUrls(saved)
    assert.match(images[1], /^blob:/)
    URL.revokeObjectURL(images[1])
    await clearOfflinePack()
    assert.equal(cacheValues.size, 0)
    assert.equal(await getOfflinePack(), null)
  })
})

test('a failed image or cache write preserves the active pack and removes only the staged cache', async () => {
  await withOfflineStorage(async ({ state, cacheValues }) => {
    const saved = await saveOfflinePack({ questions: imageQuestions }, { apiOrigin: API_ORIGIN, fetchMedia: fetchSvg })
    await assert.rejects(saveOfflinePack({ questions: [{ ...imageQuestions[0], id: 2 }] }, {
      apiOrigin: API_ORIGIN, fetchMedia: async () => new Response('missing', { status: 404 }),
    }), /readable image/)
    assert.deepEqual(await getOfflinePack(), saved)
    state.failCache = true
    await assert.rejects(saveOfflinePack({ questions: imageQuestions }, { apiOrigin: API_ORIGIN, fetchMedia: fetchSvg }), /quota/)
    assert.deepEqual(await getOfflinePack(), saved)
    assert.deepEqual([...cacheValues.keys()], [saved.media_cache])
  })
})

test('pack-storage failure after image staging preserves the prior pack and its images', async () => {
  await withOfflineStorage(async ({ state, cacheValues }) => {
    const saved = await saveOfflinePack({ questions: imageQuestions }, { apiOrigin: API_ORIGIN, fetchMedia: fetchSvg })
    state.failStorage = true
    await assert.rejects(saveOfflinePack({ questions: imageQuestions }, { apiOrigin: API_ORIGIN, fetchMedia: fetchSvg }), /previous pack was kept/)
    assert.deepEqual(await getOfflinePack(), saved)
    assert.deepEqual([...cacheValues.keys()], [saved.media_cache])
  })
})

test('HTML, redirects, empty images and oversized media are rejected without activating a pack', async () => {
  await withOfflineStorage(async ({ cacheValues }) => {
    const invalidResponses = [
      () => new Response('<html>error</html>', { headers: { 'Content-Type': 'text/html' } }),
      () => new Response('', { headers: { 'Content-Type': 'image/png' } }),
      () => new Response(svg, { headers: { 'Content-Type': 'image/svg+xml', 'Content-Length': 6 * 1024 * 1024 } }),
      () => new Response(new Uint8Array(5 * 1024 * 1024 + 1), { headers: { 'Content-Type': 'image/png' } }),
      () => ({ ok: true, redirected: true, headers: new Headers({ 'Content-Type': 'image/png' }) }),
      () => ({ ok: true, type: 'opaque', headers: new Headers({ 'Content-Type': 'image/png' }) }),
    ]
    for (const response of invalidResponses) {
      await assert.rejects(saveOfflinePack({ questions: imageQuestions }, { apiOrigin: API_ORIGIN, fetchMedia: async () => response() }))
      assert.equal(await getOfflinePack(), null)
      assert.equal(cacheValues.size, 0)
    }
  })
})

test('evicted offline images fail visibly instead of requesting the API', async () => {
  await withOfflineStorage(async ({ cacheValues }) => {
    const saved = await saveOfflinePack({ questions: imageQuestions }, { apiOrigin: API_ORIGIN, fetchMedia: fetchSvg })
    cacheValues.clear()
    await assert.rejects(offlineMediaUrls(saved), /saved image is missing/)
    assert.deepEqual(await getOfflinePack(), saved)
  })
})

test('invalid answer keys and duplicate question IDs never replace the last usable pack', async () => {
  await withOfflineStorage(async () => {
    const saved = await saveOfflinePack({ questions })
    for (const invalid of [[{ ...questions[0], answer_index: 9 }], [questions[0], questions[0]], []]) {
      await assert.rejects(saveOfflinePack({ questions: invalid }))
      assert.deepEqual(await getOfflinePack(), saved)
    }
  })
})
