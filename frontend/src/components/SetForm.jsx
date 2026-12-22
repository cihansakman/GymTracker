import { useId } from 'react'
import { buildSetPayload, formSeconds, stepValue } from '../lib/sets'
import { MinusIcon, PlusIcon } from './icons'
import { Button, ErrorNote } from './ui'

const inputClass =
  'min-w-0 flex-1 bg-transparent text-center font-display text-[1.4rem] font-semibold tabular-nums outline-none placeholder:text-soft/45'

const selectAll = (e) => e.target.select()

function Stepper({ label, note, name, step, invalid, children, onStep }) {
  const button = 'grid w-11 shrink-0 place-items-center text-pine active:bg-pine-pale'
  return (
    <div role="group" aria-label={label}>
      <p className="mb-1 text-sm font-semibold">
        {label} {note && <span className="rounded-md bg-butter-pale px-1.5 py-0.5">{note}</span>}
      </p>
      <div className={`flex h-14 items-stretch overflow-hidden rounded-xl border-2 bg-card focus-within:border-pine ${invalid ? 'border-rust' : 'border-line'}`}>
        <button type="button" aria-label={`${name}: minus ${step}`} onClick={() => onStep(-1)} className={button}><MinusIcon className="size-5" /></button>
        {children}
        <button type="button" aria-label={`${name}: plus ${step}`} onClick={() => onStep(1)} className={button}><PlusIcon className="size-5" /></button>
      </div>
    </div>
  )
}

function NumberField({ label, note, value, onChange, step, unit = '', invalid, decimal, min = 0 }) {
  return (
    <Stepper label={label} note={note} name={label} step={`${step}${unit}`} invalid={invalid} onStep={(dir) => onChange(stepValue(value, dir * step, { min }))}>
      <input
        aria-label={note ? `${label} ${note}` : label}
        aria-invalid={invalid || undefined}
        inputMode={decimal ? 'decimal' : 'numeric'}
        autoComplete="off"
        placeholder="0"
        value={value}
        onFocus={selectAll}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
      />
    </Stepper>
  )
}

function TimeField({ form, patch, step, invalid }) {
  const onStep = (dir) => {
    const total = Math.max(0, (formSeconds(form) || 0) + dir * step)
    patch({ min: String(Math.floor(total / 60)), sec: String(total % 60).padStart(2, '0') })
  }
  const part = (key, label, placeholder) => (
    <input
      aria-label={label}
      aria-invalid={invalid || undefined}
      inputMode="numeric"
      autoComplete="off"
      placeholder={placeholder}
      value={form[key]}
      onFocus={selectAll}
      onChange={(e) => patch({ [key]: e.target.value })}
      className={inputClass}
    />
  )
  return (
    <Stepper label="Time min : sec" name="Time" step={step === 60 ? '1 minute' : `${step} seconds`} invalid={invalid} onStep={onStep}>
      {part('min', 'Minutes', '0')}
      <span aria-hidden className="self-center font-display text-xl font-bold">:</span>
      {part('sec', 'Seconds', '00')}
    </Stepper>
  )
}

function Choice({ label, options, value, onChange }) {
  const name = useId()
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-xl bg-oat-deep p-0.5">
      {options.map(([id, text]) => (
        <label key={id} className="flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-[10px] text-[0.95rem] font-semibold text-soft has-checked:bg-card has-checked:text-ink has-focus-visible:outline-3 has-focus-visible:outline-pine">
          <input type="radio" name={name} className="sr-only" checked={value === id} onChange={() => onChange(id)} />
          {text}
        </label>
      ))}
    </div>
  )
}

/** Inputs for one set. The parent owns `form`, so typed values outlive a failed save or a collapsed card. */
export default function SetForm({ type, perHand, form, onChange, onSubmit, busy, error, problem, setProblem, submitLabel }) {
  const patch = (values) => {
    if (problem) setProblem(null)
    onChange({ ...form, ...values })
  }
  const submit = (e) => {
    e.preventDefault()
    const { payload, ...bad } = buildSetPayload(type, form)
    setProblem(payload ? null : bad)
    if (payload) onSubmit(payload)
  }
  const invalid = (field) => problem?.field === field
  const loaded = form.load !== 'none'
  const columns =
    type === 'distance_duration' ? 'grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] items-end gap-2.5' : type === 'weight_reps' || loaded ? 'grid grid-cols-2 items-end gap-2.5' : ''

  const weight = (
    <NumberField
      label={type === 'bodyweight_reps' && form.load === 'assisted' ? 'Assist kg' : 'Weight kg'}
      note={perHand && 'per hand'}
      value={form.weight}
      onChange={(v) => patch({ weight: v })}
      step={2.5}
      unit=" kg"
      decimal
      invalid={invalid('weight')}
    />
  )
  const reps = <NumberField label="Reps" value={form.reps} onChange={(v) => patch({ reps: v })} step={1} min={1} invalid={invalid('reps')} />

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      {type === 'bodyweight_reps' && (
        <Choice label="Extra weight" value={form.load} onChange={(load) => patch({ load })} options={[['none', 'Bodyweight'], ['added', 'Added'], ['assisted', 'Assisted']]} />
      )}
      {type === 'duration' && (
        <Choice label="Extra weight" value={loaded ? 'added' : 'none'} onChange={(load) => patch({ load })} options={[['none', 'No weight'], ['added', 'With weight']]} />
      )}

      <div className={columns}>
        {type === 'weight_reps' && <>{weight}{reps}</>}
        {type === 'bodyweight_reps' && <>{loaded && weight}{reps}</>}
        {type === 'duration' && <>{loaded && weight}<TimeField form={form} patch={patch} step={15} invalid={invalid('time')} /></>}
        {type === 'distance_duration' && (
          <>
            <NumberField label="Distance km" value={form.km} onChange={(v) => patch({ km: v })} step={0.5} unit=" km" decimal invalid={invalid('km')} />
            <TimeField form={form} patch={patch} step={60} invalid={invalid('time')} />
          </>
        )}
      </div>

      <ErrorNote>{problem?.error || (error && `Not saved. ${error}`)}</ErrorNote>

      <div className="flex gap-2.5 pb-1">
        <button
          type="button"
          aria-pressed={form.warmup}
          onClick={() => patch({ warmup: !form.warmup })}
          className={`key min-h-12 shrink-0 rounded-2xl border px-3.5 font-semibold ${form.warmup ? 'border-ink/30 bg-butter [--edge:#cfa53a]' : 'border-line bg-card text-soft'}`}
        >
          Warm-up
        </button>
        <Button type="submit" busy={busy} className="flex-1">{error && !problem ? 'Try again' : submitLabel}</Button>
      </div>
    </form>
  )
}
