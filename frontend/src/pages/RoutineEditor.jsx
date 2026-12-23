import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import ExercisePicker from '../components/ExercisePicker'
import { ChevronIcon, CloseIcon, MinusIcon, PlusIcon, UpIcon } from '../components/icons'
import { CategoryPicker } from '../components/Pickers'
import { Button, ConfirmSheet, ErrorNote, Field, IconButton, Loading, PageHeader } from '../components/ui'
import { api } from '../lib/api'
import { useAction, useLoad } from '../lib/hooks'
import { MAX_EXERCISES, moveItem, stepTarget } from '../lib/routines'
import { countText } from '../lib/stats'
import { useGym } from '../state/gym'

export default function RoutineEditor() {
  const { id } = useParams()
  const { state } = useLocation()
  const { categories, error: gymError, refresh } = useGym()
  const isNew = id === 'new'
  const { data, error, reload } = useLoad(async () => {
    if (isNew) return state?.draft ?? { name: '', categories: [], exercises: [] }
    const found = (await api.get('/routines')).find((r) => String(r.id) === id)
    if (!found) throw new Error('This routine does not exist any more.')
    return found
  }, [id])
  if (data && categories) return <Editor key={id} routine={data} id={isNew ? null : id} categories={categories} />
  return (
    <main className="page pt-safe">
      <PageHeader title="Routine" back="/routines" />
      {error || gymError ? <ErrorNote onRetry={error ? reload : refresh}>{error || gymError}</ErrorNote> : <Loading label="Loading routine" />}
    </main>
  )
}

function Editor({ routine, id, categories }) {
  const navigate = useNavigate()
  const [name, setName] = useState(routine.name)
  const [picked, setPicked] = useState(routine.categories.map((c) => c.id))
  const [items, setItems] = useState(routine.exercises)
  const [dirty, setDirty] = useState(false)
  const [sheet, setSheet] = useState(null) // add | leave | delete
  const change = (set) => (value) => {
    setDirty(true)
    set(value)
  }
  const setList = change(setItems)

  useEffect(() => {
    if (!dirty) return undefined
    const warn = (e) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const save = useAction(async () => {
    const body = { name: name.trim(), category_ids: picked, exercises: items.map((x) => ({ exercise_id: x.exercise.id, target_sets: x.target_sets })) }
    await (id ? api.put(`/routines/${id}`, body) : api.post('/routines', body))
    navigate('/routines', { replace: true })
  })
  const del = useAction(async () => {
    await api.del(`/routines/${id}`).catch((e) => {
      if (e.status !== 404) throw e
    })
    navigate('/routines', { replace: true })
  })
  const add = async (exercise) => {
    if (items.length >= MAX_EXERCISES) throw new Error(`A routine holds at most ${MAX_EXERCISES} exercises.`)
    setList((list) => (list.some((x) => x.exercise.id === exercise.id) ? list : [...list, { exercise, target_sets: 3 }]))
  }
  const remove = (exercise) => setList((list) => list.filter((x) => x.exercise.id !== exercise.id))
  const missing = !name.trim() ? 'Give it a name' : !items.length ? 'Add an exercise' : !picked.length ? 'Pick a category' : null

  return (
    <main className="page pt-safe pb-32 lg:max-w-[60rem]">
      <PageHeader title={id ? 'Edit routine' : 'New routine'} back="/routines" onBack={dirty ? () => setSheet('leave') : undefined} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-10">
        <div className="space-y-6">
          <Field label="Name" value={name} onChange={(e) => change(setName)(e.target.value)} placeholder="Push day" maxLength={60} autoComplete="off" />
          <section>
            <h2 className="mb-2 text-xl">Exercises</h2>
            <ol className="space-y-2.5">
              {items.map(({ exercise, target_sets: target }, i) => (
                <li key={exercise.id} className="panel pb-1.5 pl-3">
                  <div className="flex items-center gap-2">
                    <span className="w-5 shrink-0 font-display font-bold text-soft">{i + 1}</span>
                    <span className="min-w-0 flex-1 py-2 leading-snug font-semibold">{exercise.name}</span>
                    <IconButton label={`Remove ${exercise.name}`} className="text-soft" onClick={() => remove(exercise)}><CloseIcon className="size-5" /></IconButton>
                  </div>
                  <div className="flex items-center">
                    <div role="group" aria-label={`Target for ${exercise.name}`} className="flex items-center rounded-xl bg-oat">
                      {[-1, 1].map((by) => (
                        <IconButton key={by} label={by < 0 ? 'One set less' : 'One set more'} className={`text-ink ${by > 0 ? 'order-2' : ''}`} disabled={by < 0 ? !target : target === 20} onClick={() => setList(items.map((x, n) => (n === i ? { ...x, target_sets: stepTarget(target, by) } : x)))}>
                          {by < 0 ? <MinusIcon className="size-5" /> : <PlusIcon className="size-5" />}
                        </IconButton>
                      ))}
                      <span aria-live="polite" className="order-1 w-20 text-center font-display font-semibold tabular-nums">{target ? countText(target, 'set') : 'No target'}</span>
                    </div>
                    <span className="flex-1" />
                    <IconButton label={`Move ${exercise.name} up`} disabled={i === 0} onClick={() => setList(moveItem(items, i, -1))}><UpIcon /></IconButton>
                    <IconButton label={`Move ${exercise.name} down`} disabled={i === items.length - 1} onClick={() => setList(moveItem(items, i, 1))}><ChevronIcon /></IconButton>
                  </div>
                </li>
              ))}
            </ol>
            <Button tone="plain" className={`w-full ${items.length ? 'mt-3' : ''}`} onClick={() => setSheet('add')}><PlusIcon className="size-5" />Add exercises</Button>
          </section>
        </div>
        <div className="space-y-6">
          <section>
            <h2 className="mb-2 text-xl">Categories</h2>
            <CategoryPicker categories={categories} value={picked} onChange={change(setPicked)} />
          </section>
          {id && <button type="button" onClick={() => setSheet('delete')} className="min-h-12 w-full font-semibold text-rust underline underline-offset-4">Delete routine</button>}
        </div>
      </div>

      <div className="bottom-bar">
        <div className="page pb-safe space-y-2 pt-2.5">
          <ErrorNote>{save.error && `Not saved. ${save.error}`}</ErrorNote>
          <Button className="w-full" busy={save.busy} disabled={!!missing} onClick={() => save.run()}>{missing || (save.error ? 'Try again' : 'Save routine')}</Button>
        </div>
      </div>
      {sheet === 'add' && <ExercisePicker chosen={categories.filter((c) => picked.includes(c.id))} added={new Set(items.map((x) => x.exercise.id))} onAdd={add} onRemove={remove} onClose={() => setSheet(null)} />}
      {sheet === 'leave' && <ConfirmSheet title="Leave without saving?" confirmLabel="Leave" cancelLabel="Keep editing" onConfirm={() => navigate('/routines')} onClose={() => setSheet(null)}>Your changes to this routine are not saved yet.</ConfirmSheet>}
      {sheet === 'delete' && <ConfirmSheet title={`Delete ${routine.name}?`} confirmLabel="Delete" busy={del.busy} error={del.error} onConfirm={del.run} onClose={() => setSheet(null)}>Sessions you did with it stay in your log.</ConfirmSheet>}
    </main>
  )
}
