import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { NextIcon } from '../components/icons'
import { CategoryPicker, MoodPicker } from '../components/Pickers'
import RoutineText from '../components/RoutineText'
import { Button, ErrorNote, Loading, PageHeader, Sheet, Skeleton, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { localDate } from '../lib/dates'
import { useAction, useLoad } from '../lib/hooks'
import { useGym } from '../state/gym'

const SHOWN = 4

export default function Start() {
  const { categories, active, error, refresh, syncActive } = useGym()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const routines = useLoad(() => api.get('/routines'), [])
  const [mood, setMood] = useState(null)
  const [picked, setPicked] = useState([])

  const start = useAction(async (body) => {
    let session
    try {
      session = await api.post('/sessions', { date: localDate(), ...body })
    } catch (e) {
      // One is already open: started on another device, or by a request whose answer got lost.
      session = e.status === 409 ? await api.get('/sessions/active') : null
      if (!session) throw e
    }
    syncActive(session)
    navigate(`/sessions/${session.id}`, { replace: true })
  })

  if (active && !start.busy) return <Navigate to={`/sessions/${active.id}`} replace />
  const missing = !mood && !picked.length ? 'Pick a mood and a category' : !mood ? 'Pick a mood' : !picked.length ? 'Pick a category' : null
  const chosen = routines.data?.find((r) => String(r.id) === params.get('routine'))
  const choose = (id) => {
    start.setError(null)
    setParams(id ? { routine: id } : {}, { replace: true })
  }
  const has = routines.data?.length > 0

  return (
    <main className="page pt-safe pb-32 lg:max-w-[60rem]">
      <PageHeader title="New session" back="/" />
      {error && !categories && <ErrorNote onRetry={refresh}>{error}</ErrorNote>}
      {!categories && !error && <Loading />}
      {categories && (
        <>
          {routines.loading && !routines.data && <Skeleton className="mb-7 h-28" />}
          <ErrorNote onRetry={routines.reload}>{routines.error && `Your routines did not load. ${routines.error}`}</ErrorNote>
          {has && (
            <section className="mb-7">
              <header className="mb-1 flex items-center justify-between">
                <h2 className="text-xl">Start a routine</h2>
                <Link to="/routines" className="flex min-h-11 items-center gap-0.5 font-semibold text-ink">{routines.data.length > SHOWN ? `All ${routines.data.length}` : 'Edit'}<NextIcon className="size-4" /></Link>
              </header>
              <ul className="grid gap-3 lg:grid-cols-2">
                {routines.data.slice(0, SHOWN).map((r) => (
                  <li key={r.id}>
                    <button type="button" onClick={() => choose(r.id)} className="key block h-full w-full rounded-2xl border border-line bg-card p-4 text-left"><RoutineText routine={r} /></button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {has && <h2 className="mb-3 text-xl">Or a free session</h2>}
          <div className="grid gap-6 lg:grid-cols-2 lg:gap-10">
            <section>
              <h2 className={has ? 'mb-2 text-[1.05rem]' : 'mb-3 text-xl'}>How do you feel?</h2>
              <MoodPicker value={mood} onChange={setMood} />
            </section>
            <section>
              <h2 className={has ? 'mb-2 text-[1.05rem]' : 'mb-3 text-xl'}>What are you training?</h2>
              <CategoryPicker categories={categories} value={picked} onChange={setPicked} />
            </section>
          </div>
          <div className="mt-6 flex flex-wrap justify-center gap-x-6">
            <Link to="/past" className="flex min-h-12 items-center font-semibold text-ink underline underline-offset-4">Log a past workout</Link>
            {routines.data && !has && <Link to="/routines/new" className="flex min-h-12 items-center font-semibold text-ink underline underline-offset-4">Create a routine</Link>}
          </div>
          {(!has || mood || picked.length > 0) && (
            <div className="bottom-bar">
              <div className="page pb-safe space-y-2 pt-2.5">
                <ErrorNote>{!chosen && start.error}</ErrorNote>
                <Button className="w-full" busy={start.busy} disabled={!!missing} onClick={() => start.run({ mood, category_ids: picked })}>{missing || (start.error ? 'Try again' : 'Start session')}</Button>
              </div>
            </div>
          )}
          {chosen && (
            <Sheet title={`${chosen.name}: how do you feel?`} onClose={() => choose(null)}>
              <MoodPicker value={null} onChange={(m) => start.run({ mood: m, routine_id: chosen.id })} />
              <div aria-live="polite" className="min-h-14 py-2 text-center text-[0.95rem] text-soft">
                {start.busy ? <span className="inline-flex items-center gap-2 py-2"><Spinner className="size-5" />Starting</span> : start.error ? <ErrorNote>{`Not started. ${start.error} Tap a mood to try again.`}</ErrorNote> : <p className="py-2">Tap one and your session starts.</p>}
              </div>
            </Sheet>
          )}
        </>
      )}
    </main>
  )
}
