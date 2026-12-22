import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../lib/api'

const FavoritesContext = createContext(null)

/**
 * Favourite exercises, shown at once and saved behind the scenes. Lists keep the `is_favorite` they
 * were loaded with; what the user toggles since then lives here, so every screen agrees.
 */
export function FavoritesProvider({ children }) {
  const [changed, setChanged] = useState(() => new Map())
  const [message, setMessage] = useState(null)
  const wanted = useRef(new Map())
  const running = useRef(new Set())

  const show = (id, value) => setChanged((m) => new Map(m).set(id, value))

  const set = useCallback(async (exercise, value) => {
    const { id } = exercise
    wanted.current.set(id, value)
    show(id, value)
    setMessage(null)
    if (running.current.has(id)) return // the loop below picks up the newest wish
    running.current.add(id)
    let saved = !value
    try {
      while (wanted.current.get(id) !== saved) {
        const next = wanted.current.get(id)
        await (next ? api.put(`/exercises/${id}/favorite`) : api.del(`/exercises/${id}/favorite`))
        saved = next
      }
    } catch (e) {
      show(id, saved)
      setMessage(`${exercise.name} was not ${wanted.current.get(id) ? 'added to' : 'removed from'} your favourites. ${e.message}`)
    } finally {
      running.current.delete(id)
    }
  }, [])

  const value = useMemo(() => ({ changed, set }), [changed, set])
  return (
    <FavoritesContext value={value}>
      {children}
      {message && <Toast onClose={() => setMessage(null)}>{message}</Toast>}
    </FavoritesContext>
  )
}

export const useFavorites = () => useContext(FavoritesContext)

export function useFavorite(exercise) {
  const { changed, set } = useFavorites()
  const on = changed.get(exercise.id) ?? exercise.is_favorite
  return [on, () => set(exercise, !on)]
}

/** A popover, because only the browser's top layer is drawn above an open dialog. */
function Toast({ children, onClose }) {
  const ref = useRef(null)
  useEffect(() => {
    ref.current.showPopover?.()
    const id = setTimeout(onClose, 6000)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [children])
  return (
    <div ref={ref} popover="manual" role="alert" className="fixed inset-x-4 top-auto bottom-[calc(env(safe-area-inset-bottom)+6.5rem)] mx-auto w-auto max-w-md rounded-xl border border-rust bg-rust-pale px-4 py-3 text-rust-deep shadow-lg">
      {children}
    </div>
  )
}
