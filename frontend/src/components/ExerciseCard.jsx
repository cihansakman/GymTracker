import { useState } from 'react'
import { m } from 'framer-motion'
import { nextTarget, progressBadge, setMarks, topText, workingSets } from '../lib/coach'
import { useAction } from '../lib/hooks'
import { EMPTY_FORM, describeSet, formFromSet, isPerHand, weightStep } from '../lib/sets'
import { shortDay } from '../lib/stats'
import ExerciseInfo, { exerciseMeta } from './ExerciseInfo'
import { CheckIcon, ChevronIcon, CloseIcon, InfoIcon, MedalIcon, MoreIcon, NextIcon, PencilIcon, SwapIcon, TrendIcon } from './icons'
import { PawBadge } from './Paws'
import SetForm from './SetForm'
import SwapSheet from './SwapSheet'
import { Button, ConfirmSheet, ErrorNote, IconButton, Sheet } from './ui'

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

/**
 * One exercise of a session. While `logging`, at most one is `open`; the others are a single line.
 * Otherwise it is an overview of what was done.
 */
export default function ExerciseCard({ item, logging, live, open, cut, next, used, onToggle, onAddSet, onUpdateSet, onDeleteSet, onRemove, onSwap, onRecord }) {
  const { exercise, sets, previous, best } = item
  const type = exercise.tracking_type
  const perHand = isPerHand(exercise)
  const step = weightStep(exercise)
  const [form, setForm] = useState(() => firstForm(item))
  const [problem, setProblem] = useState(null)
  const [fresh, setFresh] = useState(null) // the set saved last, to celebrate it once
  const [editing, setEditing] = useState(null)
  const [sheet, setSheet] = useState(null) // more | info | swap | remove

  const save = useAction(async (payload) => {
    const saved = await onAddSet(item, payload)
    setForm(formFromSet(saved))
    setFresh(saved.id)
    // Close the keyboard: the next tap on a field selects its value again, and the rest timer is in view.
    if (document.activeElement?.tagName === 'INPUT') document.activeElement.blur()
    const { mark } = setMarks(type, [...sets.filter((s) => s.id !== saved.id), saved], previous, best).at(-1)
    if (mark === 'record') onRecord({ id: saved.id, name: exercise.name, text: describeSet(type, saved) })
  })
  const remove = useAction(() => onRemove(item))

  const { text: progress, done } = progressBadge(item, logging)

  const labels = setLabels(sets)
  const marks = setMarks(type, sets, previous, best, { cut })
  const workSets = workingSets(sets).length
  const last = previous?.sets[workSets]
  const after = previous?.sets.slice(workSets + 1, workSets + 4) ?? []
  const fill = (values) => {
    setProblem(null)
    setForm(formFromSet({ ...values, is_warmup: false }))
  }

  const body = (
    <>
      {(logging || sets.length > 0) && <div className="space-y-3 px-3 pb-2">
        {sets.length > 0 && (
          <div>
            {previous && (
              <p className="flex justify-between text-sm text-soft"><span>Sets</span><span>Last time, {shortDay(previous.date)}</span></p>
            )}
            <ul>
              {sets.map((s, i) => (
                <m.li key={s.id} initial={s.id === fresh ? { opacity: 0, scale: 0.96 } : false} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.16 }}>
                  <button type="button" onClick={() => setEditing(s)} aria-label={`Edit ${s.is_warmup ? 'warm-up' : `set ${labels[i]}`}: ${describeSet(type, s)}${markText(marks[i], type)}`} className="flex min-h-11 w-full items-center gap-2.5 rounded-lg text-left active:bg-oat">
                    <span className={`grid size-7 shrink-0 place-items-center rounded-lg font-display font-bold ${s.is_warmup ? 'bg-butter-pale' : 'bg-oat-deep'}`}>{labels[i]}</span>
                    <span className="font-display text-[1.15rem] font-semibold tabular-nums">{describeSet(type, s)}</span>
                    <PencilIcon className="size-3.5 text-soft/70" />
                    <span className="min-w-0 flex-1 text-right text-[0.95rem]">
                      {s.is_warmup ? <span className="text-soft">warm-up</span> : <Result {...marks[i]} type={type} fresh={s.id === fresh} />}
                    </span>
                  </button>
                </m.li>
              ))}
            </ul>
          </div>
        )}
        {item.sets_mark && workSets > 0 && <p className="text-[0.95rem] text-soft">These sets are your mark. Beat them next time to earn paws.</p>}

        {logging && (
          <>
            {last && (
              <div className={`grid gap-2.5 ${cut ? '' : 'grid-cols-2'}`}>
                <FillButton label={cut ? `Match ${shortDay(previous.date)} and you win` : `Last time, ${shortDay(previous.date)}`} text={describeSet(type, last)} className={cut ? 'bg-butter-pale' : 'bg-oat text-soft'} onClick={() => fill(last)} />
                {!cut && <FillButton label="Beat it" text={describeSet(type, nextTarget(type, last, { step }))} className="bg-butter-pale" onClick={() => fill(nextTarget(type, last, { step }))} />}
              </div>
            )}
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
            {after.length > 0 && <p className="text-sm text-soft">Then, last time: {after.map((s) => describeSet(type, s)).join(', ')}</p>}
            {done && next && (
              <button type="button" onClick={next.onFocus} className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-main/30 bg-main-pale px-3.5 text-left font-semibold text-main-deep">
                <span className="min-w-0 flex-1 truncate">Next: {next.name}</span><NextIcon className="size-5" />
              </button>
            )}
          </>
        )}
        {logging && <div className="-mx-1 flex justify-between gap-2 text-[0.95rem]">
          <button type="button" className={textButton} onClick={() => setSheet('info')}>How to</button>
          <button type="button" className={textButton} onClick={() => setSheet('swap')}>Swap</button>
          <button type="button" className={textButton} onClick={() => setSheet('remove')}>Remove</button>
        </div>}
      </div>}

      {sheet === 'more' && (
        <Sheet title={exercise.name} onClose={() => setSheet(null)}>
          <div className="space-y-2.5 pb-1">
            <Button tone="plain" className="w-full" onClick={() => setSheet('info')}><InfoIcon className="size-5" />How to</Button>
            <Button tone="plain" className="w-full" onClick={() => setSheet('swap')}><SwapIcon className="size-5" />Swap</Button>
            <Button tone="plain" className="w-full !text-rust" onClick={() => setSheet('remove')}><CloseIcon className="size-5" />Remove</Button>
          </div>
        </Sheet>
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
      {sheet === 'swap' && <SwapSheet item={item} live={live} used={used} onSwap={(other, moveSets) => onSwap(item, other, moveSets)} onClose={() => setSheet(null)} />}
      {sheet === 'remove' && (
        <ConfirmSheet title={`Remove ${exercise.name}?`} confirmLabel="Remove" busy={remove.busy} error={remove.error} onConfirm={remove.run} onClose={() => setSheet(null)}>
          {sets.length ? `Its ${sets.length === 1 ? 'logged set' : `${sets.length} logged sets`} will be deleted too.` : 'It has no logged sets yet.'}
        </ConfirmSheet>
      )}
    </>
  )
  const badges = (
    <span className="flex shrink-0 flex-col items-end gap-1">
      {progress && (
        <span className={`flex items-center gap-1 rounded-lg px-2 py-0.5 font-display text-base font-semibold ${done ? 'bg-butter' : 'bg-oat'}`}>
          {done && <CheckIcon className="size-4" />}{progress}
        </span>
      )}
      {(logging ? item.paws > 0 : !!item.paws) && <PawBadge paws={item.paws} />}
    </span>
  )
  const meta = `${exerciseMeta(exercise)}${perHand ? ' · kg per hand' : ''}`

  // Open or closed, the toggle stays the same element, so it keeps the keyboard focus.
  if (logging) {
    return (
      <section className={open ? 'rounded-2xl border border-ink/20 bg-card shadow-[0_6px_20px_rgb(45_34_48/0.09)]' : `rounded-xl border border-line ${done ? 'bg-oat-deep/60' : 'bg-card'}`}>
        <h3 className="font-sans font-normal">
          <button type="button" onClick={onToggle} aria-expanded={open} className={`flex w-full px-3 text-left ${open ? 'items-start gap-2.5 rounded-2xl pt-3 pb-2' : `min-h-13 items-center gap-2.5 rounded-xl ${done ? 'active:bg-card' : 'active:bg-oat-deep'}`}`}>
            {open ? (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-[1.2rem] leading-tight font-bold">{exercise.name}</span>
                  <span className="block text-sm text-soft">{meta}</span>
                </span>
                {badges}
              </>
            ) : (
              <>
                {done && <span className="grid size-6 shrink-0 place-items-center rounded-full bg-butter"><CheckIcon className="size-4" /></span>}
                <span className="min-w-0 flex-1 truncate font-semibold">{exercise.name}</span>
                <span className="shrink-0 text-[0.95rem] text-soft tabular-nums">{[progress, topText(type, sets)].filter(Boolean).join(' · ')}</span>
                {item.paws > 0 && <span className="shrink-0 font-display font-semibold text-main-deep tabular-nums"><span className="sr-only">earned </span>+{item.paws}<span className="sr-only"> paws</span></span>}
              </>
            )}
            <ChevronIcon className={`-mr-1 size-5 shrink-0 text-soft ${open ? 'mt-1 rotate-180' : '-ml-1'}`} />
          </button>
        </h3>
        {open && body}
      </section>
    )
  }

  return (
    <section className="panel">
      <header className="flex items-start gap-2 px-3 pt-3 pb-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-[1.2rem] leading-tight">{exercise.name}</h3>
          <p className="text-sm text-soft">{sets.length ? meta : 'No sets logged'}</p>
        </div>
        {badges}
        <IconButton label={`More for ${exercise.name}`} className="-my-2 -mr-2 text-soft" onClick={() => setSheet('more')}><MoreIcon className="size-5" /></IconButton>
      </header>
      {body}
    </section>
  )
}

const FillButton = ({ label, text, className, onClick }) => (
  <button type="button" onClick={onClick} className={`min-h-13 rounded-xl px-3 py-1 text-left active:bg-oat-deep ${className}`}>
    <span className="block text-[0.8rem] leading-tight">{label}</span>
    <span className="block font-display text-[1.1rem] leading-tight font-semibold tabular-nums">{text}</span>
  </button>
)

const markText = ({ last, mark }, type) =>
  `${mark === 'record' ? ', new record' : mark === 'beat' ? ', beat last time' : mark === 'held' ? ', matched last time' : ''}${last ? `, last time ${describeSet(type, last)}` : ''}`

/** What this set did against the same set of last time. */
function Result({ last, mark, type, fresh }) {
  const text = last && describeSet(type, last)
  if (!mark) return text && <span className="text-soft/80 tabular-nums">{text}</span>
  const [Icon, tone] = mark === 'record' ? [MedalIcon, 'bg-butter text-ink'] : [mark === 'beat' ? TrendIcon : CheckIcon, 'bg-butter-pale text-ink']
  return (
    <m.span initial={fresh ? { scale: 0.5 } : false} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 480, damping: 14 }} className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-semibold tabular-nums ${tone}`}>
      <Icon className="size-4" />{mark === 'record' ? 'Record' : text.length > 14 ? (mark === 'beat' ? 'beat it' : 'matched it') : `${mark === 'beat' ? 'beat' : 'held'} ${text}`}
    </m.span>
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
