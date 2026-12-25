import { useState } from 'react'
import { api } from '../lib/api'
import { useAction, useLoad } from '../lib/hooks'
import { countText } from '../lib/stats'
import { exerciseMeta } from './ExerciseInfo'
import ExercisePicker from './ExercisePicker'
import { SearchIcon, StarIcon, SwapIcon } from './icons'
import { Button, Choice, ErrorNote, Sheet, SkeletonCards, Spinner } from './ui'

/**
 * Another exercise in the place of `item`, for a taken machine or a wrong pick.
 * `onSwap(exercise, moveSets)` rejects when it fails. `used` are the ids already in the session.
 */
export default function SwapSheet({ item, live, used, onSwap, onClose }) {
  const { exercise, sets } = item
  // During the workout a machine is taken, afterwards the wrong exercise was picked.
  const [move, setMove] = useState(!live)
  const [searching, setSearching] = useState(false)
  const [picked, setPicked] = useState(null)
  const { data, error, reload } = useLoad(() => api.get(`/exercises/${exercise.id}/alternatives?limit=24`), [exercise.id])
  const moving = sets.length > 0 && move
  const swap = useAction(async (other) => {
    setPicked(other.id)
    await onSwap(other, moving)
  })
  const list = (data ?? []).filter((e) => !used.includes(e.id) && (!moving || e.tracking_type === exercise.tracking_type)).slice(0, 10)

  return (
    <Sheet title={`Swap ${exercise.name}`} onClose={onClose}>
      <div className="space-y-4 pb-1">
        {sets.length > 0 && (
          <div className="space-y-2">
            <Choice label="What happens to the logged sets" value={move ? 'move' : 'keep'} onChange={(id) => setMove(id === 'move')} options={[['keep', 'Only the next sets'], ['move', 'All sets']]} />
            <p className="text-[0.95rem] text-soft">{move ? `The ${countText(sets.length, 'logged set')} ${sets.length === 1 ? 'moves' : 'move'} to the new exercise, for when you picked the wrong one.` : `${countText(sets.length, 'logged set')} ${sets.length === 1 ? 'stays' : 'stay'} with ${exercise.name}. The new exercise comes next to it.`}</p>
          </div>
        )}
        <ErrorNote>{swap.error && `Not swapped. ${swap.error}`}</ErrorNote>
        <ErrorNote onRetry={reload}>{error}</ErrorNote>
        {!data && !error && <SkeletonCards label="Loading similar exercises" heights={Array(5).fill('h-12')} className="space-y-3" />}
        {list.length > 0 && (
          <section aria-label="Similar exercises">
            <h3 className="mb-1.5 text-[1.05rem]">Trains the same muscles</h3>
            <ul className="divide-y divide-line overflow-hidden panel">
              {list.map((e) => (
                <li key={e.id}>
                  <button type="button" disabled={swap.busy} aria-label={`Swap for ${e.name}`} onClick={() => swap.run(e)} className="flex min-h-15 w-full items-center gap-3 px-3.5 py-2 text-left active:bg-oat-deep">
                    <span className="min-w-0 flex-1">
                      <span className="block leading-snug font-semibold">{e.name}</span>
                      <span className="block truncate text-sm text-soft">{exerciseMeta(e)}</span>
                    </span>
                    {e.is_favorite && <StarIcon filled className="size-4" />}
                    {swap.busy && picked === e.id ? <Spinner className="size-5" /> : <SwapIcon className="size-5 text-soft" />}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {data && !list.length && <p className="text-soft">Nothing similar found. Pick one from the whole list.</p>}
      </div>
      <div className="sheet-footer"><Button tone="plain" className="w-full" onClick={() => setSearching(true)}><SearchIcon className="size-5" />Search all exercises</Button></div>
      {searching && <ExercisePicker title="Swap for" failed="Not swapped" chosen={[]} onAdd={(e) => onSwap(e, moving)} onClose={() => setSearching(false)} />}
    </Sheet>
  )
}
