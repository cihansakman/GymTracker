import { useEffect, useRef, useState } from 'react'
import { api, query } from '../lib/api'
import { useAction, useDebounced } from '../lib/hooks'
import { TRACKING_TYPES } from '../lib/sets'
import { useGym } from '../state/gym'
import ExerciseInfo, { exerciseMeta } from './ExerciseInfo'
import { InfoIcon, PlusIcon, SearchIcon } from './icons'
import Plates from './Plates'
import { Button, ErrorNote, Field, Loading, Sheet, Spinner } from './ui'

const PAGE = 40
const EQUIPMENT = ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'kettlebell', 'band', 'other']

const chip = (on) =>
  `flex min-h-11 shrink-0 items-center gap-2 rounded-xl border-2 px-3 font-semibold ${on ? 'border-pine bg-pine-pale' : 'border-line bg-card'}`

/** `onAdd(exercise)` adds it to the session and rejects when that fails. */
export default function ExercisePicker({ session, onAdd, onClose }) {
  const { categories } = useGym()
  const [text, setText] = useState('')
  const [category, setCategory] = useState(session.categories.length === 1 ? session.categories[0].id : null)
  const [info, setInfo] = useState(null)
  const [creating, setCreating] = useState(false)
  const [adding, setAdding] = useState(null)
  const q = useDebounced(text.trim(), 220)

  const [list, setList] = useState({ items: [], total: null, error: null, loading: true })
  const ticket = useRef(0)

  const load = async (offset) => {
    const mine = ++ticket.current
    setList((l) => ({ ...l, error: null, loading: true }))
    try {
      const page = await api.get(`/exercises?${query({ q, category_id: category, limit: PAGE, offset })}`)
      if (mine !== ticket.current) return
      setList((l) => {
        const known = new Set(offset ? l.items.map((e) => e.id) : [])
        return {
          items: offset ? [...l.items, ...page.items.filter((e) => !known.has(e.id))] : page.items,
          next: offset + page.items.length,
          total: page.total,
          error: null,
          loading: false,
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
  }, [q, category])

  const add = useAction(async (exercise) => {
    setAdding(exercise.id)
    await onAdd(exercise)
  })

  const more = list.total !== null && list.next < list.total && list.items.length > 0
  const firstLoad = list.total === null && list.loading

  return (
    <Sheet title="Add exercise" full onClose={onClose}>
      <div className="sticky top-0 z-10 -mx-4 space-y-2.5 border-b border-line bg-oat px-4 pb-3">
        <label className="flex h-13 items-center gap-2.5 rounded-xl border-2 border-line bg-card px-3.5 focus-within:border-pine">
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
        <div role="group" aria-label="Category" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
          <button type="button" aria-pressed={category === null} onClick={() => setCategory(null)} className={chip(category === null)}>All</button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={category === c.id}
              ref={(el) => {
                // Bring the preselected chip into view once.
                if (el && category === c.id && !el.dataset.seen) {
                  el.dataset.seen = '1'
                  el.scrollIntoView({ inline: 'center', block: 'nearest' })
                }
              }}
              onClick={() => setCategory(c.id)}
              className={chip(category === c.id)}
            >
              <Plates categories={[c]} className="h-5 w-3" />
              {c.name}
            </button>
          ))}
        </div>
        <ErrorNote>{add.error && `Not added. ${add.error}`}</ErrorNote>
      </div>

      {firstLoad && <Loading label="Loading exercises" />}
      {list.total === 0 && !list.loading && !list.error && (
        <div className="space-y-3 pt-8 text-center">
          <p className="text-soft">Nothing matches{q && ` “${q}”`}{category !== null && ' in this category'}.</p>
          {category !== null && <Button tone="plain" className="w-full" onClick={() => setCategory(null)}>Search all categories</Button>}
        </div>
      )}

      <ul className={`divide-y divide-line ${list.loading ? 'opacity-60' : ''}`}>
        {list.items.map((e) => (
          <li key={e.id} className="flex items-center">
            <button type="button" disabled={add.busy} onClick={() => add.run(e)} className="flex min-h-15 min-w-0 flex-1 items-center gap-3 py-2 text-left active:bg-oat-deep">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-pine-pale text-pine">
                {add.busy && adding === e.id ? <Spinner className="size-5" /> : <PlusIcon className="size-5" />}
              </span>
              <span className="min-w-0">
                <span className="block leading-snug font-semibold">{e.name}</span>
                <span className="block text-sm text-soft">{exerciseMeta(e)}</span>
              </span>
            </button>
            <IconButtonInfo exercise={e} onClick={() => setInfo(e)} />
          </li>
        ))}
      </ul>

      <div className="space-y-3 py-4">
        <ErrorNote onRetry={() => load(list.failedAt || 0)}>{list.error}</ErrorNote>
        {more && !list.error && (
          <Button tone="plain" className="w-full" busy={list.loading} onClick={() => load(list.next)}>
            Show more ({list.total - list.next} left)
          </Button>
        )}
        {!firstLoad && (
          <button type="button" onClick={() => setCreating(true)} className="min-h-12 w-full rounded-xl font-semibold text-pine underline underline-offset-4">
            Create your own exercise
          </button>
        )}
      </div>

      {info && <ExerciseInfo exercise={info} onClose={() => setInfo(null)} />}
      {creating && (
        <CreateExercise initialName={text.trim()} initialCategory={category} categories={categories} onAdd={onAdd} onClose={() => setCreating(false)} />
      )}
    </Sheet>
  )
}

const IconButtonInfo = ({ exercise, onClick }) => (
  <button type="button" aria-label={`About ${exercise.name}`} onClick={onClick} className="-mr-2 grid size-12 shrink-0 place-items-center rounded-xl text-soft active:bg-oat-deep">
    <InfoIcon />
  </button>
)

function CreateExercise({ initialName, initialCategory, categories, onAdd, onClose }) {
  const [name, setName] = useState(initialName)
  const [category, setCategory] = useState(initialCategory)
  const [type, setType] = useState('weight_reps')
  const [equipment, setEquipment] = useState(null)
  const created = useRef(null)

  const save = useAction(async () => {
    // If only the second step failed, a retry must not create the exercise twice.
    created.current ??= await api.post('/exercises', { name: name.trim(), category_id: category, tracking_type: type, equipment })
    await onAdd(created.current)
  })
  const locked = save.busy || !!created.current

  return (
    <Sheet title="Your own exercise" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save.run()
        }}
        className="space-y-5"
      >
        <fieldset disabled={locked} className="space-y-5">
          <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" maxLength={120} />
          <div role="group" aria-label="How do you log it">
            <p className="mb-1.5 font-semibold">How do you log it?</p>
            <div className="grid grid-cols-2 gap-2">
              {TRACKING_TYPES.map((t) => (
                <button key={t.id} type="button" aria-pressed={type === t.id} onClick={() => setType(t.id)} className={`min-h-14 rounded-xl border-2 px-3 py-1.5 text-left ${type === t.id ? 'border-pine bg-pine-pale' : 'border-line bg-card'}`}>
                  <span className="block leading-tight font-semibold">{t.label}</span>
                  <span className="text-sm text-soft">{t.hint}</span>
                </button>
              ))}
            </div>
          </div>
          <div role="group" aria-label="Category">
            <p className="mb-1.5 font-semibold">Category <span className="font-normal text-soft">(optional)</span></p>
            <div className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => setCategory(category === c.id ? null : c.id)} className={chip(category === c.id)}>
                  <Plates categories={[c]} className="h-5 w-3" />
                  {c.name}
                </button>
              ))}
            </div>
          </div>
          <div role="group" aria-label="Equipment">
            <p className="mb-1.5 font-semibold">Equipment <span className="font-normal text-soft">(optional)</span></p>
            <div className="flex flex-wrap gap-2">
              {EQUIPMENT.map((e) => (
                <button key={e} type="button" aria-pressed={equipment === e} onClick={() => setEquipment(equipment === e ? null : e)} className={`${chip(equipment === e)} capitalize`}>{e}</button>
              ))}
            </div>
          </div>
        </fieldset>
        <div className="sheet-footer space-y-3">
          <ErrorNote>{save.error && `Not saved. ${save.error}`}</ErrorNote>
          <Button type="submit" className="w-full" busy={save.busy} disabled={!name.trim()}>{save.error ? 'Try again' : 'Create and add'}</Button>
        </div>
      </form>
    </Sheet>
  )
}
