import { useRef, useState } from 'react'
import { api } from '../lib/api'
import { useAction } from '../lib/hooks'
import { TRACKING_TYPES } from '../lib/sets'
import { useGym } from '../state/gym'
import ExerciseBrowser, { chip } from './ExerciseBrowser'
import { PlusIcon } from './icons'
import Plates from './Plates'
import { Button, ErrorNote, Field, Sheet, Spinner } from './ui'

const EQUIPMENT = ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'kettlebell', 'band', 'other']

/** `onAdd(exercise)` adds it to the session and rejects when that fails. */
export default function ExercisePicker({ session, onAdd, onClose }) {
  const { categories } = useGym()
  const [creating, setCreating] = useState(null)
  const [adding, setAdding] = useState(null)
  const add = useAction(async (exercise) => {
    setAdding(exercise.id)
    await onAdd(exercise)
  })

  return (
    <Sheet title="Add exercise" full onClose={onClose}>
      <ExerciseBrowser
        hint
        initialCategory={session.categories.length === 1 ? session.categories[0].id : null}
        note={<ErrorNote>{add.error && `Not added. ${add.error}`}</ErrorNote>}
        lead={(e, content) => (
          <button type="button" disabled={add.busy} aria-label={`Add ${e.name}`} onClick={() => add.run(e)} className="flex min-h-15 min-w-0 flex-1 items-center gap-3 py-2 text-left active:bg-oat-deep">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-pine-pale text-pine">
              {add.busy && adding === e.id ? <Spinner className="size-5" /> : <PlusIcon className="size-5" />}
            </span>
            {content}
          </button>
        )}
      >
        {(current) => (
          <button type="button" onClick={() => setCreating(current)} className="min-h-12 w-full rounded-xl font-semibold text-pine underline underline-offset-4">
            Create your own exercise
          </button>
        )}
      </ExerciseBrowser>
      {creating && (
        <CreateExercise initialName={creating.text} initialCategory={creating.category} categories={categories} onAdd={onAdd} onClose={() => setCreating(null)} />
      )}
    </Sheet>
  )
}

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
