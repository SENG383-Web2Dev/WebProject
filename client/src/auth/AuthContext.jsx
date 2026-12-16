import { useEffect, useState } from 'react'
import {
  SESSION_EXPIRED,
  TOKEN_STORAGE_KEY,
  clearStoredToken,
  fetchMeRequest,
  getStoredToken,
  loginRequest,
  logoutRequest,
  setStoredToken,
} from '../api/client.js'
import { AuthContext } from './useAuth.js'

/**
 * Provides authentication state, session restoration on reload, login and logout actions.
 */
export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getStoredToken())
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(() => Boolean(getStoredToken()))

  useEffect(() => {
    function expireSession() {
      clearStoredToken()
      setToken(null)
      setUser(null)
      setLoading(false)
    }

    // A different tab may have logged out or switched accounts.
    function syncSession(event) {
      if (event.key === TOKEN_STORAGE_KEY || event.key === null) {
        window.location.reload()
      }
    }

    window.addEventListener(SESSION_EXPIRED, expireSession)
    window.addEventListener('storage', syncSession)
    return () => {
      window.removeEventListener(SESSION_EXPIRED, expireSession)
      window.removeEventListener('storage', syncSession)
    }
  }, [])

  useEffect(() => {
    if (!getStoredToken()) {
      return
    }

    let ignore = false

    fetchMeRequest()
      .then((profile) => {
        if (!ignore) {
          setUser(profile)
          setLoading(false)
        }
      })
      .catch(() => {
        if (!ignore) {
          clearStoredToken()
          setToken(null)
          setUser(null)
          setLoading(false)
        }
      })

    return () => {
      ignore = true
    }
  }, [])

  async function login(email, password) {
    const data = await loginRequest(email, password)
    setStoredToken(data.token)
    setToken(data.token)
    setUser(data.user)
    return data.user
  }

  async function logout() {
    if (getStoredToken()) {
      try {
        await logoutRequest()
      } catch {
        // Ignore server/network errors when clearing the local session.
      }
    }
    clearStoredToken()
    setToken(null)
    setUser(null)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(user),
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
