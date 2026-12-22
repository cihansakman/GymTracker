import { useEffect, useRef, useState } from 'react'
import { m } from 'framer-motion'
import { useAction } from '../lib/hooks'
import { EMPTY_FORM, describeSet, formFromSet, isPerHand } from '../lib/sets'
import ExerciseInfo, { exerciseMeta } from './ExerciseInfo'
import { ChevronIcon, PencilIcon } from './icons'
import SetForm from './SetForm'
import { Button, ConfirmSheet, ErrorNote, Sheet } from './ui'

const textButton = 'min-h-11 rounded-lg px-2 font-semibold text-soft underline underline-offset-4'

/** Work sets are numbered on their own; warm-ups show a W. */
function setLabels(sets) {
  let n = 0
  return sets.map((s) => (s.is_warmup ? 'W' : String(++n)))
}

/** Continue from the last set of this session. An assisted machine starts on "Assisted". */
function firstForm({ exercise, sets }) {
  const assisted = exercise.tracking_type === 'bodyweight_reps' && exercise.equipment === 'machine' && /assisted/i.test(exercise.name)
  return sets.length || !assisted ? formFromSet(sets.at(-1)) : { ...EMPTY_FORM, load: 'assisted' }
}

export default function ExerciseCard({ item, live, open, onToggle, onAddSet, onUpdateSet, onDeleteSet, onRemove }) {
  const { exercise, sets } = item
  const type = exercise.tracking_type
  const perHand = isPerHand(exercise)
  const [form, setForm] = useState(() => firstForm(item))
  const [problem, setProblem] = useState(null)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(null)
  const [sheet, setSheet] = useState(null) // info | remove

  // When the session ends under an open form, keep the form and what was typed.
  const wasLive = useRef(live)
  useEffect(() => {
    if (wasLive.current && !live && open) setAdding(true)
    wasLive.current = live
  }, [live, open])

  const save = useAction(async (payload) => {
    const saved = await onAddSet(item, payload)
    setForm(formFromSet(saved))
    if (!live) setAdding(false)
  })
  const remove = useAction(() => onRemove(item))

  const labels = setLabels(sets)
  const expanded = open || !live
  const showForm = live ? open : adding
  const workSets = sets.filter((s) => !s.is_warmup).length
  const meta = exerciseMeta(exercise)

  return (
    <section className="rounded-2xl border border-line bg-card px-3 pb-1">
      <h3 className="-mx-3">
        <button type="button" onClick={onToggle} disabled={!live} aria-expanded={live ? open : undefined} className="flex min-h-15 w-full items-center gap-2 px-3 py-2 text-left">
          <span className="min-w-0 flex-1">
            <span className="block text-[1.15rem] leading-tight">{exercise.name}</span>
            <span className="block font-sans text-sm font-normal text-soft">
              {!expanded && sets.length ? `${sets.length} ${sets.length === 1 ? 'set' : 'sets'}, last ${describeSet(type, sets.at(-1))}` : `${meta}${perHand ? ' · kg per hand' : ''}`}
            </span>
          </span>
          {live && <ChevronIcon className={`size-5 text-soft transition-transform ${open ? 'rotate-180' : ''}`} />}
        </button>
      </h3>

      {expanded && (
        <div className="space-y-3 pb-1">
          {sets.length > 0 && (
            <ul>
              {sets.map((s, i) => (
                <m.li key={s.id} initial={live ? { opacity: 0, scale: 0.96 } : false} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.16 }}>
                  <button type="button" onClick={() => setEditing(s)} aria-label={`Edit ${s.is_warmup ? 'warm-up' : `set ${labels[i]}`}: ${describeSet(type, s)}`} className="flex min-h-11 w-full items-center gap-3 rounded-lg text-left active:bg-oat">
                    <span className={`grid size-7 shrink-0 place-items-center rounded-lg font-display font-bold ${s.is_warmup ? 'bg-butter-pale' : 'bg-pine-pale text-pine-deep'}`}>{labels[i]}</span>
                    <span className="flex-1 font-display text-[1.15rem] font-semibold tabular-nums">{describeSet(type, s)}</span>
                    {s.is_warmup && <span className="text-sm text-soft">warm-up</span>}
                    <PencilIcon className="size-4 text-soft" />
                  </button>
                </m.li>
              ))}
            </ul>
          )}
          {!live && !sets.length && !adding && <p className="text-soft">No sets logged.</p>}
          {showForm && (
            <SetForm
              type={type}
              perHand={perHand}
              form={form}
              onChange={setForm}
              onSubmit={save.run}
              busy={save.busy}
              error={save.error}
              problem={problem}
              setProblem={setProblem}
              submitLabel={form.warmup ? 'Log warm-up' : `Log set ${workSets + 1}`}
            />
          )}
          <div className="-mx-1 flex justify-between gap-2 text-[0.95rem]">
            <button type="button" className={textButton} onClick={() => setSheet('info')}>How to</button>
            {!live && !adding && <button type="button" className={textButton} onClick={() => setAdding(true)}>Add a set</button>}
            {!live && adding && <button type="button" className={textButton} onClick={() => setAdding(false)}>Cancel</button>}
            <button type="button" className={textButton} onClick={() => setSheet('remove')}>Remove</button>
          </div>
        </div>
      )}

      {editing && (
        <EditSet
          set={editing}
          title={`${exercise.name}, ${editing.is_warmup ? 'warm-up' : `set ${labels[sets.findIndex((s) => s.id === editing.id)] ?? ''}`}`}
          type={type}
          perHand={perHand}
          onSave={(payload) => onUpdateSet(item, editing, payload)}
          onDelete={() => onDeleteSet(item, editing)}
          onClose={() => setEditing(null)}
        />
      )}
      {sheet === 'info' && <ExerciseInfo exercise={exercise} onClose={() => setSheet(null)} />}
      {sheet === 'remove' && (
        <ConfirmSheet title={`Remove ${exercise.name}?`} confirmLabel="Remove" busy={remove.busy} error={remove.error} onConfirm={remove.run} onClose={() => setSheet(null)}>
          {sets.length ? `Its ${sets.length === 1 ? 'logged set' : `${sets.length} logged sets`} will be deleted too.` : 'It has no logged sets yet.'}
        </ConfirmSheet>
      )}
    </section>
  )
}

function EditSet({ set, title, type, perHand, onSave, onDelete, onClose }) {
  const [form, setForm] = useState(() => formFromSet(set))
  const [problem, setProblem] = useState(null)
  const save = useAction(async (payload) => {
    await onSave(payload)
    onClose()
  })
  const del = useAction(async () => {
    await onDelete()
    onClose()
  })
  return (
    <Sheet title={title} onClose={onClose}>
      <SetForm type={type} perHand={perHand} form={form} onChange={setForm} onSubmit={save.run} busy={save.busy} error={save.error} problem={problem} setProblem={setProblem} submitLabel="Save changes" />
      <div className="mt-2 space-y-2">
        <ErrorNote>{del.error && `Not deleted. ${del.error}`}</ErrorNote>
        <Button tone="plain" className="w-full !text-rust" busy={del.busy} onClick={() => del.run()}>Delete this set</Button>
      </div>
    </Sheet>
  )
}
