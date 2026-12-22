import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Animal from '../components/Animal'
import EndSummary from '../components/EndSummary'
import ExerciseCard from '../components/ExerciseCard'
import ExercisePicker from '../components/ExercisePicker'
import { PencilIcon, PlusIcon } from '../components/icons'
import { CategoryPicker, MoodPicker } from '../components/Pickers'
import { CategoryTags } from '../components/Plates'
import { Button, ConfirmSheet, ErrorNote, Loading, PageHeader, Sheet } from '../components/ui'
import { moodLabel } from '../lib/animals'
import { api } from '../lib/api'
import { formatClock, formatDay, formatLength, formatTime, wasAutoEnded } from '../lib/dates'
import { useAction, useNow, useOnVisible } from '../lib/hooks'
import { sameSet } from '../lib/sets'
import { useGym } from '../state/gym'

export default function Session() {
  const { id } = useParams()
  const { syncActive } = useGym()
  const [session, setSession] = useState(null)
  const [error, setError] = useState(null)
  const current = useRef(null)
  const version = useRef(0)

  // Every change goes through here, so the app's idea of the open session stays right.
  const apply = useCallback((next) => {
    version.current++
    current.current = typeof next === 'function' ? next(current.current) : next
    setSession(current.current)
    syncActive(current.current)
  }, [syncActive])

  const load = useCallback(async () => {
    setError(null)
    const seen = version.current
    try {
      const fresh = await api.get(`/sessions/${id}`)
      // Drop an answer that is older than a change made while we waited.
      if (seen === version.current) apply(fresh)
    } catch (e) {
      setError(e)
    }
  }, [id, apply])

  useEffect(() => {
    load()
  }, [load])
  useOnVisible(load)

  if (!session) {
    return (
      <main className="page pt-safe">
        <PageHeader title="Session" back="/" />
        {!error ? <Loading label="Loading session" /> : error.status === 404 ? (
          <p className="text-soft">This session does not exist any more.</p>
        ) : <ErrorNote onRetry={load}>{error.message}</ErrorNote>}
      </main>
    )
  }
  return <SessionView session={session} apply={apply} reload={load} loadError={error} />
}

function SessionView({ session, apply, reload, loadError }) {
  const { categories, syncActive } = useGym()
  const navigate = useNavigate()
  const live = !session.ended_at
  const base = `/sessions/${session.id}`
  const [openId, setOpenId] = useState(session.exercises.at(-1)?.id ?? null)
  const [sheet, setSheet] = useState(null) // add | edit | end | delete | done
  const [timedOut, setTimedOut] = useState(false)
  const lastCard = useRef(null)
  const scrollToNew = useRef(false)

  // Notice the automatic end while the page is open.
  const prevLive = useRef(live)
  useEffect(() => {
    if (prevLive.current && !live && wasAutoEnded(session)) {
      setTimedOut(true)
      setSheet((s) => (s === 'done' ? s : null))
      window.scrollTo({ top: 0 })
    }
    prevLive.current = live
  }, [live, session])

  const patchItem = (itemId, change) =>
    apply((s) => ({ ...s, exercises: s.exercises.map((e) => (e.id === itemId ? { ...e, sets: change(e.sets) } : e)) }))

  // Exercises whose last save got no answer: it may have been stored, so look before sending again.
  const unsure = useRef(new Map())
  const addSet = async (item, payload) => {
    const knownIds = unsure.current.get(item.id)
    if (knownIds) {
      const fresh = await api.get(base)
      apply(fresh)
      unsure.current.delete(item.id)
      const stored = fresh.exercises.find((e) => e.id === item.id)?.sets.filter((s) => !knownIds.has(s.id)).at(-1)
      if (stored && sameSet(stored, payload)) return stored
    }
    try {
      const saved = await api.post(`${base}/exercises/${item.id}/sets`, payload)
      patchItem(item.id, (sets) => withItem(sets, saved))
      return saved
    } catch (e) {
      if (e.uncertain) unsure.current.set(item.id, new Set(item.sets.map((s) => s.id)))
      throw e
    }
  }
  const updateSet = async (item, set, payload) => {
    const saved = await api.put(`${base}/exercises/${item.id}/sets/${set.id}`, payload)
    patchItem(item.id, (sets) => sets.map((s) => (s.id === saved.id ? saved : s)))
  }
  const deleteSet = async (item, set) => {
    await ignoreMissing(api.del(`${base}/exercises/${item.id}/sets/${set.id}`))
    patchItem(item.id, (sets) => sets.filter((s) => s.id !== set.id).map((s, i) => ({ ...s, set_number: i + 1 })))
  }
  const removeExercise = async (item) => {
    await ignoreMissing(api.del(`${base}/exercises/${item.id}`))
    apply((s) => ({ ...s, exercises: s.exercises.filter((e) => e.id !== item.id).map((e, i) => ({ ...e, position: i + 1 })) }))
  }
  const addExercise = async (exercise) => {
    try {
      const item = await api.post(`${base}/exercises`, { exercise_id: exercise.id })
      apply((s) => ({ ...s, exercises: withItem(s.exercises, item) }))
      scrollToNew.current = true
      setOpenId(item.id)
      setSheet(null)
    } catch (e) {
      if (e.status === 409) reload()
      throw e
    }
  }
  useEffect(() => {
    if (!scrollToNew.current) return
    scrollToNew.current = false
    lastCard.current?.scrollIntoView({ block: 'center' })
  }, [session.exercises.length])

  const end = useAction(async () => {
    apply(await api.post(`${base}/end`))
    setSheet('done')
  })
  const del = useAction(async () => {
    await ignoreMissing(api.del(base))
    syncActive(session, true)
    navigate('/', { replace: true })
  })

  const setCount = session.exercises.reduce((n, e) => n + e.sets.length, 0)

  return (
    <main className={`page pt-safe lg:max-w-[64rem] ${live ? 'pb-32 lg:pb-10' : 'pb-10'}`}>
      <PageHeader title={live ? 'Session' : formatDay(session.date)} back="/">
        <Button tone="plain" className="!min-h-11 !px-3.5 !text-base" onClick={() => setSheet('edit')}><PencilIcon className="size-4" />Edit</Button>
      </PageHeader>

      <div className="space-y-3">
        {timedOut && (
          <p role="status" className="rounded-xl bg-butter-pale px-3.5 py-3">
            <strong>This session ended by itself at {formatTime(session.ended_at)}.</strong> Two hours is the limit. Your sets are saved, and you can still correct them or add missing ones.
          </p>
        )}
        <div className="space-y-3 lg:grid lg:grid-cols-[19rem_minmax(0,1fr)] lg:items-start lg:gap-8 lg:space-y-0">
        <div className="space-y-4 lg:sticky lg:top-6">
        <section className="flex items-center gap-3.5 pb-1">
          {session.mood && <Animal mood={session.mood} className="size-18" />}
          <div className="min-w-0 flex-1">
            {live ? <LiveClock session={session} onExpired={reload} /> : (
              <p className="font-display text-xl leading-tight font-bold">
                {formatLength(session)}
                <span className="block font-sans text-[0.95rem] font-normal text-soft">
                  {formatTime(session.started_at)} to {formatTime(session.ended_at)}{moodLabel(session.mood) && `, felt ${moodLabel(session.mood)}`}
                </span>
              </p>
            )}
            <CategoryTags categories={session.categories} className="mt-1 text-[0.95rem]" />
          </div>
        </section>
        {live && (
          <div className="hidden space-y-3 lg:block">
            <Button className="w-full" onClick={() => setSheet('add')}><PlusIcon className="size-5" />Add exercise</Button>
            <Button tone="plain" className="w-full" onClick={() => setSheet('end')}>End session</Button>
          </div>
        )}
        <ErrorNote onRetry={reload}>{loadError?.message}</ErrorNote>
        </div>
        <div className="space-y-3">

        {!session.exercises.length && (live ? (
          <button type="button" onClick={() => setSheet('add')} className="flex w-full flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-pine/50 bg-card px-6 py-9 active:bg-pine-pale">
            <span className="grid size-14 place-items-center rounded-full bg-pine text-white"><PlusIcon className="size-7" /></span>
            <span className="font-display text-xl font-bold">Add your first exercise</span>
          </button>
        ) : (
          <div className="rounded-2xl border-2 border-dashed border-line px-6 py-10 text-center text-soft">No exercises were logged in this session.</div>
        ))}
        {session.exercises.map((item, i) => (
          <div key={item.id} ref={i === session.exercises.length - 1 ? lastCard : null}>
            <ExerciseCard
              item={item}
              live={live}
              open={openId === item.id}
              onToggle={() => setOpenId(openId === item.id ? null : item.id)}
              onAddSet={addSet}
              onUpdateSet={updateSet}
              onDeleteSet={deleteSet}
              onRemove={removeExercise}
            />
          </div>
        ))}
        <button type="button" onClick={() => setSheet('delete')} className="min-h-12 w-full font-semibold text-rust underline underline-offset-4">Delete session</button>
        </div>
        </div>
      </div>

      {live && (
        <div className="bottom-bar lg:hidden">
          <div className="page pb-safe flex gap-2.5 pt-2.5">
            <Button tone="plain" onClick={() => setSheet('end')}>End session</Button>
            <Button className="flex-1" onClick={() => setSheet('add')}><PlusIcon className="size-5" />Add exercise</Button>
          </div>
        </div>
      )}

      {sheet === 'add' && live && categories && <ExercisePicker session={session} onAdd={addExercise} onClose={() => setSheet(null)} />}
      {sheet === 'edit' && categories && <EditDetails session={session} categories={categories} apply={apply} onClose={() => setSheet(null)} />}
      {sheet === 'end' && (
        <ConfirmSheet title="End this session?" tone="primary" confirmLabel="End session" cancelLabel="Keep going" busy={end.busy} error={end.error} onConfirm={end.run} onClose={() => setSheet(null)}>
          {setCount ? `${setCount} ${setCount === 1 ? 'set' : 'sets'} logged. You can still correct them afterwards.` : 'Nothing is logged yet. If you started by mistake, delete the session instead.'}
        </ConfirmSheet>
      )}
      {sheet === 'delete' && (
        <ConfirmSheet title="Delete this session?" confirmLabel="Delete" busy={del.busy} error={del.error} onConfirm={del.run} onClose={() => setSheet(null)}>
          {setCount ? `Its ${setCount === 1 ? 'logged set' : `${setCount} logged sets`} will be gone for good.` : 'It has no logged sets.'}
        </ConfirmSheet>
      )}
      {sheet === 'done' && <EndSummary session={session} onClose={() => navigate('/', { replace: true })} />}
    </main>
  )
}

/** Append, unless a reload already brought it in. */
const withItem = (list, item) => (list.some((x) => x.id === item.id) ? list : [...list, item])

/** Deleting something that is already gone is a success, for example on a retry. */
const ignoreMissing = (promise) =>
  promise.catch((e) => {
    if (e.status !== 404) throw e
  })

function LiveClock({ session, onExpired }) {
  const now = useNow()
  const left = new Date(session.auto_end_at).getTime() - now
  const lastAsk = useRef(0)
  useEffect(() => {
    // The server decides. Ask again now and then in case this phone's clock runs ahead.
    if (left <= 0 && now - lastAsk.current > 15000) {
      lastAsk.current = now
      onExpired()
    }
  }, [left, now, onExpired])
  return (
    <p>
      <span className="font-display text-4xl leading-none font-bold tabular-nums">{formatClock((now - new Date(session.started_at)) / 1000)}</span>
      <span className={`mt-1 block text-[0.95rem] ${left < 15 * 60000 ? 'font-semibold text-rust' : 'text-soft'}`}>Ends by itself at {formatTime(session.auto_end_at)}</span>
    </p>
  )
}

function EditDetails({ session, categories, apply, onClose }) {
  const [mood, setMood] = useState(session.mood)
  const [picked, setPicked] = useState(session.categories.map((c) => c.id))
  const save = useAction(async () => {
    const fresh = await api.patch(`/sessions/${session.id}`, { ...(mood && { mood }), category_ids: picked })
    apply(fresh)
    onClose()
  })
  return (
    <Sheet title="Mood and categories" onClose={onClose}>
      <div className="space-y-5">
        <MoodPicker value={mood} onChange={setMood} />
        <CategoryPicker categories={categories} value={picked} onChange={setPicked} />
      </div>
      <div className="sheet-footer space-y-2">
        <ErrorNote>{save.error && `Not saved. ${save.error}`}</ErrorNote>
        <Button className="w-full" busy={save.busy} disabled={!picked.length} onClick={() => save.run()}>{!picked.length ? 'Pick at least one category' : save.error ? 'Try again' : 'Save changes'}</Button>
      </div>
    </Sheet>
  )
}
