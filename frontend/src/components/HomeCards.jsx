import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { formatClock, localDate } from '../lib/dates'
import { useAction, useNow } from '../lib/hooks'
import { hidePawsIntro, showPawsIntro } from '../lib/paws'
import { PHASES } from '../lib/phases'
import { monthOf, monthTitle, readSeen, recapDue, saveSeen } from '../lib/recap'
import { agoText, compact, countText, formatChange, kcalText, kgText, minutesText, shortDay } from '../lib/stats'
import { closeTip, openTips, readClosed, saveClosed } from '../lib/tips'
import { useAuth } from '../state/auth'
import Animal, { PhaseIcon } from './Animal'
import { BarChart } from './charts'
import { CalendarIcon, CheckIcon, CloseIcon, FlatIcon, MedalIcon, NextIcon, PawIcon, TapeIcon, TrendIcon } from './icons'
import { pawText } from './Paws'
import { Card, Choice, ErrorNote, IconButton } from './ui'
import WeekStamps from './WeekStamps'

export function ContinueBanner({ session, onExpired }) {
  const now = useNow()
  const expired = now >= new Date(session.auto_end_at).getTime()
  useEffect(() => {
    if (expired) onExpired()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expired])
  return (
    <Link to={`/sessions/${session.id}`} className="key flex items-center gap-3 rounded-2xl border border-[#d9b14c] bg-butter-pale p-2.5 [--edge:#d9b14c]">
      <Animal mood={session.mood} className="size-13" />
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg leading-tight font-bold">Session running</span>
        <span className="block truncate text-[0.95rem]">{session.categories.map((c) => c.name).join(', ')}</span>
      </span>
      <span className="pr-1 font-display text-xl font-bold tabular-nums">{formatClock((now - new Date(session.started_at)) / 1000)}</span>
    </Link>
  )
}

const INSIGHT_ICONS = { measure_due: TapeIcon, weight_stable: FlatIcon, wrong_way: TrendIcon, plateau: FlatIcon, neglected: CalendarIcon, inactive: CalendarIcon, goal_met: CheckIcon, record: MedalIcon }
const INSIGHT_TONES = { warning: 'bg-rust-pale text-rust-deep', nudge: 'bg-butter-pale text-ink', praise: 'bg-butter text-ink' }

const insightTarget = (link, active) =>
  ({
    start: active ? [`/sessions/${active.id}`, 'Continue session'] : ['/start', 'Start a session'],
    body: ['/body', 'Open body'],
    exercise: [`/progress/${link.exercise_id}`, 'See progress'],
  })[link.to]

export function Insights({ insights: found, active }) {
  const [all, setAll] = useState(false)
  const [closed, setClosed] = useState(readClosed)
  const today = localDate()
  const insights = openTips(found, closed, today)
  const close = (tip) => {
    const next = closeTip(closed, tip, today)
    setClosed(next)
    saveClosed(next)
  }
  if (!insights.length) return null
  return (
    <section aria-label="Tips and highlights">
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))]">
        {insights.map((item, i) => {
          const Icon = INSIGHT_ICONS[item.kind] || CalendarIcon
          const target = item.link && insightTarget(item.link, active)
          return (
            <li key={`${item.kind}-${item.title}`} className={`gap-3 panel p-3 pb-1.5 md:last:odd:col-span-2 xl:last:odd:col-span-1 ${i > 1 && !all ? 'hidden md:flex' : 'flex'}`}>
              <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${INSIGHT_TONES[item.tone]}`}><Icon /></span>
              <div className="flex min-w-0 flex-1 flex-col pb-1.5">
                <h3 className="text-[1.05rem] leading-snug">{item.title}</h3>
                <p className="mt-0.5 text-[0.95rem] leading-snug text-soft">{item.text}</p>
                {target && (
                  <Link to={target[0]} className="mt-auto -mb-1.5 flex min-h-11 items-center gap-0.5 self-start font-semibold text-ink">{target[1]}<NextIcon className="size-4" /></Link>
                )}
              </div>
              <IconButton label={`Dismiss: ${item.title}`} className="-mt-1.5 -mr-1.5 text-soft" onClick={() => close(item)}><CloseIcon className="size-5" /></IconButton>
            </li>
          )
        })}
      </ul>
      {insights.length > 2 && !all && (
        <button type="button" onClick={() => setAll(true)} className="min-h-11 w-full font-semibold text-ink md:hidden">Show {insights.length - 2} more</button>
      )}
    </section>
  )
}

/** This week against the weekly goal. */
export function GoalCard({ week, streak, empty }) {
  const left = week.goal - week.days_trained
  return (
    <Card title="This week" more={{ to: '/profile', label: 'Edit goal' }}>
      <div className="flex items-end justify-between gap-4">
        <p>
          <span className="font-display text-4xl leading-none font-bold">{week.days_trained}</span>
          <span className="font-display text-xl font-semibold text-soft"> of {countText(week.goal, 'day')}</span>
        </p>
        {streak > 0 && <p className="rounded-lg bg-butter-pale px-2.5 py-1 text-[0.95rem] font-semibold">{countText(streak, 'week')} in a row</p>}
      </div>
      <WeekStamps trained={week.dates} showRest={!empty} />
      <p className="mt-3 text-[0.95rem] text-soft">
        {left > 0 ? (empty ? 'Each training day gets the animal of your mood.' : `${left} more to reach your goal by Sunday.`) : streak > 1 ? 'Goal met, streak alive.' : 'Goal met.'}
      </p>
    </Card>
  )
}

/** Paws of this month, next to the same days of last month. */
export function PawsCard({ month }) {
  return (
    <Card title="Paws" more={{ to: '/paws', label: 'How they work' }}>
      <div className="flex items-center gap-3">
        <span className="grid size-13 shrink-0 place-items-center rounded-2xl bg-main-pale text-main"><PawIcon className="size-7" /></span>
        <p>
          <span className="font-display text-4xl leading-none font-bold">{String(month.paws).replace('-', '−')}</span>
          <span className="font-display text-xl font-semibold text-soft"> this month</span>
          <span className="block text-[0.95rem] text-soft">{month.paws_previous ? `${pawText(month.paws_previous)} by this day last month` : 'About 1% stronger earns one paw.'}</span>
        </p>
      </div>
    </Card>
  )
}

/** Introduces paws once, until it was opened or closed. */
export function PawsIntro() {
  const [open, setOpen] = useState(showPawsIntro)
  if (!open) return null
  const close = () => {
    hidePawsIntro()
    setOpen(false)
  }
  return (
    <section className="flex items-start gap-3 rounded-2xl bg-main-pale p-3 pb-1.5">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-main text-white"><PawIcon /></span>
      <div className="min-w-0 flex-1">
        <h2 className="text-[1.05rem] leading-snug">New: earn paws for getting stronger</h2>
        <p className="mt-0.5 text-[0.95rem] leading-snug">Beat your own best and see it add up, month by month.</p>
        <Link to="/paws" className="flex min-h-11 items-center gap-0.5 self-start font-semibold">How paws work<NextIcon className="size-4" /></Link>
      </div>
      <IconButton label="Close" className="-mt-1.5 -mr-1.5" onClick={close}><CloseIcon className="size-5" /></IconButton>
    </section>
  )
}

/** In the first week of a month: the way to the recap of the last one. */
export function RecapCard({ sessions }) {
  const today = localDate()
  const [seen, setSeen] = useState(readSeen)
  const month = monthOf(today, -1)
  const days = new Set(sessions.filter((s) => s.date.startsWith(month)).map((s) => s.date)).size
  if (!days || !recapDue(today, seen)) return null
  const mood = sessions.findLast((s) => s.date.startsWith(month) && s.mood)?.mood
  const close = () => {
    saveSeen(month)
    setSeen(month)
  }
  return (
    <section className="flex items-start gap-3 rounded-2xl bg-main-pale p-3 pb-1.5">
      <Animal mood={mood ?? 'strong'} className="size-13" />
      <div className="min-w-0 flex-1">
        <h2 className="text-[1.05rem] leading-snug">Your {monthTitle(month)} is ready</h2>
        <p className="mt-0.5 text-[0.95rem] leading-snug">{countText(days, 'training day')}, your paws and your records on one page.</p>
        <Link to={`/recap/${month}`} className="flex min-h-11 items-center gap-0.5 self-start font-semibold">Open the recap<NextIcon className="size-4" /></Link>
      </div>
      <IconButton label="Close" className="-mt-1.5 -mr-1.5" onClick={close}><CloseIcon className="size-5" /></IconButton>
    </section>
  )
}

export function MonthCard({ month }) {
  const versus = (now, before, unit) => (before ? formatChange(now - before, unit, 0) : null)
  const tiles = [
    ['Sessions', month.sessions, versus(month.sessions, month.sessions_previous)],
    ['Working sets', month.sets],
    month.calories && ['Calories', `~${kcalText(month.calories)}`, versus(month.calories, month.calories_previous, 'kcal')],
    ['Time trained', minutesText(month.minutes)],
  ].filter(Boolean)
  return (
    <Card title={`${monthTitle(monthOf(localDate()))} so far`} more={month.sessions ? { to: `/recap/${monthOf(localDate())}`, label: 'Recap' } : undefined}>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
        {tiles.map(([label, value, change]) => (
          <div key={label}>
            <dt className="text-[0.95rem] text-soft">{label}</dt>
            <dd className="font-display text-2xl leading-tight font-bold">{value}</dd>
            {change && <dd className="text-[0.95rem] font-semibold">{change}</dd>}
          </div>
        ))}
      </dl>
      {month.sessions_previous > 0 && <p className="mt-3 text-sm text-soft">Changes are against the same days of last month.</p>}
    </Card>
  )
}

const WEEK_MEASURES = {
  calories: { label: 'Calories', name: 'Weekly calories', format: (v) => `~${kcalText(v)}` },
  sets: { label: 'Sets', name: 'Weekly sets', format: (v) => countText(v, 'set') },
  sessions: { label: 'Sessions', name: 'Weekly sessions', format: (v) => countText(v, 'session') },
  hours: { label: 'Time', name: 'Weekly time trained', format: (h) => minutesText(h * 60), axis: (h) => `${h} h` },
}

export function WeeksCard({ weeks }) {
  const measures = Object.keys(WEEK_MEASURES).filter((id) => id !== 'calories' || weeks.some((w) => w.calories))
  const [picked, setMeasure] = useState(null)
  const measure = picked ?? measures[0]
  const { name, format, axis = compact } = WEEK_MEASURES[measure]
  const points = weeks.map((w, i) => ({
    key: w.start,
    value: measure === 'hours' ? w.minutes / 60 : (w[measure] ?? 0),
    label: i === weeks.length - 1 ? 'this week so far' : `week of ${shortDay(w.start)}`,
    tick: i === weeks.length - 1 ? 'Now' : shortDay(w.start),
  }))
  return (
    <Card title="Last 8 weeks">
      <Choice label="Measure" value={measure} onChange={setMeasure} options={measures.map((id) => [id, WEEK_MEASURES[id].label])} />
      <div className="mt-3"><BarChart name={name} points={points} format={format} axis={axis} /></div>
      {measure === 'calories' && <p className="mt-2 text-sm text-soft">A rough estimate from your body weight, time in the gym and cardio.</p>}
    </Card>
  )
}

const MAIN_MUSCLES = ['chest', 'back', 'shoulders', 'arms', 'legs']

export function BalanceCard({ trained, categories }) {
  const missing = categories.filter((c) => MAIN_MUSCLES.includes(c.slug) && !trained.some((t) => t.category.id === c.id)).map((category) => ({ category, sets: 0 }))
  const rows = [...trained, ...missing]
  const most = Math.max(...rows.map((r) => r.sets), 1)
  return (
    <Card title="Muscle balance">
      <p className="-mt-2 mb-3 text-[0.95rem] text-soft">Working sets in the last 28 days</p>
      <ul className="space-y-2.5">
        {rows.map(({ category, sets }) => (
          <li key={category.id} className="grid grid-cols-[6rem_1fr] items-center gap-2 text-[0.95rem]">
            <span>{category.name}</span>
            <span className="flex items-center gap-2">
              {sets > 0 && <span className="h-5 rounded-r-[4px] shadow-[inset_0_0_0_1px_rgb(45_34_48/0.22)]" style={{ width: `${(sets / most) * 85}%`, background: category.color_hex }} />}
              <span className="font-display font-semibold tabular-nums">{sets}</span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

export function RecordsCard({ records }) {
  const today = localDate()
  return (
    <Card title="Recent records" more={{ to: '/progress', label: 'Progress' }}>
      {records.length > 5 && <p className="mb-1 text-[0.95rem] text-soft">{records.length} in the last 30 days, latest first</p>}
      {!records.length && <p className="text-soft">None in the last 30 days. Beat an earlier session on any lift and it shows up here.</p>}
      {/* About five and a half rows, so the cut one shows that there is more. */}
      <ul className={`divide-y divide-line ${records.length > 5 ? '-mr-2 max-h-88 overflow-y-auto pr-2' : ''}`}>
        {records.map((r) => (
          <li key={`${r.exercise_id}-${r.date}`}>
            <Link to={`/progress/${r.exercise_id}`} className="flex min-h-15 items-center gap-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block leading-snug font-semibold">{r.name}</span>
                <span className="block text-sm text-soft">{agoText(r.date, today)}, est. max {formatChange(r.e1rm_kg - r.previous_e1rm_kg, 'kg')}</span>
              </span>
              <span className="shrink-0 font-display text-[1.1rem] font-bold">{kgText(r.weight_kg, 2)} × {r.reps}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}

export function WeightCard({ body }) {
  const { user } = useAuth()
  const toTarget = body && user.target_weight_kg != null ? user.target_weight_kg - body.weight_kg : null
  return (
    <Card title="Body weight" more={{ to: '/body', label: body ? 'Body' : 'Add' }}>
      {!body ? <p className="text-soft">Log your weight now and then to see where your phase is taking you.</p> : (
        <>
          <p className="flex flex-wrap items-baseline gap-x-2.5">
            <span className="font-display text-3xl font-bold">{kgText(body.weight_kg, 2)}</span>
            {body.change_kg != null && <span className="font-semibold">{formatChange(body.change_kg, 'kg')} in {countText(body.change_days, 'day')}</span>}
          </p>
          <p className="mt-1 text-[0.95rem] text-soft">
            Measured {agoText(body.date, localDate())}{toTarget !== null && (Math.abs(toTarget) < 0.05 ? ', right on target' : `, ${kgText(Math.abs(toTarget))} ${toTarget > 0 ? 'below' : 'above'} your target`)}
          </p>
        </>
      )}
    </Card>
  )
}

export function PhasePrompt() {
  const { updateUser } = useAuth()
  const save = useAction(async (phase) => updateUser(await api.patch('/auth/me', { phase, phase_started_on: localDate() })))
  return (
    <Card title="What are you working towards?">
      <div className="grid grid-cols-3 gap-2.5">
        {Object.entries(PHASES).map(([id, p]) => (
          <button key={id} type="button" disabled={save.busy} onClick={() => save.run(id)} className="key flex flex-col items-center gap-1.5 rounded-2xl border border-line bg-card p-2.5 font-display text-[1.05rem] font-semibold">
            <PhaseIcon phase={id} className="size-14" />{p.label}
          </button>
        ))}
      </div>
      <p className="mt-3 text-[0.95rem] text-soft">Sets your current phase, starting today. You can change it in your profile.</p>
      <div className="mt-2"><ErrorNote>{save.error && `Not saved. ${save.error}`}</ErrorNote></div>
    </Card>
  )
}

/** Replaces the statistics until there is a first session. */
export function Welcome({ hasBody, active }) {
  const steps = [
    { done: false, title: 'Log your first session', text: 'Pick a mood, pick what you train, add sets as you go.', to: active ? `/sessions/${active.id}` : '/start' },
    { done: hasBody, title: 'Take your measurements', text: 'Your weight is enough to begin with.', to: '/body' },
    { done: false, title: 'Star your favourite exercises', text: 'They will be first in the list when you train.', to: '/favourites' },
  ]
  return (
    <Card>
      <div className="flex items-center gap-4">
        <Animal mood="energetic" className="size-20" />
        <div>
          <h2 className="text-2xl leading-tight">Welcome in</h2>
          <p className="mt-1 text-soft">Your charts, records and streak grow here from the first session on.</p>
        </div>
      </div>
      <ul className="mt-4 divide-y divide-line border-t border-line">
        {steps.map((s) => (
          <li key={s.title}>
            <Link to={s.to} className="flex min-h-16 items-center gap-3 py-2.5">
              <span className={`grid size-7 shrink-0 place-items-center rounded-lg ${s.done ? 'bg-butter' : 'border-2 border-line'}`}>{s.done && <CheckIcon className="size-4" />}</span>
              <span className="flex-1">
                <span className="block font-semibold">{s.title}</span>
                <span className="block text-[0.95rem] text-soft">{s.done ? 'Done' : s.text}</span>
              </span>
              <NextIcon className="size-5 text-soft" />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}
