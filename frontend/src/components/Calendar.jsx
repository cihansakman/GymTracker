import { formatDay, localDate, monthGrid } from '../lib/dates'
import Plates from './Plates'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** `days` maps YYYY-MM-DD to the categories trained that day. */
export default function Calendar({ year, month, days, onPick }) {
  const today = localDate()
  return (
    <div className="rounded-2xl border border-line bg-card p-1.5">
      <div aria-hidden className="grid grid-cols-7 py-1.5 text-center text-[0.8rem] font-semibold text-soft">
        {WEEKDAYS.map((d) => <span key={d}>{d}</span>)}
      </div>
      <div className="grid grid-cols-7">
        {monthGrid(year, month).flat().map((date, i) => {
          if (!date) return <span key={i} />
          const trained = days[date]
          return (
            <button
              key={date}
              type="button"
              disabled={date > today && !trained}
              aria-current={date === today ? 'date' : undefined}
              aria-label={`${formatDay(date)}${trained ? `: ${trained.map((c) => c.name).join(', ')}` : ''}`}
              onClick={() => onPick(date)}
              className="flex h-16 flex-col items-center gap-0.5 rounded-xl pt-1 active:bg-oat disabled:text-soft/70"
            >
              <span
                className={`grid h-6 min-w-6 place-items-center rounded-full px-1 font-display text-[0.95rem] leading-none tabular-nums ${
                  date === today ? 'bg-ink font-bold text-white' : trained ? 'font-bold' : ''
                }`}
              >
                {Number(date.slice(8))}
              </span>
              {trained && <Plates categories={trained} className="h-7 w-[84%]" />}
            </button>
          )
        })}
      </div>
    </div>
  )
}
