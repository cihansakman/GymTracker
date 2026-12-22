import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Animal from '../components/Animal'
import Calendar from '../components/Calendar'
import { BackIcon, NextIcon } from '../components/icons'
import Plates, { CategoryTags } from '../components/Plates'
import { ErrorNote, IconButton, Loading, Sheet } from '../components/ui'
import { ANIMALS } from '../lib/animals'
import { api, query } from '../lib/api'
import { formatClock, formatDay, formatLength, formatMonth, formatTime, localDate, monthRange } from '../lib/dates'
import { useLoad, useNow, useOnVisible } from '../lib/hooks'
import { useGym } from '../state/gym'

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

export default function Home() {
  const { categories, active, error: gymError, refresh } = useGym()
  const now = new Date()
  const [{ year, month }, setView] = useState({ year: now.getFullYear(), month: now.getMonth() })
  const [picked, setPicked] = useState(null)
  const { data, error, loading, reload } = useLoad(
    async () => ({ key: `${year}-${month}`, sessions: await api.get(`/sessions?${query(monthRange(year, month))}`) }),
    [year, month],
  )
  useOnVisible(reload)

  // While another month loads, do not show the previous month's days.
  const sessions = useMemo(() => (data?.key === `${year}-${month}` ? data.sessions : []), [data, year, month])
  const days = useMemo(() => {
    const byDay = {}
    for (const s of sessions) (byDay[s.date] ??= new Set()) && s.categories.forEach((c) => byDay[s.date].add(c.id))
    return Object.fromEntries(Object.entries(byDay).map(([d, ids]) => [d, (categories || []).filter((c) => ids.has(c.id))]))
  }, [sessions, categories])

  const move = (by) => {
    const d = new Date(year, month + by, 1)
    setView({ year: d.getFullYear(), month: d.getMonth() })
  }
  const isCurrent = year === now.getFullYear() && month === now.getMonth()
  const trainedDays = Object.keys(days).length

  if (!categories) {
    return gymError ? <div className="pt-10"><ErrorNote onRetry={refresh}>{gymError}</ErrorNote></div> : <Loading />
  }

  return (
    <>
      <header className="flex items-center pb-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl leading-tight">{formatMonth(year, month)} <span className="font-medium text-soft">{year}</span></h1>
          <p className="min-h-6 text-soft" aria-live="polite">
            {data?.key !== `${year}-${month}` ? (loading ? 'Loading' : '') : trainedDays ? `${plural(trainedDays, 'day')} trained` : isCurrent ? 'No sessions yet this month' : 'No sessions this month'}
          </p>
        </div>
        <IconButton label="Previous month" onClick={() => move(-1)}><BackIcon /></IconButton>
        <IconButton label="Next month" disabled={isCurrent} onClick={() => move(1)}><NextIcon /></IconButton>
      </header>

      <div className="space-y-3">
        <ErrorNote onRetry={() => { reload(); refresh() }}>{error || gymError}</ErrorNote>
        {active && <ContinueBanner session={active} onExpired={() => { refresh(); reload() }} />}
        <Calendar year={year} month={month} days={days} onPick={setPicked} />
        <ul aria-label="Category colours" className="flex flex-wrap gap-x-4 gap-y-1.5 px-1.5 text-[0.95rem]">
          {categories.map((c) => (
            <li key={c.id} className="flex items-center gap-2"><Plates categories={[c]} className="h-5 w-3" />{c.name}</li>
          ))}
        </ul>
      </div>

      {picked && <DaySheet date={picked} sessions={sessions.filter((s) => s.date === picked)} onClose={() => setPicked(null)} />}
    </>
  )
}

function ContinueBanner({ session, onExpired }) {
  const now = useNow()
  const expired = now >= new Date(session.auto_end_at).getTime()
  useEffect(() => {
    if (expired) onExpired()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expired])
  return (
    <Link to={`/sessions/${session.id}`} className="key flex items-center gap-3 rounded-2xl border border-[#d9b14c] bg-butter-pale p-2.5 [--edge:#d9b14c]">
      {session.mood && <Animal mood={session.mood} className="size-13" />}
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg leading-tight font-bold">Session running</span>
        <span className="block truncate text-[0.95rem]">{session.categories.map((c) => c.name).join(', ')}</span>
      </span>
      <span className="pr-1 font-display text-xl font-bold tabular-nums">{formatClock((now - new Date(session.started_at)) / 1000)}</span>
    </Link>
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
              {s.mood && <Animal mood={s.mood} className="size-14" />}
              <span className="min-w-0 flex-1">
                <CategoryTags categories={s.categories} className="font-semibold" />
                <span className="mt-0.5 block text-[0.95rem] text-soft">
                  {formatTime(s.started_at)}, {s.ended_at ? formatLength(s) : 'still open'}{s.mood && `, ${ANIMALS[s.mood].label.toLowerCase()}`}
                </span>
                <span className="block text-[0.95rem] text-soft">{plural(s.exercise_count, 'exercise')}, {plural(s.set_count, 'set')}</span>
              </span>
              <NextIcon className="size-5 text-soft" />
            </Link>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
