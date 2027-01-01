import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { api } from './api.js'
import { syncShopThemeForSession } from './rewards.js'

const AuthContext = createContext(null)

// Account-specific browser state that must not survive sign-out on a
// shared device: the cached last result/config and the shop theme choice.
function clearAccountLocalState() {
  delete window.__lastQuizUserId
  delete window.__lastQuizResult
  delete window.__lastQuizCfg
  delete window.__lastQuizBadgeIds
  for (const key of ['kwizbox_badges', 'kwizbox_badges_owner', 'kwizbox_last_result', 'kwizbox_last_cfg', 'kwiz_shop_theme']) {
    try { localStorage.removeItem(key) } catch {}
  }
  try { document.documentElement.removeAttribute('data-shop-theme') } catch {}
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loggingOut, setLoggingOut] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  // A response started before login/logout must not restore the old identity.
  const sessionVersion = useRef(0)
  // Quiz completion and Profile can refresh concurrently for one identity.
  // Only the newest request may replace that identity's cached progress.
  const refreshSequence = useRef(0)
  const logoutRequest = useRef(null)

  const refreshUser = useCallback(async () => {
    if (navigator.onLine === false) throw new Error('Connect to refresh your account.')
    const version = sessionVersion.current
    const sequence = ++refreshSequence.current
    let me
    try {
      me = await api.me()
    } catch (error) {
      // A different tab can sign out before we issue a quiz. Only a
      // confirmed sign-out may clear the account on a background refresh.
      if (error.status === 401 && version === sessionVersion.current && sequence === refreshSequence.current) {
        setUser(null)
        setToken(null)
        clearAccountLocalState()
      }
      throw error
    }
    // Only the guarded (current-session, newest) reply may change the
    // identity — and with it the shop theme. Stale replies are discarded.
    if (version === sessionVersion.current && sequence === refreshSequence.current) {
      setUser(me)
      syncShopThemeForSession(me?.progress?.rewards)
    }
    return me
  }, [])

  // A saved app shell is public, not a saved login. Offline startup must never
  // wait for a server or restore an identity from device storage. Revalidate
  // the HttpOnly cookie on reconnect; older responses cannot undo logout or
  // replace a newer login. Keep loading initial-only so reconnecting cannot
  // restart an in-progress quiz.
  useEffect(() => {
    let active = true
    async function load() {
      if (navigator.onLine === false) {
        goOffline()
        return
      }
      const version = sessionVersion.current
      const sequence = ++refreshSequence.current
      const current = () => active && version === sessionVersion.current
        && sequence === refreshSequence.current
      try {
        const me = await api.me()
        if (current()) {
          setUser(me)
          // Boot revalidation is a session change: dress the device in
          // this account's theme (Classic for guests / rewards-off),
          // never the previous account's stored pick.
          syncShopThemeForSession(me?.progress?.rewards)
        }
      } catch (_) {
        if (current()) {
          setUser(null)
          syncShopThemeForSession(null)
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    function goOffline() {
      // Invalidate identity reads, not a pending server-confirmed logout.
      // Connectivity cannot cancel the latest authentication mutation.
      refreshSequence.current += 1
      setUser(null)
      setToken(null)
      setLoading(false)
      // No authenticated identity offline: fall back to Classic until
      // reconnect revalidation re-applies this account's theme.
      syncShopThemeForSession(null)
    }
    window.addEventListener('online', load)
    window.addEventListener('offline', goOffline)
    load()
    return () => {
      active = false
      window.removeEventListener('online', load)
      window.removeEventListener('offline', goOffline)
    }
  }, [])

  function persist(usr) {
    // Also invalidate revalidation that began while login/logout was pending.
    // A pre-revocation /me response must not restore a successfully logged-out
    // identity after the logout response has already been accepted.
    sessionVersion.current += 1
    if (!usr || (user && user.id !== usr.id)) {
      // Sign-out, account switch or deletion: drop account-specific local state so
      // the next learner on a shared device never sees this account's
      // cached result or paid theme. Offline library packs stay (they are
      // device-local practice, cleared via Settings).
      clearAccountLocalState()
    }
    const effectiveUser = navigator.onLine === false ? null : usr
    setUser(effectiveUser)
    // Every sign-in (including switching accounts without signing out)
    // re-dresses the device in the new account's equipped theme, or
    // Classic when the account has none (guests, rewards off).
    syncShopThemeForSession(effectiveUser?.progress?.rewards)
    setToken(null)
    setLogoutError('')
  }

  async function authenticate(method, data) {
    const version = ++sessionVersion.current
    const r = await api[method](data)
    if (version === sessionVersion.current) persist(r.user)
    return r
  }

  function logout() {
    if (logoutRequest.current) return logoutRequest.current
    const version = ++sessionVersion.current
    setLoggingOut(true)
    setLogoutError('')
    logoutRequest.current = (async () => {
      try {
        await api.logout()
        if (version === sessionVersion.current) persist(null)
      } catch (error) {
        setLogoutError('Could not confirm logout. Check your connection and try again.')
        throw error
      } finally {
        setLoggingOut(false)
        logoutRequest.current = null
      }
    })()
    return logoutRequest.current
  }

  const value = {
    user, token, loading, refreshUser, logout, loggingOut, logoutError,
    isAuthed: !!user && !user.is_guest,
    isGuest: !!user && user.is_guest,
    register: (data) => authenticate('register', data),
    login: (data) => authenticate('login', data),
    guestLogin: (data) => authenticate('guest', data),
    // PUT /auth/me/password revokes existing sessions. Do not leave the
    // previous learner's profile visible or clear a newer login on success.
    async changePassword(data) {
      const version = sessionVersion.current
      await api.changePassword(data)
      if (version !== sessionVersion.current) return false
      persist(null)
      return true
    },
    async deleteAccount(data) {
      const version = ++sessionVersion.current
      await api.deleteAccount(data)
      if (version === sessionVersion.current) persist(null)
    },
    // Upgrade 8: update avatar customization
    async updateAvatar(data) {
      const version = sessionVersion.current
      const r = await api.updateAvatar(data)
      if (r && version === sessionVersion.current) persist(r)
      return r
    },
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
