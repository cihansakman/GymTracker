import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { moodLabel } from '../lib/animals'
import { api, query } from '../lib/api'
import { formatDay, formatLength, formatMonth, formatTime, localDate, monthRange } from '../lib/dates'
import { bestSet, workingCount } from '../lib/coach'
import { useLoad, useOnVisible } from '../lib/hooks'
import { describeSet } from '../lib/sets'
import { countText, kcalText } from '../lib/stats'
import Animal from './Animal'
import Calendar from './Calendar'
import { BackIcon, NextIcon } from './icons'
import { PawBadge, pawChange, pawText } from './Paws'
import Plates, { CategoryTags } from './Plates'
import { ErrorNote, IconButton, Sheet, Skeleton } from './ui'

/** The training calendar with its own month switching, legend and day details. */
export default function MonthCalendar({ categories }) {
  const now = new Date()
  const [{ year, month }, setView] = useState({ year: now.getFullYear(), month: now.getMonth() })
  const [picked, setPicked] = useState(null)
  const key = `${year}-${month}`
  const isCurrent = year === now.getFullYear() && month === now.getMonth()
  const { data, error, reload } = useLoad(
    async () => ({ key, sessions: await api.get(`/sessions?${query(monthRange(year, month))}`) }),
    [key],
  )
  useOnVisible(reload)

  // While another month loads, do not show the previous month's days.
  const ready = data?.key === key
  const sessions = useMemo(() => (ready ? data.sessions : []), [data, ready])
  const days = useMemo(() => {
    const found = {}
    for (const s of sessions) {
      const day = (found[s.date] ??= { ids: [], mood: null, paws: 0 })
      day.ids.push(...s.categories.map((c) => c.id))
      day.paws += s.paws
      day.mood = s.mood ?? day.mood // the last session of a day decides
    }
    return Object.fromEntries(Object.entries(found).map(([date, { ids, mood, paws }]) => [date, { mood, paws, categories: categories.filter((c) => ids.includes(c.id)) }]))
  }, [sessions, categories])

  const move = (by) => {
    const d = new Date(year, month + by, 1)
    setView({ year: d.getFullYear(), month: d.getMonth() })
  }
  const paws = sessions.reduce((n, s) => n + s.paws, 0)
  const trained = Object.keys(days).length
  const used = new Set(sessions.flatMap((s) => s.categories.map((c) => c.id)))
  const Head = trained ? Link : 'div'

  return (
    <section className="panel p-2">
      <header className="flex items-center pt-1 pl-2">
        <Head className="min-w-0 flex-1" {...(trained && { to: `/recap/${monthRange(year, month).from.slice(0, 7)}` })}>
          <h2 className="text-[1.2rem] leading-tight">{formatMonth(year, month)} <span className="font-medium text-soft">{year}</span></h2>
          <p aria-live="polite" className="min-h-5 text-sm text-soft">{!ready ? (error ? '' : 'Loading') : trained ? `${countText(trained, 'day')} trained${paws ? `, ${pawText(paws)}` : ''}` : 'No sessions this month'}{trained > 0 && <span className="font-semibold whitespace-nowrap text-ink"> · Recap<NextIcon className="inline size-3.5 align-[-0.15em]" /></span>}</p>
        </Head>
        <IconButton label="Previous month" onClick={() => move(-1)}><BackIcon /></IconButton>
        <IconButton label="Next month" disabled={isCurrent} onClick={() => move(1)}><NextIcon /></IconButton>
      </header>
      <ErrorNote onRetry={reload}>{error}</ErrorNote>
      <Calendar year={year} month={month} days={days} loading={!ready && !error} onPick={setPicked} />
      <ul aria-label="Category colours" className="flex min-h-8 flex-wrap gap-x-3.5 gap-y-1.5 px-2 pt-1 pb-2 text-sm">
        {categories.filter((c) => used.has(c.id)).map((c) => (
          <li key={c.id} className="flex items-center gap-1.5"><Plates categories={[c]} className="h-4 w-2.5" />{c.name}</li>
        ))}
      </ul>
      {picked && <DaySheet date={picked} sessions={sessions.filter((s) => s.date === picked)} onClose={() => setPicked(null)} />}
    </section>
  )
}

function DaySheet({ date, sessions, onClose }) {
  const today = date === localDate()
  return (
    <Sheet title={formatDay(date)} onClose={onClose}>
      {!sessions.length && <p className="pb-4 text-soft">{today ? 'No session yet today.' : 'No session on this day.'}</p>}
      <ul className="space-y-3">
        {sessions.map((s) => <DaySession key={s.id} summary={s} />)}
      </ul>
      <div className="space-y-2 py-3">
        {today && !sessions.length && <Link to="/start" className={`${linkKey} bg-main text-white [--edge:var(--color-main-deep)]`}>Start a session</Link>}
        {date <= localDate() && <Link to={`/past?date=${date}`} className={`${linkKey} border border-line bg-card`}>{sessions.length ? 'Log another workout' : 'Log a past workout'}</Link>}
      </div>
    </Sheet>
  )
}
const linkKey = 'key flex min-h-12 items-center justify-center rounded-2xl px-4 font-display text-lg font-semibold'

/** One session of a day. Its exercises are fetched only now that the day is open. */
function DaySession({ summary: s }) {
  const { data, error, reload } = useLoad(() => api.get(`/sessions/${s.id}`), [s.id])
  return (
    <li className="panel p-3">
      <div className="flex items-center gap-3">
        <Animal mood={s.mood} className="size-14" />
        <div className="min-w-0 flex-1">
          <CategoryTags categories={s.categories} className="font-semibold" />
          {!!s.paws && <PawBadge paws={s.paws} className="float-right" />}
          <p className="mt-0.5 text-[0.95rem] text-soft">{[formatTime(s.started_at), !s.ended_at && 'still open', moodLabel(s.mood)].filter(Boolean).join(', ')}</p>
          <p className="text-[0.95rem] text-soft">{[data ? countText(workingCount(data), 'working set') : countText(s.set_count, 'set'), data?.calories && `about ${kcalText(data.calories)}`, s.ended_at && formatLength(s)].filter(Boolean).join(', ')}</p>
        </div>
      </div>
      <ErrorNote onRetry={reload}>{error}</ErrorNote>
      {!data && !error && <Skeleton className="mt-3 h-24" />}
      {data?.exercises.length > 0 && (
        <ul className="mt-3 divide-y divide-line border-t border-line">
          {data.exercises.map(({ id, exercise, sets, paws }) => {
            const best = bestSet(exercise.tracking_type, sets)
            return (
              <li key={id} className="flex items-baseline justify-between gap-3 py-2">
                <span className="min-w-0 flex-1 leading-snug">{exercise.name}{!!paws && <span className={`font-display font-semibold whitespace-nowrap ${paws < 0 ? 'text-soft' : 'text-main-deep'}`}> {pawChange(paws)}</span>}</span>
                <span className="shrink-0 font-display font-semibold tabular-nums">{best ? describeSet(exercise.tracking_type, best) : 'no sets'}</span>
              </li>
            )
          })}
        </ul>
      )}
      <Link to={`/sessions/${s.id}`} className="-mb-1.5 flex min-h-11 items-center justify-center gap-1 border-t border-line font-semibold text-ink">Open full session<NextIcon className="size-4" /></Link>
    </li>
  )
}
