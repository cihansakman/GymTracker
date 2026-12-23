import { Fragment, useEffect, useRef, useState } from 'react'
import { api, query } from '../lib/api'
import { useDebounced } from '../lib/hooks'
import { useFavorites } from '../state/favorites'
import { useGym } from '../state/gym'
import ExerciseInfo, { exerciseMeta } from './ExerciseInfo'
import { InfoIcon, SearchIcon, StarIcon } from './icons'
import Plates from './Plates'
import Star from './Star'
import { Button, ErrorNote, SkeletonCards, Spinner } from './ui'

const PAGE = 40
const FAVORITES = 'favorites'
const HINT_KEY = 'gymtracker.starHint'

export const chip = (on) =>
  `flex min-h-11 shrink-0 items-center gap-2 rounded-xl border-2 px-3 font-semibold ${on ? 'border-main bg-main-pale' : 'border-line bg-card'}`

/**
 * Search and browse the library, favourites first.
 * Rows stay where they were loaded while stars are toggled; a new search or filter sorts them again.
 * `lead(exercise, content)` wraps the main part of a row; without it a tap opens the instructions.
 */
export default function ExerciseBrowser({ initialCategory = null, hint = false, lead, note, children }) {
  const categories = useGym().categories || []
  const { changed } = useFavorites()
  const [text, setText] = useState('')
  const [picked, setPicked] = useState(undefined) // null | FAVORITES | category id, once chosen by hand
  const [info, setInfo] = useState(null)
  const [favoriteTotal, setFavoriteTotal] = useState(null)
  const [showHint] = useState(() => hint && !localStorage.getItem(HINT_KEY))
  const q = useDebounced(text.trim(), 220)
  // The preselected category is only for browsing: typing searches everything.
  const filter = picked !== undefined ? picked : q ? null : initialCategory

  const [list, setList] = useState({ items: [], total: null, error: null, loading: true })
  const ticket = useRef(0)
  const toggles = useRef(0)
  useEffect(() => {
    toggles.current++
  }, [changed])

  const load = async (offset) => {
    const mine = ++ticket.current
    if (!offset) toggles.current = 0
    // Stars toggled since the first page move rows on the server, so overlap by that many.
    const from = Math.max(0, offset - toggles.current)
    setList((l) => ({ ...l, error: null, loading: true }))
    try {
      const page = await api.get(`/exercises?${query({
        q, limit: PAGE, category_id: filter === FAVORITES ? null : filter, favorites: filter === FAVORITES || null,
        offset: from,
      })}`)
      if (mine !== ticket.current) return
      setList((l) => {
        const known = new Set(offset ? l.items.map((e) => e.id) : [])
        return {
          items: offset ? [...l.items, ...page.items.filter((e) => !known.has(e.id))] : page.items,
          next: from + page.items.length,
          total: page.total, error: null, loading: false,
        }
      })
    } catch (e) {
      if (mine === ticket.current) setList((l) => ({ ...l, error: e.message, loading: false, failedAt: offset }))
    }
  }
  useEffect(() => {
    load(0)
    return () => {
      ticket.current++
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, filter])

  useEffect(() => {
    api.get('/exercises?favorites=true&limit=1').then((r) => {
      setFavoriteTotal(r.total)
      if (showHint && r.total === 0) localStorage.setItem(HINT_KEY, '1')
    }, () => {}) // only used for hints
  }, [showHint])

  const { items } = list
  const firstLoad = list.total === null && list.loading
  const more = list.total !== null && list.next < list.total && items.length > 0
  // Headings follow the loaded order, not the stars, so nothing moves under a finger.
  const lastFavorite = items.findLastIndex((e) => e.is_favorite)
  const sectioned = filter !== FAVORITES && lastFavorite >= 0 && items.slice(0, lastFavorite + 1).every((e) => e.is_favorite)
  const heading = (i) => (!sectioned ? null : i === 0 ? 'Favourites' : i === lastFavorite + 1 ? (q ? 'Other matches' : 'All exercises') : null)
  const categoryName = categories.find((c) => c.id === filter)?.name
  const hiddenFavorites = categoryName && !q && !list.loading && favoriteTotal > 0 && !items.some((e) => e.is_favorite)

  const chooser = (id, label, icon) => (
    <button
      key={label}
      type="button"
      aria-pressed={filter === id}
      ref={(el) => {
        // Bring a preselected chip into view once.
        if (el && id !== null && id === initialCategory && !el.dataset.seen) {
          el.dataset.seen = '1'
          el.parentElement.scrollLeft = el.offsetLeft - 80
        }
      }}
      onClick={() => setPicked(filter === id ? null : id)}
      className={chip(filter === id)}
    >
      {icon}{label}
    </button>
  )

  return (
    <>
      <div className="sticky top-0 z-10 -mx-4 space-y-2.5 border-b border-line bg-oat px-4 pt-1 pb-3">
        <label className="flex h-13 items-center gap-2.5 rounded-xl border-2 border-line bg-card px-3.5 focus-within:border-soft">
          <SearchIcon className="size-5 text-soft" />
          <input
            type="search"
            aria-label="Search exercises"
            placeholder="Search, for example bench press"
            autoComplete="off"
            autoCorrect="off"
            enterKeyHint="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && e.target.blur()}
            className="min-w-0 flex-1 bg-transparent text-[1.0625rem] outline-none placeholder:text-soft/70"
          />
          {list.loading && !firstLoad && <Spinner className="size-5 text-soft" />}
        </label>
        <div role="group" aria-label="Filter" className="no-scrollbar relative -mx-4 flex gap-2 overflow-x-auto px-4">
          {chooser(FAVORITES, 'Favourites', <StarIcon filled className="size-5" />)}
          {chooser(null, 'All')}
          {categories.map((c) => chooser(c.id, c.name, <Plates categories={[c]} className="h-5 w-3" />))}
        </div>
        {note}
      </div>

      {showHint && favoriteTotal === 0 && (
        <p className="mt-3 flex items-center gap-2.5 rounded-xl bg-butter-pale px-3 py-2.5 text-[0.95rem]"><StarIcon filled className="size-5" />Tap a star to keep that exercise at the top of this list.</p>
      )}
      {hiddenFavorites && (
        <button type="button" onClick={() => setPicked(FAVORITES)} className="mt-1 min-h-11 text-left text-[0.95rem] text-soft">
          No favourites in {categoryName}. <span className="font-semibold text-ink underline underline-offset-4">Show favourites</span>
        </button>
      )}

      {firstLoad && <SkeletonCards label="Loading exercises" heights={Array(7).fill('h-12')} className="space-y-3 pt-4" />}
      {list.total === 0 && !list.loading && !list.error && (
        <div className="space-y-3 pt-8 text-center">
          <p className="text-soft">
            {filter === FAVORITES && !q ? 'No favourites yet. Star the exercises you do often and they will wait for you here.' : `Nothing matches${q && ` “${q}”`}${filter === FAVORITES ? ' in your favourites' : categoryName ? ` in ${categoryName}` : ''}.`}
          </p>
          {filter !== null && <Button tone="plain" className="w-full" onClick={() => setPicked(null)}>{q ? 'Search all exercises' : 'Browse all exercises'}</Button>}
        </div>
      )}

      <ul className={list.loading && !firstLoad ? 'opacity-60' : ''}>
        {items.map((e, i) => {
          const title = heading(i)
          const content = (
            <span className="min-w-0">
              <span className="block leading-snug font-semibold">{e.name}</span>
              <span className="block text-sm text-soft">{exerciseMeta(e)}</span>
            </span>
          )
          return (
            <Fragment key={e.id}>
              {title && <li className="pt-4 pb-1"><h3 className="text-[1.05rem]">{title}</h3></li>}
              <li className="flex items-center border-b border-line">
                {lead ? lead(e, content) : (
                  <button type="button" onClick={() => setInfo(e)} className="flex min-h-15 min-w-0 flex-1 items-center py-2 text-left active:bg-oat-deep">{content}</button>
                )}
                {lead && (
                  <button type="button" aria-label={`About ${e.name}`} onClick={() => setInfo(e)} className="grid size-12 shrink-0 place-items-center rounded-xl text-soft active:bg-oat-deep"><InfoIcon /></button>
                )}
                <Star exercise={e} className="-mr-2" />
              </li>
            </Fragment>
          )
        })}
      </ul>

      <div className="space-y-3 py-4">
        <ErrorNote onRetry={() => load(list.failedAt || 0)}>{list.error}</ErrorNote>
        {more && !list.error && (
          <Button tone="plain" className="w-full" busy={list.loading} onClick={() => load(list.next)}>Show more ({list.total - list.next} left)</Button>
        )}
        {!firstLoad && children?.({ text: text.trim(), category: typeof filter === 'number' ? filter : null })}
      </div>
      {info && <ExerciseInfo exercise={info} onClose={() => setInfo(null)} />}
    </>
  )
}
