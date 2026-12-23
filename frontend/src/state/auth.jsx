import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { api, getToken, setToken, setUnauthorizedHandler, wake } from '../lib/api'
import { clearSaved, readSaved, save } from '../lib/saved'
import { applyTheme } from '../lib/themes'

const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)

export function AuthProvider({ children }) {
  // Known from last time, so the app opens at once and checks the account behind the scenes.
  const [user, setUser] = useState(() => (getToken() && readSaved('user')) || null)
  const [status, setStatus] = useState(getToken() && !user ? 'checking' : 'ready') // checking | failed | ready
  const [revision, setRevision] = useState(0) // counts up when the server knew something else than we did
  const known = useRef(user)
  const [notice, setNotice] = useState(null)

  const signOut = useCallback((message = null) => {
    setToken(null)
    clearSaved()
    setUser(null)
    setNotice(message)
    setStatus('ready')
  }, [])

  const signIn = useCallback(({ access_token, user: u }) => {
    setToken(access_token)
    clearSaved()
    setNotice(null)
    setUser(u)
  }, [])

  const check = useCallback(async () => {
    const token = getToken()
    if (!token) {
      wake() // signing in comes next
      return
    }
    const before = known.current
    if (!before) setStatus('checking')
    try {
      const fresh = await api.get('/auth/me')
      // Drop an answer that is older than a change made while we waited.
      if (known.current !== before || token !== getToken()) return
      if (before && JSON.stringify(before) !== JSON.stringify(fresh)) setRevision((n) => n + 1)
      setUser(fresh)
      setStatus('ready')
    } catch (e) {
      if (e.status !== 401 && !before) setStatus('failed')
    }
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(() => signOut('You were signed out. Please sign in again.'))
    check()
  }, [check, signOut])

  // After signing out the last colours stay, so the login page does not flash.
  useLayoutEffect(() => {
    known.current = user
    if (!user) return
    save('user', user)
    applyTheme(user.theme)
  }, [user])

  return <AuthContext value={{ user, revision, status, notice, check, signIn, signOut, updateUser: setUser }}>{children}</AuthContext>
}
