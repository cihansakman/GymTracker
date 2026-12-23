import { useId, useState } from 'react'
import { LineChart } from '../components/charts'
import { ChevronIcon, PencilIcon } from '../components/icons'
import { Button, Card, Choice, ErrorNote, PageHeader, Sheet, SkeletonCards } from '../components/ui'
import { api } from '../lib/api'
import { BODY_FIELDS, bodyChanges, buildMeasurement, formFromMeasurement, lastValues } from '../lib/body'
import { formatDay, localDate, parseDate } from '../lib/dates'
import { useAction, useLoad } from '../lib/hooks'
import { formatChange, kgText, shortDay } from '../lib/stats'
import { useAuth } from '../state/auth'

export default function Body() {
  const { data: entries, error, reload } = useLoad(() => api.get('/measurements?limit=500'), [])
  const [editing, setEditing] = useState(null)

  return (
    <>
      <PageHeader title="Body" />
      <ErrorNote onRetry={reload}>{error}</ErrorNote>
      {!entries && !error && <SkeletonCards label="Loading your measurements" heights={['h-72', 'h-72']} className="grid gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]" />}
      {entries && (
        <div className="grid items-start gap-4 lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-6">
          <Card title="Log measurements"><MeasureForm entries={entries} onSaved={reload} /></Card>
          <div className="space-y-4">
            {!entries.length && (
              <Card>
                <h2 className="text-xl">Your starting point</h2>
                <p className="mt-1 text-soft">After the first entry you get a weight chart here, and later the change for every part you measure. Once every two to four weeks is plenty.</p>
              </Card>
            )}
            <WeightChart entries={entries} />
            <Changes entries={entries} />
            <History entries={entries} onEdit={setEditing} />
          </div>
        </div>
      )}
      {editing && <EditSheet entry={editing} entries={entries} onDone={() => { setEditing(null); reload() }} onClose={() => setEditing(null)} />}
    </>
  )
}

/** `fixed` is an existing entry to edit; without it the user picks the day. */
function MeasureForm({ entries, fixed, onSaved }) {
  const id = useId()
  const [day, setDay] = useState(fixed?.date || localDate())
  const [typed, setTyped] = useState({}) // only the fields the user touched
  const [open, setOpen] = useState(!!fixed)
  const [problem, setProblem] = useState(null)
  const [saved, setSaved] = useState(false)
  const existing = fixed || entries.find((e) => e.date === day) || null
  const form = { ...formFromMeasurement(existing), ...typed }
  const hints = lastValues(entries.filter((e) => e.date < day))

  const save = useAction(async (payload) => {
    await api.put(`/measurements/${day}`, payload)
    await onSaved()
    setTyped({})
    setSaved(true)
  })
  const submit = (e) => {
    e.preventDefault()
    setSaved(false)
    const { payload, ...bad } = day ? buildMeasurement(form, existing) : { error: 'Choose a day.' }
    setProblem(payload ? null : bad)
    if (bad.field && bad.field !== 'weight_kg') setOpen(true)
    if (payload) save.run(payload)
  }
  const input = ({ key, label, unit }) => (
    <label key={key} className="block">
      <span className="mb-1 block text-[0.95rem] font-semibold">{label} <span className="font-normal text-soft">{unit}</span></span>
      <input
        inputMode="decimal"
        autoComplete="off"
        aria-invalid={problem?.field === key || undefined}
        placeholder={hints[key] == null ? '' : String(hints[key])}
        value={form[key]}
        onFocus={(e) => e.target.select()}
        onChange={(e) => { setTyped((t) => ({ ...t, [key]: e.target.value })); setProblem(null); setSaved(false) }}
        className={`block h-13 w-full rounded-xl border-2 bg-card px-3.5 text-center font-display text-xl font-semibold tabular-nums outline-none placeholder:font-normal placeholder:text-soft/50 focus:border-soft ${problem?.field === key ? 'border-rust' : 'border-line'}`}
      />
    </label>
  )
  const hasHints = Object.values(hints).some((v) => v !== null)

  return (
    <form noValidate onSubmit={submit} className="space-y-3">
      {!fixed && (
        <label className="block">
          <span className="mb-1 block text-[0.95rem] font-semibold">Day</span>
          <input type="date" required max={localDate()} value={day} onChange={(e) => { setDay(e.target.value); setSaved(false) }} className="h-13 w-full min-w-0 appearance-none rounded-xl border-2 border-line bg-card px-3.5 font-display text-xl font-semibold outline-none focus:border-soft" />
        </label>
      )}
      <div className="grid grid-cols-2 gap-3">{BODY_FIELDS.slice(0, 2).map(input)}</div>
      {!fixed && (
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center justify-between font-semibold text-ink">
          {open ? 'Fewer measurements' : 'Chest, waist, arms and more'}<ChevronIcon className={`size-5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      )}
      <div id={id} hidden={!open}>
        <div className="grid grid-cols-2 gap-3">{BODY_FIELDS.slice(2).map(input)}</div>
      </div>
      {hasHints && <p className="text-sm text-soft">Faded numbers are your last values. Only what you type is saved.</p>}
      <ErrorNote>{problem?.error || (save.error && `Not saved. ${save.error}`)}</ErrorNote>
      <Button type="submit" className="w-full" busy={save.busy}>{save.error ? 'Try again' : existing ? 'Save changes' : 'Save'}</Button>
      <p role="status" className="text-center font-semibold text-ink empty:hidden">{saved ? 'Saved' : ''}</p>
    </form>
  )
}

const RANGES = [['90', '3 months'], ['365', '1 year'], ['all', 'All']]

function WeightChart({ entries }) {
  const { user } = useAuth()
  const [range, setRange] = useState('all')
  const weights = entries.filter((e) => e.weight_kg != null).reverse()
  if (!weights.length) return null
  const time = (e) => parseDate(e.date).getTime()
  const last = time(weights.at(-1))
  const within = (days) => weights.filter((e) => last - time(e) <= days * 86400000)
  const long = within(90).length < weights.length
  const shown = range === 'all' || !long ? weights : within(Number(range))
  const target = user.target_weight_kg
  return (
    <Card title="Weight" more={{ to: '/profile', label: target ? 'Edit target' : 'Set a target' }}>
      {long && <div className="mb-3"><Choice label="Period" value={range} onChange={setRange} options={RANGES} /></div>}
      <LineChart
        name="Body weight"
        points={shown.map((e) => ({ key: e.id, time: time(e), value: e.weight_kg, label: shortDay(e.date, true), tick: shortDay(e.date) }))}
        target={target ? { value: target, label: `Target ${kgText(target, 2)}` } : null}
        format={(v) => kgText(v, 2)}
        axis={(v) => Number(v.toFixed(2))}
        height={230}
      />
      {weights.length === 1 && <p className="mt-2 text-[0.95rem] text-soft">One entry so far. The next one draws the line.</p>}
    </Card>
  )
}

function Changes({ entries }) {
  const rows = bodyChanges(entries)
  if (!rows.some((r) => r.sincePrevious !== null)) return null
  const change = (v) => (v === null ? '' : formatChange(v))
  return (
    <Card title="Changes">
      <table className="w-full text-left tabular-nums">
        <thead className="text-sm text-soft">
          <tr>
            <th className="pb-1 font-normal">Part</th>
            <th className="pb-1 text-right font-normal">Now</th>
            <th className="pb-1 text-right font-normal">Last time</th>
            <th className="pb-1 text-right font-normal">Since start</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row" className="py-2.5 font-semibold">{r.label}</th>
              <td className="py-2.5 text-right font-display font-semibold whitespace-nowrap">{r.now} <span className="font-sans text-sm font-normal text-soft">{r.unit}</span></td>
              <td className="py-2.5 text-right text-[0.95rem]">{change(r.sincePrevious)}</td>
              <td className="py-2.5 text-right text-[0.95rem] font-semibold">{change(r.sinceFirst)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}

function History({ entries, onEdit }) {
  const [all, setAll] = useState(false)
  if (!entries.length) return null
  return (
    <Card title="History">
      <ul className="divide-y divide-line">
        {entries.slice(0, all ? undefined : 6).map((e) => {
          const values = BODY_FIELDS.filter((f) => e[f.key] != null)
          return (
            <li key={e.id}>
              <button type="button" onClick={() => onEdit(e)} aria-label={`Edit ${formatDay(e.date)}`} className="flex min-h-14 w-full items-center gap-3 py-2 text-left">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{shortDay(e.date, true)}</span>
                  <span className="block text-sm text-soft">{values.map((f) => `${f.label} ${e[f.key]} ${f.unit}`).join(', ')}</span>
                </span>
                <PencilIcon className="size-4 text-soft" />
              </button>
            </li>
          )
        })}
      </ul>
      {!all && entries.length > 6 && <button type="button" onClick={() => setAll(true)} className="min-h-11 w-full font-semibold text-ink">Show all {entries.length}</button>}
    </Card>
  )
}

function EditSheet({ entry, entries, onDone, onClose }) {
  const [sure, setSure] = useState(false)
  const del = useAction(async () => {
    try {
      await api.del(`/measurements/${entry.id}`)
    } catch (e) {
      if (e.status !== 404) throw e
    }
    onDone()
  })
  return (
    <Sheet title={formatDay(entry.date)} onClose={onClose}>
      <MeasureForm entries={entries} fixed={entry} onSaved={onDone} />
      <div className="mt-3 space-y-2 pb-1">
        <ErrorNote>{del.error && `Not deleted. ${del.error}`}</ErrorNote>
        {sure ? (
          <div className="grid grid-cols-2 gap-3">
            <Button tone="plain" onClick={() => setSure(false)}>Keep it</Button>
            <Button tone="danger" busy={del.busy} onClick={() => del.run()}>Yes, delete</Button>
          </div>
        ) : <Button tone="plain" className="w-full !text-rust" onClick={() => setSure(true)}>Delete this day</Button>}
      </div>
    </Sheet>
  )
}
