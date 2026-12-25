import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import Animal from '../components/Animal'
import { RecordMoment } from '../components/Cheer'
import EndSummary from '../components/EndSummary'
import ExerciseCard from '../components/ExerciseCard'
import ExercisePicker from '../components/ExercisePicker'
import Glance from '../components/Glance'
import OrderSheet from '../components/OrderSheet'
import { PencilIcon, PlusIcon, SortIcon } from '../components/icons'
import { SessionPaws } from '../components/Paws'
import { CategoryPicker, MoodPicker } from '../components/Pickers'
import { CategoryTags } from '../components/Plates'
import QuickAdd, { StartingPoint } from '../components/QuickAdd'
import { RestBar, RestSettings, useRest } from '../components/RestTimer'
import { Button, ConfirmSheet, ErrorNote, Loading, PageHeader, Sheet } from '../components/ui'
import { moodLabel } from '../lib/animals'
import { api } from '../lib/api'
import { isDone, pickFocus, progressText, shownOrder, workingCount } from '../lib/coach'
import { formatDay, formatTime, wasAutoEnded } from '../lib/dates'
import { useAction, useMedia, useOnVisible } from '../lib/hooks'
import { sessionPaws } from '../lib/paws'
import { draftFrom } from '../lib/routines'
import { sameSet } from '../lib/sets'
import { useAuth } from '../state/auth'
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
  const { state } = useLocation()
  const cut = useAuth().user.phase === 'cut'
  const wide = useMedia('(min-width: 64rem)')
  const live = !session.ended_at
  const base = `/sessions/${session.id}`
  const [openId, setOpenId] = useState(() => pickFocus(session.exercises))
  const [sheet, setSheet] = useState(null) // add | order | edit | end | delete | done
  const [timedOut, setTimedOut] = useState(false)
  const [record, setRecord] = useState(null)
  const focused = useRef(null)
  const timer = useRest(session.id)
  // Sets are typed in while the session runs, for a past workout, and after it ended by itself.
  const filling = !live && (timedOut || !!state?.filling)
  const logging = live || filling
  const setFilling = (on) => {
    setTimedOut(false)
    navigate('.', { replace: true, state: on ? { filling: true } : null })
    window.scrollTo({ top: 0 })
  }

  // Notice the automatic end while the page is open.
  const prevLive = useRef(live)
  const stopRest = timer.stop
  useEffect(() => {
    if (prevLive.current && !live && wasAutoEnded(session)) {
      setTimedOut(true)
      setSheet((s) => (s === 'done' ? s : null))
      window.scrollTo({ top: 0 })
    }
    if (!live) stopRest()
    prevLive.current = live
  }, [live, session, stopRest])

  // The server works out paws and calories, so ask again after the sets change. Only the latest answer counts.
  const counting = useRef(0)
  const recount = () => {
    const turn = ++counting.current
    api.get(base).then((fresh) => {
      if (turn !== counting.current) return
      const rated = new Map(fresh.exercises.map((e) => [e.id, e]))
      apply((s) => ({
        ...s,
        calories: fresh.calories,
        exercises: s.exercises.map((e) => ({ ...e, paws: rated.get(e.id)?.paws ?? e.paws, sets_mark: rated.get(e.id)?.sets_mark ?? e.sets_mark })),
      }))
    }, () => {})
  }
  const patchItem = (itemId, change) => {
    apply((s) => ({ ...s, exercises: s.exercises.map((e) => (e.id === itemId ? { ...e, sets: change(e.sets) } : e)) }))
    recount()
  }

  // Exercises whose last save got no answer: it may have been stored, so look before sending again.
  const unsure = useRef(new Map())
  const addSet = async (item, payload) => {
    if (live) timer.prepare()
    const saved = await sendSet(item, payload)
    if (live) timer.start()
    return saved
  }
  const sendSet = async (item, payload) => {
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
    const rest = session.exercises.filter((e) => e.id !== item.id)
    setOpenId((id) => (id === item.id ? pickFocus(rest) : id))
    apply((s) => ({ ...s, exercises: s.exercises.filter((e) => e.id !== item.id).map((e, i) => ({ ...e, position: i + 1 })) }))
    recount()
  }
  const addExercise = async (exercise) => {
    try {
      const item = await api.post(`${base}/exercises`, { exercise_id: exercise.id })
      apply((s) => ({ ...s, exercises: withItem(s.exercises, item, s.arranged) }))
      setOpenId(item.id)
      setSheet(null)
    } catch (e) {
      if (e.status === 409) reload()
      throw e
    }
  }
  const swapExercise = async (item, exercise, moveSets) => {
    if (exercise.id === item.exercise.id) throw new Error('That is the exercise you have now.')
    const known = new Set(session.exercises.map((e) => e.id))
    const show = (fresh) => {
      apply(fresh)
      setOpenId(fresh.exercises.find((e) => !known.has(e.id))?.id ?? item.id)
    }
    try {
      show(await api.put(`${base}/exercises/${item.id}`, { exercise_id: exercise.id, move_sets: moveSets }))
    } catch (e) {
      if (!e.uncertain) throw e
      // Without an answer it may still have worked, and a second try would add the exercise twice.
      const fresh = await api.get(base).catch(() => Promise.reject(e))
      if (!fresh.exercises.some((x) => x.exercise.id === exercise.id && (x.id === item.id || !known.has(x.id)))) throw e
      show(fresh)
    }
  }
  const saveOrder = async (ids) => {
    try {
      await api.put(`${base}/exercises/order`, { entry_ids: ids })
    } catch (e) {
      if (e.status === 409) reload()
      throw e
    }
    apply((s) => ({ ...s, arranged: true, exercises: ids.map((id, i) => ({ ...s.exercises.find((e) => e.id === id), position: i + 1 })) }))
    setSheet(null)
  }
  // Bring the exercise in focus fully into view, between the bars.
  useEffect(() => {
    if (logging) focused.current?.scrollIntoView({ block: 'nearest' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId])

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
  const paws = sessionPaws(session)
  const clearRecord = useCallback(() => setRecord(null), [])
  const shown = shownOrder(session)
  const nextOf = (index) => {
    const item = [...shown.slice(index + 1), ...shown.slice(0, index)].find((e) => !isDone(e))
    return item && { name: item.exercise.name, onFocus: () => setOpenId(item.id) }
  }
  // With nothing in the session yet, the starting point holds the way to add, so the bar does not repeat it.
  const empty = !session.exercises.length
  const finish = (
    <Button tone={empty ? 'plain' : 'quiet'} className={empty ? 'w-full' : 'lg:w-full'} onClick={() => (live ? setSheet('end') : setFilling(false))}>{live ? 'End session' : 'Done'}</Button>
  )
  const buttons = (
    <div className="flex gap-2.5 lg:flex-col-reverse">
      {finish}
      {!empty && <Button tone="plain" className="flex-1 lg:w-full" onClick={() => setSheet('add')}><PlusIcon className="size-5" />Add exercise</Button>}
    </div>
  )
  const bar = <RestBar timer={timer} idle={buttons} beside={!wide && <Button tone="plain" aria-label="Add exercise" className="!px-3.5" onClick={() => setSheet('add')}><PlusIcon /></Button>} />

  return (
    <main className={`page pt-safe lg:max-w-[64rem] ${logging ? 'pb-40 lg:pb-10' : 'pb-10'}`}>
      <div aria-hidden className="fixed inset-x-0 top-0 z-10 h-[env(safe-area-inset-top)] bg-oat" />
      <PageHeader title={live ? 'Session' : formatDay(session.date)} back="/">
        <Button tone="plain" className="!min-h-11 !px-3.5 !text-base" onClick={() => setSheet('edit')}><PencilIcon className="size-4" />Edit</Button>
      </PageHeader>

      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[19rem_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="contents lg:sticky lg:top-6 lg:block lg:space-y-4">
          <section className="-mt-1 flex items-center gap-3">
            {session.mood && <Animal mood={session.mood} className={logging ? 'size-11 lg:size-18' : 'size-18'} />}
            <div className="min-w-0 flex-1 text-[0.95rem]">
              <CategoryTags categories={session.categories} />
              <p className="text-soft">{live ? `Ends by itself at ${formatTime(session.auto_end_at)}` : `${formatTime(session.started_at)} to ${formatTime(session.ended_at)}${moodLabel(session.mood) ? `, felt ${moodLabel(session.mood)}` : ''}`}</p>
            </div>
          </section>
          {timedOut && (
            <p role="status" className="rounded-xl bg-butter-pale px-3.5 py-3">
              <strong>This session ended by itself at {formatTime(session.ended_at)}.</strong> Two hours is the limit. Your sets are saved, and you can still correct them or add missing ones.
            </p>
          )}
          {filling && !timedOut && <p className="rounded-xl bg-butter-pale px-3.5 py-3"><strong>Past workout.</strong> Fill in what you did, no clock is running.</p>}
          <Glance session={session} sets={workingCount(session)} rest={timer.length} onRest={() => setSheet('rest')} onExpired={reload} />
          {!logging && !!paws && <SessionPaws paws={paws} />}
          {logging && wide && (
            <div className="space-y-3">
              {bar}
              {timer.rest && Date.now() < timer.rest.endsAt && buttons}
            </div>
          )}
          {!logging && (
            <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-1">
              <Button tone="plain" className={session.exercises.length ? '' : 'col-span-2'} onClick={() => setFilling(true)}><PlusIcon className="size-5" />Add sets</Button>
              {session.exercises.length > 0 && <Button tone="plain" onClick={() => navigate('/routines/new', { state: { draft: draftFrom(session) } })}>Save as routine</Button>}
            </div>
          )}
          <ErrorNote onRetry={reload}>{loadError?.message}</ErrorNote>
        </div>

        <div className={logging ? 'space-y-2.5' : 'space-y-3'}>
          {!session.exercises.length && (logging
            ? <StartingPoint session={session} onAdd={addExercise} onSearch={() => setSheet('add')} />
            : <p className="panel p-5"><span className="block font-display text-lg font-semibold">You showed up</span><span className="text-soft">Nothing was written down here. If you remember the sets, you can still add them.</span></p>
          )}
          {shown.length > 1 && (
            <div className="-my-1 flex items-center justify-between">
              <h2 className="text-[1.05rem]">{shown.length} exercises</h2>
              <button type="button" onClick={() => setSheet('order')} className="-mr-2 flex min-h-11 items-center gap-1.5 px-2 text-[0.95rem] font-semibold"><SortIcon className="size-4" />Change order</button>
            </div>
          )}
          {shown.map((item, i) => (
            // Another exercise in the same place starts with a fresh form.
            <div key={`${item.id}-${item.exercise.id}`} ref={openId === item.id ? focused : null} className="scroll-mt-24 scroll-mb-32">
              <ExerciseCard
                item={item}
                logging={logging}
                live={live}
                used={session.exercises.map((e) => e.exercise.id)}
                open={openId === item.id}
                cut={cut}
                next={nextOf(i)}
                onToggle={() => setOpenId((id) => (id === item.id ? null : item.id))}
                onAddSet={addSet}
                onUpdateSet={updateSet}
                onDeleteSet={deleteSet}
                onRemove={removeExercise}
                onSwap={swapExercise}
                onRecord={setRecord}
              />
            </div>
          ))}
          {logging && session.exercises.length > 0 && <div className="pt-2"><QuickAdd session={session} onAdd={addExercise} /></div>}
          <div className="flex justify-center gap-6 pt-2">
            {live && timer.rest && !wide && <button type="button" onClick={() => setSheet('end')} className="min-h-12 px-2 font-semibold underline underline-offset-4">End session</button>}
            <button type="button" onClick={() => setSheet('delete')} className="min-h-12 px-2 font-semibold text-rust underline underline-offset-4">Delete session</button>
          </div>
        </div>
      </div>

      {logging && !wide && <div className="bottom-bar"><div className="page pb-safe pt-2.5">{bar}</div></div>}
      <RecordMoment record={record} mood={session.mood} onDone={clearRecord} />

      {sheet === 'rest' && live && <RestSettings timer={timer} onClose={() => setSheet(null)} />}
      {sheet === 'add' && logging && categories && <ExercisePicker chosen={session.categories} onAdd={addExercise} onClose={() => setSheet(null)} />}
      {sheet === 'order' && <OrderSheet key={shown.map((e) => e.id).sort().join()} items={shown.map((e) => ({ id: e.id, name: e.exercise.name, detail: progressText(e) }))} onSave={saveOrder} onClose={() => setSheet(null)} />}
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
      {sheet === 'done' && <EndSummary session={session} cut={cut} onClose={() => navigate('/', { replace: true })} />}
    </main>
  )
}

/** Add it at the end, or on top, unless a reload already brought it in. */
const withItem = (list, item, onTop = false) => (list.some((x) => x.id === item.id) ? list : onTop ? [item, ...list] : [...list, item])

/** Deleting something that is already gone is a success, for example on a retry. */
const ignoreMissing = (promise) =>
  promise.catch((e) => {
    if (e.status !== 404) throw e
  })

function EditDetails({ session, categories, apply, onClose }) {
  const [mood, setMood] = useState(session.mood)
  const [picked, setPicked] = useState(session.categories.map((c) => c.id))
  const save = useAction(async () => {
    const fresh = await api.patch(`/sessions/${session.id}`, { mood, category_ids: picked })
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
