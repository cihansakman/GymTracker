import { useState } from 'react'
import { m } from 'framer-motion'
import { api } from '../lib/api'
import { localDate } from '../lib/dates'
import { useAction, useLoad } from '../lib/hooks'
import { agoText, bestText } from '../lib/stats'
import { useGym } from '../state/gym'
import { chip } from './ExerciseBrowser'
import { exerciseMeta } from './ExerciseInfo'
import { PlusIcon, SearchIcon, StarIcon } from './icons'
import { Choice, ErrorNote, Spinner } from './ui'

const without = (list, ...others) => list.filter((e) => !others.some((o) => o.some((x) => x.id === e.id)))
const names = (categories) => categories.map((c) => c.name).join(', ').replace(/, ([^,]*)$/, ' and $1')

/** Favourites and recently logged exercises, those of today's categories first, plus common ones when asked. */
function useSuggestions(session, withCommon) {
  const today = session.categories.map((c) => c.id)
  return useLoad(async () => {
    // Shortcuts only: when a list fails, the search still works.
    const items = (path) => api.get(path).then((r) => r.items, () => [])
    const [favorites, logged, ...common] = await Promise.all([
      items('/exercises?favorites=true&limit=30'),
      api.get('/stats/exercises').catch(() => []),
      ...(withCommon ? today.slice(0, 3).map((id) => items(`/exercises?category_id=${id}&limit=12`)) : []),
    ])
    const fits = (e) => Number(today.includes(e.category_id))
    const sort = (list) => list.sort((a, b) => fits(b) - fits(a))
    // One from each category in turn.
    const mixed = common.flatMap((list, c) => list.map((e, i) => [i * 3 + c, e])).sort((a, b) => a[0] - b[0]).map(([, e]) => e)
    return {
      favorites: sort(favorites),
      recent: sort(logged.map((l) => l.exercise)),
      common: mixed.filter((e, i) => mixed.findIndex((x) => x.id === e.id) === i),
      logged: new Map(logged.map((l) => [l.exercise.id, l])),
    }
  }, [])
}

function useAdd(onAdd) {
  const [adding, setAdding] = useState(null)
  const { run, busy, error } = useAction(async (exercise) => {
    setAdding(exercise.id)
    await onAdd(exercise)
  })
  return { run, busy, error: error && `Not added. ${error}`, adding: busy ? adding : null }
}

/** One-tap chips under the exercises of a session. */
export default function QuickAdd({ session, onAdd }) {
  const { data } = useSuggestions(session, false)
  const add = useAdd(onAdd)
  const used = session.exercises.map((e) => e.exercise)
  const list = data ? without([...data.favorites, ...without(data.recent, data.favorites)], used).slice(0, 6) : []
  if (!list.length) return null
  return (
    <section aria-label="Quick add" className="space-y-2">
      <h2 className="text-[1.05rem]">Quick add</h2>
      <ul className="flex flex-wrap gap-2">
        {list.map((e) => (
          <li key={e.id} className="max-w-full">
            <button type="button" disabled={add.busy} aria-label={`Add ${e.name}`} onClick={() => add.run(e)} className={`${chip(false)} max-w-full !gap-1.5 !border !px-2.5 text-[0.95rem] active:bg-oat-deep`}>
              {add.adding === e.id ? <Spinner className="size-4" /> : e.is_favorite ? <StarIcon filled className="size-4" /> : <PlusIcon className="size-4 text-soft" />}
              <span className="truncate">{e.name}</span>
            </button>
          </li>
        ))}
      </ul>
      <ErrorNote>{add.error}</ErrorNote>
    </section>
  )
}

/** A session without exercises: one big first step, then the user's own exercises in tabs. */
export function StartingPoint({ session, onAdd, onSearch }) {
  const { categories } = useGym()
  const { data } = useSuggestions(session, true)
  const [picked, setPicked] = useState(null)
  const add = useAdd(onAdd)
  const what = names(session.categories)
  const today = localDate()

  let first = null
  let groups = []
  if (data) {
    const { favorites, recent, common, logged } = data
    // The user's own first, then a basic barbell lift rather than whatever comes first by name.
    first = common.find((e) => e.is_favorite) ?? common.find((e) => logged.has(e.id)) ?? common.find((e) => /barbell/i.test(e.equipment)) ?? common[0] ?? favorites[0] ?? recent[0]
    const list = (items) => without(items, first ? [first] : []).slice(0, 6)
    groups = [['today', 'Suggested', list(common)], ['favorites', 'Favourites', list(favorites)], ['recent', 'Recent', list(recent)]].filter(([, , items]) => items.length)
  }
  const open = groups.find(([id]) => id === picked) ?? groups[0]

  return (
    <div className="space-y-4">
      <section className="overflow-hidden rounded-3xl border border-line bg-gradient-to-b from-main-pale to-card px-4 pt-6 pb-4 shadow-[0_6px_18px_rgb(45_34_48/0.08)]">
        <Barbell categories={session.categories} />
        <h2 className="mt-5 text-center text-[1.75rem] leading-[1.1]">{session.categories.length === 1 ? `${what} day` : what}</h2>
        <p className="mt-1 text-center text-soft">{session.ended_at ? 'What did you do first?' : 'The bar is loaded. Begin with:'}</p>
        {!data && <div role="status" aria-label="Loading suggestions" className="mt-4 h-19 animate-pulse rounded-2xl bg-ink/8 motion-reduce:animate-none" />}
        {first && (
          <button type="button" disabled={add.busy} aria-label={`Add ${first.name}`} onClick={() => add.run(first)} className="key mt-4 flex min-h-19 w-full items-center gap-3 rounded-2xl bg-main py-3 pr-3 pl-4 text-left text-white [--edge:var(--color-main-deep)]">
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 font-display text-xl leading-tight font-bold">{first.name}</span>
              <span className="block truncate text-[0.95rem]">{logged(data, first) ? `Your best: ${bestText(logged(data, first).best)}` : exerciseMeta(first)}</span>
            </span>
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-main">{add.adding === first.id ? <Spinner className="size-5" /> : <PlusIcon />}</span>
          </button>
        )}
        <button type="button" onClick={onSearch} className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-line bg-card font-semibold active:bg-oat-deep">
          <SearchIcon className="size-5" />Pick another exercise
        </button>
      </section>
      <ErrorNote>{add.error}</ErrorNote>
      {open && (
        <section aria-label="Suggestions" className="space-y-3">
          {groups.length > 1 ? <Choice label="Suggestions" value={open[0]} onChange={setPicked} options={groups} /> : <h3 className="text-[1.05rem]">{open[1]}</h3>}
          <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-card shadow-[0_1px_2px_rgb(45_34_48/0.1)]">
            {open[2].map((e) => <Suggestion key={e.id} exercise={e} color={categories?.find((c) => c.id === e.category_id)?.color_hex} log={logged(data, e)} today={today} add={add} />)}
          </ul>
        </section>
      )}
    </div>
  )
}

const logged = (data, exercise) => data.logged.get(exercise.id)

/** A bar loaded with one pair of plates per category, the plates sliding on from both ends. */
function Barbell({ categories }) {
  const plates = categories.slice(0, 4)
  const side = (from) => (
    <span className={`flex items-center gap-1 ${from < 0 ? 'flex-row-reverse' : ''}`}>
      {plates.map((c, i) => (
        <m.span
          key={c.id}
          initial={{ x: from * 50, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ delay: 0.06 * i, duration: 0.24, ease: 'easeOut' }}
          className="w-4 rounded-md shadow-[inset_0_0_0_1.5px_rgb(45_34_48/0.22)]"
          style={{ height: 72 - i * 11, background: c.color_hex }}
        />
      ))}
      <span className="h-5 w-1.5 rounded-sm bg-[#8d8578]" />
    </span>
  )
  return (
    <div aria-hidden className="relative mx-auto flex h-18 max-w-72 items-center justify-between px-5">
      <span className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-[#b9b2a6]" />
      <span className="absolute inset-x-[35%] top-1/2 h-2 -translate-y-1/2 bg-[repeating-linear-gradient(60deg,#8d8578_0_2px,#b9b2a6_2px_5px)]" />
      {side(-1)}
      {side(1)}
    </div>
  )
}

function Suggestion({ exercise, color, log, today, add }) {
  return (
    <li>
      <button type="button" disabled={add.busy} aria-label={`Add ${exercise.name}`} onClick={() => add.run(exercise)} className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left active:bg-oat-deep">
        <span aria-hidden className="h-9 w-2 shrink-0 rounded-[3px]" style={{ background: color }} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 leading-snug font-semibold">{exercise.name}</span>
          <span className="block truncate text-sm text-soft">{exerciseMeta(exercise)}</span>
        </span>
        {log && (
          <span className="shrink-0 text-right">
            <span className="block font-display font-semibold tabular-nums">{bestText(log.best)}</span>
            <span className="block text-sm text-soft">best, last {agoText(log.last_date, today)}</span>
          </span>
        )}
        {add.adding === exercise.id ? <Spinner className="size-5" /> : <PlusIcon className="size-5 text-soft" />}
      </button>
    </li>
  )
}
