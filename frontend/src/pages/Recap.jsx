import { useEffect } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import Animal from '../components/Animal'
import { BackIcon, MedalIcon, NextIcon, PawIcon } from '../components/icons'
import { PawBadge } from '../components/Paws'
import { Card, ErrorNote, IconButton, PageHeader, Skeleton } from '../components/ui'
import { moodLabel } from '../lib/animals'
import { api, query } from '../lib/api'
import { localDate } from '../lib/dates'
import { useLoad } from '../lib/hooks'
import { monthOf, monthTitle, saveSeen } from '../lib/recap'
import { countText, formatChange, kcalText, kgText, minutesText, shortDay } from '../lib/stats'

const TOP = 5

/** One month on one page: how often, how it felt, and what got better. */
export default function Recap() {
  const { month } = useParams()
  const navigate = useNavigate()
  const { key, state } = useLocation()
  const today = localDate()
  const { data, error, reload } = useLoad(async () => ({ month, recap: await api.get(`/stats/recap?${query({ today, month })}`) }), [month, today])
  const recap = data?.month === month ? data.recap : null
  useEffect(() => {
    if (month === monthOf(today, -1)) saveSeen(month)
  }, [month, today])

  // Going through the months does not add steps to the way back.
  const go = (by) => navigate(`/recap/${monthOf(`${month}-01`, by)}`, { replace: true, state })
  const back = key === 'default' ? undefined : () => navigate(-1)

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={/^\d{4}-\d{2}$/.test(month) ? monthTitle(month, { month: 'long', year: 'numeric' }) : 'Recap'} back="/" onBack={back}>
        <IconButton label="Previous month" onClick={() => go(-1)}><BackIcon /></IconButton>
        <IconButton label="Next month" disabled={month >= monthOf(today)} onClick={() => go(1)}><NextIcon /></IconButton>
      </PageHeader>
      <ErrorNote onRetry={reload}>{error}</ErrorNote>
      {!recap && !error && <><Skeleton className="h-64 !rounded-3xl" /><Skeleton className="h-40 !rounded-2xl" /></>}
      {recap && (recap.totals.sessions ? <Story recap={recap} month={month} /> : <p className="panel p-5 text-soft">{recap.finished ? 'No sessions in this month.' : 'No sessions yet this month. The first one starts the story.'}</p>)}
    </div>
  )
}

function Story({ recap, month }) {
  const { totals, previous, moods, records, exercises, finished } = recap
  const last = monthTitle(monthOf(`${month}-01`, -1))
  const before = previous && (finished ? `in ${last}` : `on the same days of ${last}`)
  const [top] = moods
  const best = exercises.filter((e) => e.paws > 0).slice(0, TOP)
  const versus = (key, unit) => previous && previous[key] != null && formatChange(totals[key] - previous[key], unit, 0)
  const tiles = [
    ['Working sets', totals.sets, versus('sets')],
    ['Time trained', minutesText(totals.minutes)],
    totals.calories && ['Calories', `~${kcalText(totals.calories)}`, versus('calories', 'kcal')],
    ['Sessions', totals.sessions, versus('sessions')],
  ].filter(Boolean)

  return (
    <>
      <section className="overflow-hidden rounded-3xl bg-gradient-to-b from-main-pale to-card px-4 pt-6 pb-5 text-center shadow-[0_6px_18px_rgb(45_34_48/0.08)]">
        {top && <Animal mood={top.mood} className="mx-auto size-28 !rounded-3xl" />}
        <p className="mt-4 font-display text-[2.5rem] leading-none font-bold">{countText(totals.days, 'day')}</p>
        <p className="mt-1.5 text-[1.05rem]">{finished ? 'trained' : 'trained so far'}{top && <>, mostly <strong>{moodLabel(top.mood)}</strong></>}</p>
        {before && <p className="mt-1 text-[0.95rem] text-soft">{totals.days === previous.days ? `As many as ${before}` : `${Math.abs(totals.days - previous.days)} ${totals.days > previous.days ? 'more' : 'fewer'} than ${before}`}</p>}
        {moods.length > 1 && (
          <ul aria-label="How it felt" className="mt-5 flex justify-center gap-2">
            {moods.map((x) => (
              <li key={x.mood} className="w-12">
                <Animal mood={x.mood} still className="size-12" />
                <span className="mt-1 block font-display font-semibold tabular-nums"><span className="sr-only">{moodLabel(x.mood)}: </span>{x.days}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Card title="Paws" more={{ to: '/paws', label: 'All paws' }}>
        <p className="flex items-center gap-3">
          <span className="grid size-13 shrink-0 place-items-center rounded-2xl bg-main-pale text-main"><PawIcon className="size-7" /></span>
          <span>
            <span className="font-display text-4xl leading-none font-bold">{String(totals.paws).replace('-', '−')}</span>
            {before && <span className="block text-[0.95rem] text-soft">{String(previous.paws).replace('-', '−')} {before}</span>}
          </span>
        </p>
        {best.length > 0 && (
          <ul className="mt-3 divide-y divide-line border-t border-line">
            {best.map((e) => (
              <li key={e.exercise_id}>
                <Link to={`/progress/${e.exercise_id}`} className="flex min-h-12 items-center gap-3 py-1.5"><span className="min-w-0 flex-1 leading-snug">{e.name}</span><PawBadge paws={e.paws} /></Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {records.length > 0 && (
        <Card title={countText(records.length, 'record')}>
          <ul className="-mt-1 divide-y divide-line">
            {records.slice(0, TOP).map((r) => (
              <li key={r.exercise_id}>
                <Link to={`/progress/${r.exercise_id}`} className="flex min-h-15 items-center gap-3 py-2">
                  <MedalIcon className="size-5 text-[#8a6410]" />
                  <span className="min-w-0 flex-1">
                    <span className="block leading-snug font-semibold">{r.name}</span>
                    <span className="block text-sm text-soft">{shortDay(r.date)}, est. max {formatChange(r.e1rm_kg - r.previous_e1rm_kg, 'kg')}</span>
                  </span>
                  <span className="shrink-0 font-display text-[1.1rem] font-bold">{kgText(r.weight_kg, 2)} × {r.reps}</span>
                </Link>
              </li>
            ))}
          </ul>
          {records.length > TOP && <p className="mt-1 text-[0.95rem] text-soft">And {records.length - TOP} more. These are the biggest steps.</p>}
        </Card>
      )}

      <Card title="In numbers">
        <dl className="grid grid-cols-2 gap-4">
          {tiles.map(([label, value, change]) => (
            <div key={label}>
              <dt className="text-[0.95rem] text-soft">{label}</dt>
              <dd className="font-display text-2xl leading-tight font-bold">{value}</dd>
              {change && <dd className="text-[0.95rem] font-semibold">{change}</dd>}
            </div>
          ))}
        </dl>
        {before && <p className="mt-3 text-sm text-soft">Changes are against {finished ? last : `the same days of ${last}`}.</p>}
      </Card>
    </>
  )
}
