import { Link } from 'react-router-dom'
import { PlusIcon } from '../components/icons'
import RoutineText from '../components/RoutineText'
import { EmptyCard, ErrorNote, PageHeader, SkeletonCards } from '../components/ui'
import { api } from '../lib/api'
import { useLoad } from '../lib/hooks'
import { useGym } from '../state/gym'

const key = 'key flex min-h-12 items-center justify-center gap-2 rounded-2xl px-4 font-display text-lg font-semibold'
const solid = 'bg-main text-white [--edge:var(--color-main-deep)]'

export default function Routines() {
  const { active } = useGym()
  const { data, error, reload } = useLoad(() => api.get('/routines'), [])
  return (
    <>
      <PageHeader title="Routines">
        {data?.length > 0 && <Link to="/routines/new" className={`${key} ${solid} !min-h-11 !text-base`}><PlusIcon className="size-5" />New</Link>}
      </PageHeader>
      <ErrorNote onRetry={reload}>{error}</ErrorNote>
      {!data && !error && <SkeletonCards label="Loading routines" heights={['h-44', 'h-44']} />}
      {data?.length === 0 && (
        <EmptyCard title="Your usual workout, one tap away" action={{ to: '/routines/new', label: 'Create a routine' }}>
          <p>Put the exercises you usually do together in a routine. Starting it fills your session, with last time's sets next to each one.</p>
          <p>A finished session can be saved as a routine too.</p>
        </EmptyCard>
      )}
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data?.map((r) => (
          <li key={r.id} className="flex flex-col justify-between gap-4 rounded-2xl border border-line bg-card p-4">
            <RoutineText routine={r} />
            <div className="grid grid-cols-2 gap-2.5">
              <Link to={`/routines/${r.id}`} aria-label={`Edit ${r.name}`} className={`${key} border border-line bg-card`}>Edit</Link>
              {active ? <Link to={`/sessions/${active.id}`} className={`${key} bg-butter [--edge:#b98b1f]`}>Session open</Link> : <Link to={`/start?routine=${r.id}`} aria-label={`Start ${r.name}`} className={`${key} ${solid}`}>Start</Link>}
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
