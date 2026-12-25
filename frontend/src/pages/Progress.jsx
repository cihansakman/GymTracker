import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { LineChart } from '../components/charts'
import ExerciseInfo, { exerciseMeta } from '../components/ExerciseInfo'
import { NextIcon, SearchIcon } from '../components/icons'
import ProgressOverview from '../components/ProgressOverview'
import Star from '../components/Star'
import { Card, EmptyCard, Choice, ErrorNote, PageHeader, SkeletonCards } from '../components/ui'
import { api } from '../lib/api'
import { localDate, parseDate } from '../lib/dates'
import { useLoad, useMedia } from '../lib/hooks'
import { readSaved, save } from '../lib/saved'
import { isPerHand } from '../lib/sets'
import { agoText, bestText, countText, kgText, metricsFor, shortDay } from '../lib/stats'

/**
 * An overview of everything, and every exercise by itself: a list on phones that opens a detail page,
 * list and detail side by side on wide screens. The part used last opens first.
 */
export default function Progress() {
  const { id } = useParams()
  const wide = useMedia('(width >= 64rem)')
  const navigate = useNavigate()
  const [tab, setTab] = useState(() => readSaved('progress-tab') ?? 'overview')
  const { data: logged, error, reload } = useLoad(() => api.get('/stats/exercises'), [])

  if (id && !wide) return <Detail key={id} id={id} back />
  const shownId = id || logged?.[0]?.exercise.id
  const shown = id ? 'exercises' : tab
  const choose = (next) => {
    save('progress-tab', next)
    setTab(next)
    if (id) navigate('/progress')
  }
  return (
    <>
      <PageHeader title="Progress" />
      {logged?.length !== 0 && <div className="mb-4 md:max-w-88"><Choice label="Show" value={shown} onChange={choose} options={[['overview', 'Overview'], ['exercises', 'Exercises']]} /></div>}
      {shown === 'overview' && logged?.length !== 0 ? <ProgressOverview /> : <>
      <ErrorNote onRetry={reload}>{error}</ErrorNote>
      {!logged && !error && <SkeletonCards label="Loading your exercises" heights={['h-13', 'h-18', 'h-18', 'h-18', 'h-18']} className="space-y-3 lg:w-88" />}
      {logged?.length === 0 && (
        <EmptyCard title="See yourself get stronger" action={{ to: '/start', label: 'Start a session' }}>
          <p>Every exercise you log gets its own page here, with your best set and a chart over time.</p>
        </EmptyCard>
      )}
      {logged?.length > 0 && (
        <div className="lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start lg:gap-6">
          <LoggedList logged={logged} selected={wide ? Number(shownId) : null} />
          {wide && <Detail key={shownId} id={shownId} />}
        </div>
      )}
      </>}
    </>
  )
}

function LoggedList({ logged, selected }) {
  const [text, setText] = useState('')
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = logged.filter((l) => words.every((w) => l.exercise.name.toLowerCase().includes(w)))
  const today = localDate()
  return (
    <div>
      <label className="mb-3 flex h-13 items-center gap-2.5 rounded-xl border-2 border-line bg-card px-3.5 focus-within:border-soft">
        <SearchIcon className="size-5 text-soft" />
        <input type="search" aria-label="Search your exercises" placeholder="Search your exercises" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} className="min-w-0 flex-1 bg-transparent text-[1.0625rem] outline-none placeholder:text-soft/70" />
      </label>
      {!shown.length && <p className="py-6 text-center text-soft">You have not logged “{text.trim()}” yet.</p>}
      <ul className="grid gap-2.5 md:grid-cols-2 lg:grid-cols-1">
        {shown.map(({ exercise, sessions, last_date, best }) => (
          <li key={exercise.id}>
            <Link
              to={`/progress/${exercise.id}`}
              aria-current={selected === exercise.id || undefined}
              className={`flex h-full min-h-18 items-center gap-3 px-3.5 py-2.5 ${selected === exercise.id ? 'rounded-2xl bg-main-pale ring-1 ring-main' : 'panel'}`}
            >
              <span className="min-w-0 flex-1">
                <span className="block leading-snug font-semibold">{exercise.name}</span>
                <span className="block text-sm text-soft">{countText(sessions, 'session')}, last {agoText(last_date, today)}</span>
              </span>
              <span className="max-w-[45%] shrink-0 text-right font-display text-[1.05rem] leading-tight font-bold">{bestText(best)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Detail({ id, back }) {
  const { data, error, reload } = useLoad(() => api.get(`/stats/exercises/${id}`), [id])
  const [metricId, setMetricId] = useState(null)
  const [info, setInfo] = useState(false)
  const [all, setAll] = useState(false)

  if (!data) {
    return (
      <div>
        {back && <PageHeader title="Progress" back="/progress" />}
        {error ? <ErrorNote onRetry={reload}>{error}</ErrorNote> : <SkeletonCards label="Loading exercise" heights={['h-24', 'h-72', 'h-48']} />}
      </div>
    )
  }

  const { exercise, best, points } = data
  const metrics = metricsFor(exercise.tracking_type, points)
  const metric = metrics.find((x) => x.id === metricId) || metrics[0]
  const years = new Set(points.map((p) => p.date.slice(0, 4))).size > 1
  const series = metric ? points.filter((p) => p[metric.key] != null).map((p) => ({
    key: p.session_id, time: parseDate(p.date).getTime(), value: p[metric.key], label: shortDay(p.date, true), tick: shortDay(p.date),
  })) : []
  const history = [...points].reverse()
  const today = localDate()

  return (
    <div className="space-y-4">
      <div>
      {back ? <PageHeader title={exercise.name} back="/progress"><Star exercise={exercise} /></PageHeader> : (
        <div className="flex items-center gap-2"><h2 className="flex-1 text-2xl">{exercise.name}</h2><Star exercise={exercise} /></div>
      )}
      <div className="-mt-2 flex flex-wrap items-center justify-between gap-x-4 text-soft">
        <p>{exerciseMeta(exercise)}{isPerHand(exercise) && ', weights per hand'}</p>
        <button type="button" onClick={() => setInfo(true)} className="min-h-11 font-semibold text-ink underline underline-offset-4">How to</button>
      </div>
      </div>

      <Card>
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-[0.95rem] text-soft">Best set</dt>
            <dd className="font-display text-2xl leading-tight font-bold">{bestText(best)}</dd>
            {best && <dd className="text-sm text-soft">{agoText(best.date, today)}</dd>}
          </div>
          {best?.e1rm_kg != null && (
            <div>
              <dt className="text-[0.95rem] text-soft">Estimated max</dt>
              <dd className="font-display text-2xl leading-tight font-bold">{kgText(best.e1rm_kg)}</dd>
              <dd className="text-sm text-soft">for one rep</dd>
            </div>
          )}
          <div>
            <dt className="text-[0.95rem] text-soft">Sessions</dt>
            <dd className="font-display text-2xl leading-tight font-bold">{points.length}</dd>
          </div>
        </dl>
      </Card>

      {metric && (
        <Card title="Over time">
          {metrics.length > 1 && <Choice label="Measure" value={metric.id} onChange={setMetricId} options={metrics.map((x) => [x.id, x.label])} />}
          <div className="mt-3"><LineChart key={metric.id} name={`${exercise.name}, ${metric.label.toLowerCase()} per session`} points={series} format={metric.format} axis={metric.axis} /></div>
          {series.length === 1 && <p className="mt-2 text-[0.95rem] text-soft">One session so far. The next one draws the line.</p>}
          {metric.id === 'e1rm' && <p className="mt-2 text-sm text-soft">Estimated one-rep max: the most you could probably lift once, worked out from your best set of up to 12 reps. It lets you compare a heavy set of 5 with a lighter set of 10.</p>}
          {metric.id === 'reps' && <p className="mt-2 text-sm text-soft">All working reps of a session.</p>}
        </Card>
      )}

      <Card title="Sessions">
        <ul className="divide-y divide-line">
          {history.slice(0, all ? undefined : 8).map((p) => (
            <li key={p.session_id}>
              <Link to={`/sessions/${p.session_id}`} className="flex min-h-13 items-center gap-3 py-1.5">
                <span className="flex-1">
                  <span className="block font-semibold">{shortDay(p.date, years)}</span>
                  <span className="block text-sm text-soft">{countText(p.sets, 'set')}</span>
                </span>
                {metric && p[metric.key] != null && <span className="font-display text-[1.05rem] font-semibold">{metric.format(p[metric.key])}</span>}
                <NextIcon className="size-5 text-soft" />
              </Link>
            </li>
          ))}
        </ul>
        {!all && history.length > 8 && <button type="button" onClick={() => setAll(true)} className="min-h-11 w-full font-semibold text-ink">Show all {history.length}</button>}
      </Card>
      {info && <ExerciseInfo exercise={exercise} onClose={() => setInfo(false)} />}
    </div>
  )
}
