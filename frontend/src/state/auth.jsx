import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState } from 'react'
import { api, getToken, setToken, setUnauthorizedHandler } from '../lib/api'
import { applyTheme } from '../lib/themes'

const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState(getToken() ? 'checking' : 'ready') // checking | failed | ready
  const [notice, setNotice] = useState(null)

  const signOut = useCallback((message = null) => {
    setToken(null)
    setUser(null)
    setNotice(message)
    setStatus('ready')
  }, [])

  const signIn = useCallback(({ access_token, user: u }) => {
    setToken(access_token)
    setNotice(null)
    setUser(u)
  }, [])

  const check = useCallback(async () => {
    if (!getToken()) return
    setStatus('checking')
    try {
      setUser(await api.get('/auth/me'))
      setStatus('ready')
    } catch (e) {
      if (e.status !== 401) setStatus('failed')
    }
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(() => signOut('You were signed out. Please sign in again.'))
    check()
  }, [check, signOut])

  // After signing out the last colours stay, so the login page does not flash.
  useLayoutEffect(() => {
    if (user) applyTheme(user.theme)
  }, [user])

  return <AuthContext value={{ user, status, notice, check, signIn, signOut, updateUser: setUser }}>{children}</AuthContext>
}
