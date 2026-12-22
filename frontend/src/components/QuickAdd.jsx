import { useState } from 'react'
import { api } from '../lib/api'
import { localDate } from '../lib/dates'
import { useAction, useLoad } from '../lib/hooks'
import { agoText, bestText } from '../lib/stats'
import { chip } from './ExerciseBrowser'
import { exerciseMeta } from './ExerciseInfo'
import { PlusIcon, SearchIcon, StarIcon } from './icons'
import { ErrorNote, SkeletonCards, Spinner } from './ui'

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

/** A session without exercises: search on top, then what this user is most likely to do first. */
export function StartingPoint({ session, onAdd, onSearch }) {
  const { data } = useSuggestions(session, true)
  const add = useAdd(onAdd)
  const what = names(session.categories)
  const today = localDate()

  let groups = []
  if (data) {
    const favorites = data.favorites.slice(0, 4)
    const recent = without(data.recent, favorites).slice(0, 4)
    const common = without(data.common, favorites, recent).slice(0, favorites.length + recent.length ? 4 : 7)
    groups = [['Favourites', favorites], ['Recent', recent], [`Common for ${what.toLowerCase()}`, common]].filter(([, list]) => list.length)
  }

  return (
    <div className="space-y-5 pt-1">
      <h2 className="text-[1.75rem] leading-[1.1]">{session.categories.length === 1 ? `${what} day` : what}. What comes first?</h2>
      <button type="button" onClick={onSearch} className="flex h-14 w-full items-center gap-3 rounded-2xl bg-card px-4 text-left text-[1.0625rem] text-soft shadow-[0_1px_2px_rgb(45_34_48/0.1),0_6px_18px_rgb(45_34_48/0.08)] active:bg-oat-deep">
        <SearchIcon className="size-5 text-ink" />Search all exercises
      </button>
      <ErrorNote>{add.error}</ErrorNote>
      {!data && <SkeletonCards label="Loading suggestions" heights={['h-64']} />}
      {groups.map(([title, list]) => (
        <section key={title}>
          <h3 className="mb-2 text-[1.05rem]">{title}</h3>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-card shadow-[0_1px_2px_rgb(45_34_48/0.1)]">
            {list.map((e) => <Suggestion key={e.id} exercise={e} log={data.logged.get(e.id)} today={today} add={add} />)}
          </ul>
        </section>
      ))}
    </div>
  )
}

function Suggestion({ exercise, log, today, add }) {
  return (
    <li>
      <button type="button" disabled={add.busy} aria-label={`Add ${exercise.name}`} onClick={() => add.run(exercise)} className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left active:bg-oat-deep">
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
