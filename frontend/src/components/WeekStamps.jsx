import { m } from 'framer-motion'
import { MOODS, REST_DAY, moodLabel } from '../lib/animals'
import { api, query } from '../lib/api'
import { localDate, parseDate, weekDates } from '../lib/dates'
import { useLoad } from '../lib/hooks'
import Animal, { PixelArt } from './Animal'
import { CheckIcon } from './icons'

const weekday = (date, length) => parseDate(date).toLocaleDateString('en-GB', { weekday: length })

/**
 * The week from Monday to Sunday. A training day is stamped with the animal of its mood, a past day without
 * training gets a moon. `trained` holds the dates, the moods are only decoration and may arrive later.
 */
export default function WeekStamps({ trained, showRest }) {
  const today = localDate()
  const dates = weekDates(today)
  const { data } = useLoad(
    async () => ({ from: dates[0], sessions: await api.get(`/sessions?${query({ from: dates[0], to: dates[6] })}`) }),
    [trained.join()],
    'week',
  )
  // The last session of a day decides.
  const sessions = data?.from === dates[0] ? data.sessions : []
  const moods = Object.fromEntries(sessions.filter((s) => MOODS.includes(s.mood)).map((s) => [s.date, s.mood]))
  return (
    <ul className="mt-4 grid grid-cols-7 gap-1.5 text-center text-[0.8rem] font-semibold text-soft">
      {dates.map((date, i) => {
        const done = trained.includes(date)
        const rest = showRest && !done && date < today
        const mood = moods[date]
        return (
          <li key={date} aria-current={date === today ? 'date' : undefined}>
            <span className={`mb-1.5 grid aspect-square place-items-center overflow-hidden rounded-xl ${done ? 'bg-day text-ink' : 'bg-oat-deep/70'} ${date === today ? 'ring-2 ring-main ring-offset-2 ring-offset-card' : ''}`}>
              {done && (
                <m.span key={mood ?? 'none'} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.04 * i, duration: 0.2, ease: 'easeOut' }} className="grid size-full place-items-center">
                  {mood ? <Animal mood={mood} bare still className="size-full" /> : data && <CheckIcon />}
                </m.span>
              )}
              {rest && <PixelArt art={REST_DAY} bare className="size-[70%]" />}
            </span>
            <span aria-hidden>{weekday(date, 'short')}</span>
            <span className="sr-only">{weekday(date, 'long')}{done ? `: trained${mood ? `, felt ${moodLabel(mood)}` : ''}` : rest ? ': rest day' : ''}</span>
          </li>
        )
      })}
    </ul>
  )
}
