// Thin API client. Talks to the backend via the Vite /api proxy in dev,
// and directly in prod (set VITE_API_URL to the backend origin).
const BASE = import.meta.env.VITE_API_URL ? import.meta.env.VITE_API_URL.replace(/\/$/, '') : ''

/** Resolve a question image_url so /media/... hits the API (Vite proxies /media in dev). */
export function mediaUrl(path) {
  if (!path) return null
  if (/^https?:\/\//i.test(path)) return path
  const rel = path.startsWith('/') ? path : `/${path}`
  const raw = import.meta.env.VITE_API_URL
  if (raw) {
    const origin = raw.replace(/\/$/, '').replace(/\/api$/, '')
    return `${origin}${rel}`
  }
  return rel
}

async function request(method, path, body, token, { signal, includeHeaders = false, duelPlayer, quizPlayer } = {}) {
  const headers = {}
  if (duelPlayer != null) headers['X-Duel-Player'] = String(duelPlayer)
  if (quizPlayer != null) headers['X-Quiz-Player'] = quizPlayer
  if (body) headers['Content-Type'] = 'application/json'
  // Admin endpoints use an explicit Bearer token (the admin token is never
  // stored in a cookie). User auth still rides the HttpOnly cookie; the
  // backend checks the cookie first, so a stale token cannot override it.
  if (token) headers.Authorization = `Bearer ${token}`
  // A stalled final POST is ambiguous too. After the deadline, check the
  // official record before allowing a retry. The server may still commit.
  if (!signal && duelPlayer != null && /\/(submit|compare)$/.test(path)) {
    signal = AbortSignal.timeout?.(15000)
  }
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'include',
    // Account state and official quiz responses are always revalidated by the
    // server. The app-shell worker also bypasses these requests entirely.
    cache: 'no-store',
    signal,
  })
  if (!res.ok) {
    let detail = `Request failed (${res.status})`
    try { detail = (await res.json()).detail || detail } catch (_) {}
    const error = new Error(typeof detail === 'string' ? detail : JSON.stringify(detail))
    error.status = res.status
    throw error
  }
  if (res.status === 204) return null
  const data = await res.json()
  return includeHeaders ? { data, headers: res.headers } : data
}

export const api = {
  learning: (classLevel, signal) => request('GET',
    '/quiz/learning?' + new URLSearchParams({ class_level: classLevel, interactive_formats: true, pair_formats: true, reading_passages: true, calculations: true, listening: true }), undefined, undefined, { signal }),
  health: () => request('GET', '/health'),
  register: (data) => request('POST', '/auth/register', data),
  login: (data) => request('POST', '/auth/login', data),
  logout: () => request('POST', '/auth/logout'),
  guest: (data) => request('POST', '/auth/guest', data),
  avatar: (data, token) => request('PATCH', '/auth/me/avatar', data, token),
  updateAvatar: (data, token) => request('PATCH', '/auth/me/avatar', data, token),
  curriculum: {
    manifest: () => request('GET', '/curriculum/manifest'),
    topics: (daily, offline, textOnly, level) => {
      if (offline) return request('GET', textOnly ? '/curriculum/topics?text_only=true' : '/curriculum/topics')
      const mode = daily ? 'daily=true' : 'practice_catalogue=true&interactive_formats=true&pair_formats=true&activity_subjects=true'
      return request('GET', `/curriculum/topics?${mode}&availability=true&class_level=${encodeURIComponent(level)}`)
    },
  },
  securityQuestions: [
    "What is your favourite subject in school?",
    "What is the name of your best friend?",
    "What is your favourite Ghanaian food?",
    "What is the name of your school?",
    "What is your favourite colour?",
    "What is your mother's first name?",
    "What is your favourite animal?",
    "What town or village were you born in?",
  ],
  pack: (data, token) => request('POST', '/quiz/pack', { ...data, practice_catalogue: !data.daily }, token),
  packWithAttempt: async (data, token, signal, player) => {
    const quizPlayer = String(player ?? 'anonymous')
    const response = await request('POST', '/quiz/pack', {
      ...data, practice_catalogue: !data.daily,
      ...(!data.daily && { mixed_formats: true, interactive_formats: true, pair_formats: true }),
    }, token, { signal, includeHeaders: true, quizPlayer })
    const confirmed = response.headers.get('X-Quiz-Player')
    if (confirmed !== quizPlayer) {
      throw new Error('Could not verify the player for this quiz. Reload your account before playing.')
    }
    const attemptId = response.headers.get('X-Quiz-Attempt-Id')
    if (!attemptId || !Array.isArray(response.data) || !response.data.length) {
      throw new Error('Could not start this quiz. Reload the page and try again.')
    }
    return {
      questions: response.data, attemptId, ownerId: confirmed === 'anonymous' ? null : Number(confirmed),
      dailyPractice: data.daily && response.headers.get('X-Daily-Practice') === 'true',
    }
  },
  // Practice-only pack that includes answer keys so the device can grade
  // offline. Never used for XP/leaderboards; see ADR 0003.
  offlinePack: (data, token, signal) => request('POST', '/quiz/offline-pack', { ...data, practice_catalogue: true }, token, { signal }),
  check: (data, token) => request('POST', '/quiz/check', data, token),
  submit: (data, token) => request('POST', '/quiz/submit', data, token),
  reportQuestion: data => request('POST', '/quiz/question-reports', data),
  leaderboard: (params) => request('GET', `/quiz/leaderboard?${new URLSearchParams(params)}`),
  // School-vs-school competition: monthly points aggregated per school code
  leaderboardSchools: (limit = 20) => request('GET', `/quiz/leaderboard/schools?${new URLSearchParams({ limit })}`),
  me: (token) => request('GET', '/auth/me', undefined, token),
  changePassword: (data, token) => request('PUT', '/auth/me/password', data, token),
  deleteAccount: (data, token) => request('DELETE', '/auth/me', data, token),
  challenge: {
    subjects: (signal) => request('GET', '/quiz/challenge/subjects', undefined, undefined, { signal }),
    chat: (code, signal) => request('GET', `/quiz/challenge/${encodeURIComponent(code)}/chat`, undefined, undefined, { signal }),
    chatControl: (code, action, seat) => request('POST', `/quiz/challenge/${encodeURIComponent(code)}/chat`, { action, seat }),
    say: (code, text) => request('POST', `/quiz/challenge/${encodeURIComponent(code)}/chat`, { text }),
    create: (data, token) => request('POST', '/quiz/challenge/create', data, token),
    // NOTE: there is no /quiz/challenge/{code}/join endpoint — joining simply
    // means fetching the challenge's deterministic question pack:
    compare: (code, signal, duelPlayer) => request('GET', `/quiz/challenge/${encodeURIComponent(code)}/compare`, undefined, undefined, { signal, duelPlayer }),
    questions: (code, token, duelPlayer) => request('GET',
      `/quiz/challenge/${encodeURIComponent(code)}/questions`, undefined, token, { duelPlayer }),
    play: (code, action, duelPlayer, token, signal) => request('POST',
      `/quiz/challenge/${encodeURIComponent(code)}/play`, action, token, { signal, duelPlayer }),
    submit: (data, token) => request('POST', `/quiz/challenge/${data.code}/submit`, data.answers, token, { duelPlayer: data.player }),
  },

  // ---- Cosmetic shop (Reward System Stage 4) ----
  shopCatalog: (token) => request('GET', '/shop/catalog', undefined, token),
  purchaseTheme: (data, token) => request('POST', '/shop/purchase', data, token),
  equipTheme: (data, token) => request('POST', '/shop/equip', data, token),

  // ---- Admin ----
  admin: {
    login: (data) => request('POST', '/admin/token', data),
    me: (token) => request('GET', '/admin/me', undefined, token),
    dashboard: (token) => request('GET', '/admin/dashboard', undefined, token),
    users: (params, token) => request('GET', `/admin/users?${new URLSearchParams(params || {})}`, undefined, token),
    userDetail: (id, token) => request('GET', `/admin/users/${id}`, undefined, token),
    setUserStatus: (id, data, token) => request('POST', `/admin/users/${id}/status`, data, token),
    questions: (params, token) => request('GET', `/admin/questions?${new URLSearchParams(params || {})}`, undefined, token),
    createQuestion: (data, token) => request('POST', '/admin/questions', data, token),
    updateQuestion: (id, data, token) => request('PUT', `/admin/questions/${id}`, data, token),
    deleteQuestion: (id, token) => request('DELETE', `/admin/questions/${id}`, undefined, token),
    setQuestionActive: (id, data, token) => request('POST', `/admin/questions/${id}/active`, data, token),
    schoolCodes: (token) => request('GET', '/admin/school-codes', undefined, token),
    createSchoolCodes: (data, token) => request('POST', '/admin/school-codes', data, token),
    updateSchoolCode: (id, data, token) => request('PATCH', `/admin/school-codes/${id}`, data, token),
    leaderboard: (params, token) => request('GET', `/admin/leaderboard?${new URLSearchParams(params || {})}`, undefined, token),
    monitor: (token) => request('GET', '/admin/monitor', undefined, token),
    cleanupGuests: (params, token) => request('DELETE', `/admin/cleanup/guests?${new URLSearchParams(params || {})}`, undefined, token),
    settings: (token) => request('GET', '/admin/settings', undefined, token),
    updateSetting: (key, data, token) => request('PUT', `/admin/settings/${key}`, data, token),
    questionReports: (params, token, signal) => request('GET',
      '/admin/question-reports?' + new URLSearchParams(params), undefined, token, { signal }),
    reviewQuestion: (id, decision, token) => request('POST', '/admin/question-reports/' + id, decision, token),
    chatReports: (token) => request('GET', '/admin/chat-reports', undefined, token),
    audit: (token) => request('GET', '/admin/audit', undefined, token),
    admins: (token) => request('GET', '/admin/admins', undefined, token),
    createAdmin: (data, token) => request('POST', '/admin/admins', data, token),
    exportUrl: (kind) => `${BASE}/admin/export/${kind}`,
    // Admin exports are authenticated; a plain <a href> cannot send the
    // Bearer header, so fetch the CSV and hand the caller a Blob.
    exportDownload: async (kind, params, token) => {
      const qs = new URLSearchParams(params || {}).toString()
      const res = await fetch(`${BASE}/admin/export/${kind}${qs ? `?${qs}` : ''}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!res.ok) throw new Error(`Export failed (${res.status})`)
      return res.blob()
    },
  },
}
