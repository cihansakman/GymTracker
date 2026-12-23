import { useEffect } from 'react'

// How many parts of the page have nothing to show yet. The raven appears while there are any.
let count = 0
const listeners = new Set()
const change = (by) => {
  count += by
  listeners.forEach((fn) => fn())
}

export const emptyParts = {
  get: () => count > 0,
  subscribe: (fn) => {
    listeners.add(fn)
    return () => listeners.delete(fn)
  },
}

/** Call the raven for as long as this component is on the page. */
export function useWaiting() {
  useEffect(() => {
    change(1)
    return () => change(-1)
  }, [])
}
