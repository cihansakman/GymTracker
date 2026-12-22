import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { CategoryPicker, MoodPicker } from '../components/Pickers'
import { Button, ErrorNote, Loading, PageHeader } from '../components/ui'
import { api } from '../lib/api'
import { localDate } from '../lib/dates'
import { useAction } from '../lib/hooks'
import { useGym } from '../state/gym'

export default function Start() {
  const { categories, active, error, refresh, syncActive } = useGym()
  const navigate = useNavigate()
  const [mood, setMood] = useState(null)
  const [picked, setPicked] = useState([])

  const start = useAction(async () => {
    let session
    try {
      session = await api.post('/sessions', { date: localDate(), mood, category_ids: picked })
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

  return (
    <main className="page pt-safe pb-32">
      <PageHeader title="How do you feel?" back="/" />
      {error && !categories && <ErrorNote onRetry={refresh}>{error}</ErrorNote>}
      {!categories && !error && <Loading />}
      {categories && (
        <>
          <MoodPicker value={mood} onChange={setMood} />
          <h2 className="mt-6 mb-3 text-2xl">What are you training?</h2>
          <CategoryPicker categories={categories} value={picked} onChange={setPicked} />
          <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-oat">
            <div className="page pb-safe space-y-2 pt-2.5">
              <ErrorNote>{start.error}</ErrorNote>
              <Button className="w-full" busy={start.busy} disabled={!!missing} onClick={() => start.run()}>{missing || (start.error ? 'Try again' : 'Start session')}</Button>
            </div>
          </div>
        </>
      )}
    </main>
  )
}
