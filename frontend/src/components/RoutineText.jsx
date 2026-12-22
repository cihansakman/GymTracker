import { localDate } from '../lib/dates'
import { agoText } from '../lib/stats'
import Plates from './Plates'

/** Name, contents and last use of a routine. */
export default function RoutineText({ routine }) {
  return (
    <span className="block min-w-0">
      <span className="flex items-center gap-3">
        <span className="min-w-0 flex-1 font-display text-[1.3rem] leading-tight font-bold break-words">{routine.name}</span>
        <Plates categories={routine.categories} className="h-7 w-12" />
      </span>
      <span className="mt-1 line-clamp-2 leading-snug">{routine.exercises.map((e) => e.exercise.name).join(', ')}</span>
      <span className="mt-1 block text-[0.95rem] text-soft">{routine.last_used_on ? `Last used ${agoText(routine.last_used_on, localDate())}` : 'Not used yet'}</span>
    </span>
  )
}
