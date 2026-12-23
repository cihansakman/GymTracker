import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { readSaved, save } from './saved'

/** Run an async action once at a time, keeping its error for display. Resolves to undefined on failure. */
export function useAction(fn) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const locked = useRef(false)
  const latest = useRef(fn)
  latest.current = fn

  const run = useCallback(async (...args) => {
    if (locked.current) return undefined
    locked.current = true
    setBusy(true)
    setError(null)
    try {
      return await latest.current(...args)
    } catch (e) {
      setError(e.message)
      return undefined
    } finally {
      locked.current = false
      setBusy(false)
    }
  }, [])

  return { run, busy, error, setError }
}

/**
 * Load data when `deps` change; answers to outdated requests are dropped. With `saveAs` the data is kept on the
 * device and shown at once the next time, until the fresh data arrives.
 */
export function useLoad(fn, deps, saveAs = null) {
  const [state, setState] = useState(() => ({ data: saveAs ? readSaved(saveAs) : undefined, error: null, loading: true }))
  const ticket = useRef(0)
  const reload = useCallback(async () => {
    const mine = ++ticket.current
    setState((s) => ({ ...s, error: null, loading: true }))
    try {
      const data = await fn()
      if (mine !== ticket.current) return
      if (saveAs) save(saveAs, data)
      setState({ data, error: null, loading: false })
    } catch (e) {
      if (mine === ticket.current) setState((s) => ({ ...s, error: e.message, loading: false }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => {
    reload()
    return () => {
      ticket.current++
    }
  }, [reload])
  return { ...state, reload }
}

export function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

/** Call fn when the app comes back to the foreground. */
export function useOnVisible(fn) {
  const latest = useRef(fn)
  latest.current = fn
  useEffect(() => {
    const on = () => document.visibilityState === 'visible' && latest.current()
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])
}

export function useMedia(queryText) {
  const [matches, setMatches] = useState(() => window.matchMedia(queryText).matches)
  useEffect(() => {
    const media = window.matchMedia(queryText)
    const on = () => setMatches(media.matches)
    on()
    media.addEventListener('change', on)
    return () => media.removeEventListener('change', on)
  }, [queryText])
  return matches
}

/** Width of an element in px, for charts that draw at real size so their text never shrinks. */
export function useWidth() {
  const ref = useRef(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    setWidth(el.clientWidth)
    const observer = new ResizeObserver(() => setWidth(el.clientWidth))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}

export function useDebounced(value, ms) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return v
}
