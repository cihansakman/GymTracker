import { useEffect, useRef, useSyncExternalStore } from 'react'
import { slowRequests } from '../lib/api'
import { emptyParts } from '../lib/waiting'
import Animal from './Animal'

/** The raven hops in the middle of the page while something loads. The bars around it stay free to use. */
export default function LoadingRaven() {
  const slow = useSyncExternalStore(slowRequests.subscribe, slowRequests.get)
  const empty = useSyncExternalStore(emptyParts.subscribe, emptyParts.get)
  return (slow || empty) && <Raven />
}

/** A popover, because only the browser's top layer is drawn above an open dialog. */
function Raven() {
  const ref = useRef(null)
  useEffect(() => ref.current.showPopover?.(), [])
  return (
    <div ref={ref} popover="manual" role="status" className="raven pointer-events-none fixed inset-x-0 top-0 bottom-20 m-0 size-auto max-h-none max-w-none place-content-center justify-items-center gap-3 overflow-hidden bg-transparent text-ink lg:bottom-0 lg:left-60">
      <span className="hop block"><Animal mood="beast" still className="size-24 !rounded-3xl" /></span>
      <span className="raven-text font-display text-xl font-bold">Loading</span>
    </div>
  )
}
