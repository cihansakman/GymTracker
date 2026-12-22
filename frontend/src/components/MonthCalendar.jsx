import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { moodLabel } from '../lib/animals'
import { api, query } from '../lib/api'
import { formatDay, formatLength, formatMonth, formatTime, localDate, monthRange } from '../lib/dates'
import { useLoad, useOnVisible } from '../lib/hooks'
import { countText } from '../lib/stats'
import Animal from './Animal'
import Calendar from './Calendar'
import { BackIcon, NextIcon } from './icons'
import Plates, { CategoryTags } from './Plates'
import { ErrorNote, IconButton, Sheet } from './ui'

/** The training calendar with its own month switching, legend and day details. */
export default function MonthCalendar({ categories }) {
  const now = new Date()
  const [{ year, month }, setView] = useState({ year: now.getFullYear(), month: now.getMonth() })
  const [picked, setPicked] = useState(null)
  const key = `${year}-${month}`
  const { data, error, reload } = useLoad(
    async () => ({ key, sessions: await api.get(`/sessions?${query(monthRange(year, month))}`) }),
    [key],
  )
  useOnVisible(reload)

  // While another month loads, do not show the previous month's days.
  const ready = data?.key === key
  const sessions = useMemo(() => (ready ? data.sessions : []), [data, ready])
  const days = useMemo(() => {
    const ids = {}
    for (const s of sessions) ids[s.date] = [...(ids[s.date] || []), ...s.categories.map((c) => c.id)]
    return Object.fromEntries(Object.entries(ids).map(([d, list]) => [d, categories.filter((c) => list.includes(c.id))]))
  }, [sessions, categories])

  const move = (by) => {
    const d = new Date(year, month + by, 1)
    setView({ year: d.getFullYear(), month: d.getMonth() })
  }
  const isCurrent = year === now.getFullYear() && month === now.getMonth()
  const trained = Object.keys(days).length

  return (
    <section className="rounded-2xl border border-line bg-card p-2">
      <header className="flex items-center pt-1 pl-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-[1.2rem] leading-tight">{formatMonth(year, month)} <span className="font-medium text-soft">{year}</span></h2>
          <p aria-live="polite" className="min-h-5 text-sm text-soft">{!ready ? '' : trained ? `${countText(trained, 'day')} trained` : 'No sessions this month'}</p>
        </div>
        <IconButton label="Previous month" onClick={() => move(-1)}><BackIcon /></IconButton>
        <IconButton label="Next month" disabled={isCurrent} onClick={() => move(1)}><NextIcon /></IconButton>
      </header>
      <ErrorNote onRetry={reload}>{error}</ErrorNote>
      <Calendar year={year} month={month} days={days} onPick={setPicked} />
      <ul aria-label="Category colours" className="flex flex-wrap gap-x-3.5 gap-y-1.5 px-2 pt-1 pb-2 text-sm">
        {categories.map((c) => (
          <li key={c.id} className="flex items-center gap-1.5"><Plates categories={[c]} className="h-4 w-2.5" />{c.name}</li>
        ))}
      </ul>
      {picked && <DaySheet date={picked} sessions={sessions.filter((s) => s.date === picked)} onClose={() => setPicked(null)} />}
    </section>
  )
}

function DaySheet({ date, sessions, onClose }) {
  return (
    <Sheet title={formatDay(date)} onClose={onClose}>
      {!sessions.length && <p className="pb-6 text-soft">{date === localDate() ? 'No session yet today.' : 'No session on this day.'}</p>}
      <ul className="space-y-3 pb-2">
        {sessions.map((s) => (
          <li key={s.id}>
            <Link to={`/sessions/${s.id}`} className="key flex items-center gap-3 rounded-2xl border border-line bg-card p-3">
              <Animal mood={s.mood} className="size-14" />
              <span className="min-w-0 flex-1">
                <CategoryTags categories={s.categories} className="font-semibold" />
                <span className="mt-0.5 block text-[0.95rem] text-soft">
                  {[formatTime(s.started_at), s.ended_at ? formatLength(s) : 'still open', moodLabel(s.mood)].filter(Boolean).join(', ')}
                </span>
                <span className="block text-[0.95rem] text-soft">{countText(s.exercise_count, 'exercise')}, {countText(s.set_count, 'set')}</span>
              </span>
              <NextIcon className="size-5 text-soft" />
            </Link>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
