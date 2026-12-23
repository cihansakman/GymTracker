import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { slowRequests } from '../lib/api'
import { emptyParts } from '../lib/waiting'
import Animal from './Animal'

/** The raven hops in the middle of the page while something loads. The bars around it stay free to use. */
export default function LoadingRaven() {
  const slow = useSyncExternalStore(slowRequests.subscribe, slowRequests.get)
  const empty = useSyncExternalStore(emptyParts.subscribe, emptyParts.get)
  return (slow || empty) && <Raven slow={slow} />
}

/** A popover, because only the browser's top layer is drawn above an open dialog. */
function Raven({ slow }) {
  const ref = useRef(null)
  const [long, setLong] = useState(false)
  useEffect(() => {
    ref.current.showPopover?.()
    const id = setTimeout(() => setLong(true), 25_000)
    return () => clearTimeout(id)
  }, [])
  const waking = slow === 'waking'
  return (
    <div ref={ref} popover="manual" role="status" className="raven pointer-events-none fixed inset-x-0 top-0 bottom-20 m-0 size-auto max-h-none max-w-none place-items-center overflow-hidden bg-transparent text-ink lg:bottom-0 lg:left-60">
      <div className={`flex flex-col items-center rounded-[2rem] bg-card px-8 pt-12 pb-6 text-center shadow-[0_2px_8px_rgb(45_34_48/0.1),0_16px_48px_rgb(45_34_48/0.2)] ${slow ? 'w-72' : ''}`}>
        <span className="hop block"><Animal mood="beast" still className="size-24 !rounded-3xl" /></span>
        <span className="hop-shadow mt-2.5 block h-2 w-14 rounded-full bg-ink/15" />
        <span className={slow ? 'mt-4 font-display text-xl font-semibold' : 'sr-only'}>{!slow ? 'Loading' : !waking ? 'Still loading' : long ? 'Almost awake' : 'Waking up the server'}</span>
        {waking && <span className="mt-0.5 text-[0.95rem] text-soft">It naps when nobody trains. This can take up to a minute.</span>}
      </div>
    </div>
  )
}
