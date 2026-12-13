import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { api } from './api.js'

const AuthContext = createContext(null)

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
    const version = sessionVersion.current
    const sequence = ++refreshSequence.current
    const me = await api.me()
    if (version === sessionVersion.current && sequence === refreshSequence.current) setUser(me)
    return me
  }, [])

  // On mount, validate the session (cookies are read server-side, never by JS).
  useEffect(() => {
    let active = true
    const version = sessionVersion.current
    async function load() {
      try {
        const me = await api.me()
        if (active && version === sessionVersion.current) setUser(me)
      } catch (_) {
        if (active && version === sessionVersion.current) setUser(null)
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => { active = false }
  }, [])

  function persist(usr) {
    setUser(usr)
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
