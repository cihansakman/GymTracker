import { MOODS, REST_DAY, moodLabel } from '../lib/animals'
import { formatDay, localDate, monthGrid } from '../lib/dates'
import Animal, { PixelArt } from './Animal'
import { CheckIcon } from './icons'
import { DayPaw, pawChange } from './Paws'
import { Skeleton } from './ui'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const label = (date, day, rest) => {
  if (!day) return `${formatDay(date)}${rest ? ': rest day' : ''}`
  return `${formatDay(date)}: ${day.categories.map((c) => c.name).join(', ')}${moodLabel(day.mood) ? `, felt ${moodLabel(day.mood)}` : ''}${day.paws ? `, ${pawChange(day.paws)}` : ''}`
}

/**
 * `days` maps YYYY-MM-DD to { categories, mood, paws } of the days trained. Each shows the animal of its mood over the
 * colours of its categories, and the paws won or lost. From the first of them on, past days without training get a moon.
 */
export default function Calendar({ year, month, days, loading, onPick }) {
  const today = localDate()
  const first = Object.keys(days).sort()[0]
  return (
    <div>
      <div aria-hidden className="grid grid-cols-7 py-1.5 text-center text-[0.8rem] font-semibold text-soft">
        {WEEKDAYS.map((d) => <span key={d}>{d}</span>)}
      </div>
      <div className="grid grid-cols-7">
        {monthGrid(year, month).flat().map((date, i) => {
          if (!date) return <span key={i} />
          const day = days[date]
          const rest = !day && first && date > first && date < today
          return (
            <button
              key={date}
              type="button"
              disabled={date > today && !day}
              aria-current={date === today ? 'date' : undefined}
              aria-label={label(date, day, rest)}
              onClick={() => onPick(date)}
              className="flex h-19 flex-col items-center justify-start rounded-xl active:bg-oat disabled:text-soft/70"
            >
              <span
                className={`grid h-5 min-w-5 place-items-center rounded-full px-1 font-display text-[0.9rem] leading-none tabular-nums ${
                  date === today ? 'bg-main font-bold text-white' : day ? 'font-bold' : ''
                }`}
              >
                {Number(date.slice(8))}
              </span>
              {loading && date <= today && <Skeleton className="size-7.5 !rounded-[9px]" />}
              {day && (
                <>
                  <span className="grid size-7.5 shrink-0 place-items-center overflow-hidden rounded-[9px] bg-day">
                    {MOODS.includes(day.mood) ? <Animal mood={day.mood} bare still className="size-full" /> : <CheckIcon className="size-5" />}
                  </span>
                  <span aria-hidden className="mt-px flex h-1.25 w-7.5 shrink-0 gap-px overflow-hidden rounded-full">
                    {day.categories.map((c) => <span key={c.id} className="flex-1" style={{ background: c.color_hex }} />)}
                  </span>
                  {!!day.paws && <DayPaw paws={day.paws} />}
                </>
              )}
              {rest && <span className="grid size-7.5 place-items-center"><PixelArt art={REST_DAY} bare className="size-5 opacity-40" /></span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
