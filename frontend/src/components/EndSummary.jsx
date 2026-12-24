import { useNavigate } from 'react-router-dom'
import { setMarks, workingCount } from '../lib/coach'
import { formatLength } from '../lib/dates'
import { sessionPaws } from '../lib/paws'
import { draftFrom } from '../lib/routines'
import { describeSet } from '../lib/sets'
import { countText } from '../lib/stats'
import { Cheer } from './Cheer'
import { MedalIcon } from './icons'
import { SessionPaws } from './Paws'
import { CategoryTags } from './Plates'
import { Button, Sheet } from './ui'

const cheer = (sets) => (sets === 0 ? 'You showed up. That counts.' : sets < 10 ? 'Short and solid.' : sets < 20 ? 'That was proper work.' : 'That was a big one.')

export default function EndSummary({ session, cut, onClose }) {
  const navigate = useNavigate()
  const sets = workingCount(session)
  const stats = [[sets, 'Working sets'], session.calories ? [`~${session.calories}`, 'Calories'] : [session.exercises.length, 'Exercises'], [formatLength(session), 'Time']]

  // The last record of an exercise is its highest one.
  const records = []
  let beaten = 0
  for (const e of session.exercises) {
    const type = e.exercise.tracking_type
    const marks = setMarks(type, e.sets, e.previous, e.best, { cut })
    const top = marks.findLastIndex((x) => x.mark === 'record')
    if (top >= 0) records.push({ id: e.id, name: e.exercise.name, text: describeSet(type, e.sets[top]) })
    beaten += marks.filter((x) => x.mark && x.last).length
  }
  const paws = sessionPaws(session)
  const fromRoutine = session.exercises.some((e) => e.target_sets)

  return (
    <Sheet title="Session done" onClose={onClose}>
      <div className="flex flex-col items-center gap-4 overflow-hidden pt-6 text-center">
        <Cheer mood={session.mood} />
        <p className="font-display text-2xl font-bold">{records.length ? `${countText(records.length, 'new record')}!` : cheer(sets)}</p>
        <CategoryTags categories={session.categories} className="justify-center" />
        {paws > 0 && <SessionPaws paws={paws} />}
        {records.length > 0 && (
          <ul className="w-full space-y-1 rounded-2xl bg-butter-pale px-3 py-2 text-left">
            {records.map((r) => (
              <li key={r.id} className="flex items-center gap-2.5 py-1">
                <MedalIcon className="size-5 text-[#8a6410]" />
                <span className="min-w-0 flex-1 leading-snug">{r.name}</span>
                <span className="shrink-0 font-display font-bold">{r.text}</span>
              </li>
            ))}
          </ul>
        )}
        {beaten > 0 && <p>{countText(beaten, 'set')} {cut ? 'held or beat' : 'beat'} last time.</p>}
        <dl className="grid w-full grid-cols-3 panel py-3">
          {stats.map(([value, label]) => (
            <div key={label} className="flex flex-col-reverse">
              <dt className="text-sm text-soft">{label}</dt>
              <dd className="font-display text-xl font-bold">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mb-1 w-full space-y-2.5">
          <Button className="w-full" onClick={onClose}>Back to home</Button>
          {session.exercises.length > 0 && !fromRoutine && <Button tone="plain" className="w-full" onClick={() => navigate('/routines/new', { state: { draft: draftFrom(session) } })}>Save as routine</Button>}
        </div>
      </div>
    </Sheet>
  )
}
