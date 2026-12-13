import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { api } from './api.js'
import { createSessionQueue } from './sessionQueue.js'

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
  const sessionQueue = useRef(null)
  if (!sessionQueue.current) sessionQueue.current = createSessionQueue()

  const refreshUser = useCallback(async () => {
    const version = sessionVersion.current
    const sequence = ++refreshSequence.current
    try {
      const me = await api.me()
      if (version === sessionVersion.current && sequence === refreshSequence.current) setUser(me)
      return me
    } catch (error) {
      if ((error.status === 401 || error.code === 'SESSION_STORAGE_ERROR') && version === sessionVersion.current
          && sequence === refreshSequence.current) setUser(null)
      throw error
    }
  }, [])

  // An offline cold launch must reach saved practice immediately. A network
  // failure does not prove that the native/browser session has expired.
  useEffect(() => {
    let active = true
    async function load() {
      if (navigator.onLine === false) {
        if (active) setLoading(false)
        return
      }
      const version = sessionVersion.current
      const sequence = ++refreshSequence.current
      try {
        const me = await api.me()
        if (active && version === sessionVersion.current && sequence === refreshSequence.current) setUser(me)
      } catch (error) {
        if (active && (error.status === 401 || error.code === 'SESSION_STORAGE_ERROR') && version === sessionVersion.current
            && sequence === refreshSequence.current) setUser(null)
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    window.addEventListener('online', load)
    return () => { active = false; window.removeEventListener('online', load) }
  }, [])

  function persist(usr) {
    setUser(usr)
    setToken(null)
    setLogoutError('')
  }

  function mutateSession(operation) {
    return sessionQueue.current(async () => {
      ++sessionVersion.current
      try { return await operation() }
      catch (error) {
        if (error.code === 'SESSION_STORAGE_ERROR') persist(null)
        throw error
      }
      finally {
        // Also fence /me requests that began during the identity change.
        ++sessionVersion.current
      }
    })
  }

  function authenticate(method, data) {
    return mutateSession(async () => {
      const r = await api[method](data)
      persist(r.user)
      return r
    })
  }

  function logout() {
    if (logoutRequest.current) return logoutRequest.current
    setLoggingOut(true)
    setLogoutError('')
    logoutRequest.current = mutateSession(async () => {
      try {
        await api.logout()
        persist(null)
      } catch (error) {
        setLogoutError('Could not confirm logout. Check your connection and try again.')
        throw error
      } finally {
        setLoggingOut(false)
        logoutRequest.current = null
      }
    })
    return logoutRequest.current
  }

  const value = {
    user, token, loading, refreshUser, logout, loggingOut, logoutError,
    isAuthed: !!user && !user.is_guest,
    isGuest: !!user && user.is_guest,
    register: (data) => authenticate('register', data),
    login: (data) => authenticate('login', data),
    guestLogin: (data) => authenticate('guest', data),
    deleteAccount(data) {
      return mutateSession(async () => {
        await api.deleteAccount(data)
        persist(null)
      })
    },
    changePassword(data) {
      return mutateSession(async () => {
        const result = await api.changePassword(data)
        // The server invalidates every previous credential after a password
        // change. The native bridge erases its cookie before returning.
        persist(null)
        return result
      })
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
