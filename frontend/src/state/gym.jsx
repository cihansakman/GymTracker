import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../lib/api'
import { useOnVisible } from '../lib/hooks'
import { readSaved, save } from '../lib/saved'

const GymContext = createContext(null)
export const useGym = () => useContext(GymContext)

/** What every signed-in screen shares: the categories and the open session (null when there is none). */
export function GymProvider({ children }) {
  const [categories, setCategories] = useState(() => readSaved('categories') ?? null)
  const [active, setActive] = useState(undefined)
  const [error, setError] = useState(null)
  const loaded = useRef(false)
  const version = useRef(0)

  /** Tell the app about a session that was loaded, changed, ended or (with `gone`) deleted. */
  const syncActive = useCallback((session, gone = false) => {
    version.current++
    setActive((current) => {
      if (!gone && !session.ended_at) return session
      return current?.id === session.id ? null : current
    })
  }, [])

  const refresh = useCallback(async () => {
    setError(null)
    const seen = version.current
    try {
      const [session, list] = await Promise.all([
        api.get('/sessions/active'),
        loaded.current ? null : api.get('/categories'),
      ])
      if (list) {
        loaded.current = true
        setCategories(list)
        save('categories', list)
      }
      // A screen may have started or ended a session while we were asking.
      if (seen === version.current) setActive(session)
    } catch (e) {
      setError(e.message)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])
  useOnVisible(refresh)

  const value = useMemo(() => ({ categories, active, error, refresh, syncActive }), [categories, active, error, refresh, syncActive])
  return <GymContext value={value}>{children}</GymContext>
}
