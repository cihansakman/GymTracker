import { useEffect, useRef } from 'react'
import { formatClock, formatLength, formatTime } from '../lib/dates'
import { useNow } from '../lib/hooks'
import { kgText } from '../lib/stats'
import { lengthText } from './RestTimer'

const QUARTER = 15 * 60000

const Cell = ({ value, label }) => (
  <div className="flex min-w-0 flex-col-reverse justify-center">
    <dt className="text-[0.8rem] leading-tight text-soft">{label}</dt>
    <dd className="truncate font-display text-[1.3rem] leading-tight font-bold tabular-nums">{value}</dd>
  </div>
)

/** Today in one line. It stays at the top while scrolling. */
export default function Glance({ session, sets, volume, rest, onRest, onExpired }) {
  const live = !session.ended_at
  return (
    <div className="sticky top-[env(safe-area-inset-top)] z-10 -mx-4 bg-oat px-4 py-1.5 lg:static lg:mx-0 lg:p-0">
      <div className="overflow-hidden rounded-2xl border border-line bg-card">
        <dl className={`grid min-h-13 gap-x-3 pl-3.5 ${live ? 'grid-cols-[minmax(0,1fr)_minmax(0,0.55fr)_minmax(0,1.15fr)_auto]' : 'grid-cols-3'} lg:grid-cols-2 lg:gap-y-2 lg:py-3`}>
          {live ? <Elapsed session={session} /> : <Cell value={formatLength(session)} label="Time" />}
          <Cell value={sets} label="Sets" />
          <Cell value={kgText(volume, 0)} label="Volume" />
          {live && (
            <button type="button" onClick={onRest} aria-label={`Rest timer: ${lengthText(rest)}. Change`} className="flex min-h-11 min-w-16 flex-col justify-center border-l border-line px-3 text-left text-ink active:bg-oat-deep lg:-ml-3">
              <span className="font-display text-[1.3rem] leading-tight font-bold tabular-nums">{lengthText(rest)}</span>
              <span className="text-[0.8rem] leading-tight font-semibold underline underline-offset-2">Rest</span>
            </button>
          )}
        </dl>
        {live && <Ending session={session} onExpired={onExpired} />}
      </div>
    </div>
  )
}

function Elapsed({ session }) {
  const now = useNow()
  return <Cell value={formatClock((now - new Date(session.started_at)) / 1000)} label="Time" />
}

/** Speaks up in the last 15 minutes. Before that the end time is a quiet line under the title. */
function Ending({ session, onExpired }) {
  const now = useNow()
  const left = new Date(session.auto_end_at).getTime() - now
  const lastAsk = useRef(0)
  useEffect(() => {
    // The server decides. Ask again now and then in case this phone's clock runs ahead.
    if (left <= 0 && now - lastAsk.current > 15000) {
      lastAsk.current = now
      onExpired()
    }
  }, [left, now, onExpired])
  if (left > QUARTER) return null
  return (
    <p className="bg-butter px-3.5 py-1.5 font-semibold">
      {left > 0 ? `Ends by itself in ${Math.ceil(left / 60000)} min, at ${formatTime(session.auto_end_at)}` : 'Two hours are up. Ending this session'}
    </p>
  )
}
