import { api } from '../lib/api'
import { useLoad } from '../lib/hooks'
import { TRACKING_TYPES } from '../lib/sets'
import Star from './Star'
import { ErrorNote, Loading, Sheet } from './ui'

export const exerciseMeta = (e) => {
  const text = [e.equipment !== 'other' && e.equipment, ...e.primary_muscles.slice(0, 2)].filter(Boolean).join(', ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export default function ExerciseInfo({ exercise, onClose }) {
  const { data, error, reload } = useLoad(() => api.get(`/exercises/${exercise.id}`), [exercise.id])
  const facts = [
    ['Equipment', exercise.equipment],
    ['Works', exercise.primary_muscles.join(', ')],
    ['Also works', exercise.secondary_muscles.join(', ')],
    ['Logged as', TRACKING_TYPES.find((t) => t.id === exercise.tracking_type)?.label],
  ].filter(([, v]) => v)
  return (
    <Sheet title={exercise.name} onClose={onClose}>
      <div className="flex items-start gap-2 pb-4">
      <dl className="grid flex-1 grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {facts.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-soft">{k}</dt>
            <dd className="first-letter:uppercase">{v}</dd>
          </div>
        ))}
      </dl>
      <Star exercise={exercise} className="-mt-2 -mr-2" />
      </div>
      <ErrorNote onRetry={reload}>{error}</ErrorNote>
      {!data && !error && <Loading label="Loading instructions" />}
      {data && (data.instructions.length ? (
        <ol className="list-decimal space-y-2.5 pb-3 pl-6 leading-relaxed marker:font-semibold marker:text-pine">
          {data.instructions.map((step, i) => <li key={i} className="pl-1">{step}</li>)}
        </ol>
      ) : (
        <p className="pb-3 text-soft">There are no written instructions for this one.</p>
      ))}
    </Sheet>
  )
}
