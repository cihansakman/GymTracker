import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { chip } from '../components/ExerciseBrowser'
import { MinusIcon, PlusIcon } from '../components/icons'
import { CategoryPicker, MoodPicker } from '../components/Pickers'
import Plates from '../components/Plates'
import { Button, DateField, ErrorNote, Field, IconButton, Loading, PageHeader } from '../components/ui'
import { api } from '../lib/api'
import { isoLocal, localDate, parseDate } from '../lib/dates'
import { useAction, useLoad } from '../lib/hooks'
import { minutesText } from '../lib/stats'
import { useGym } from '../state/gym'

const MAX_MINUTES = 360

function twoYearsAgo() {
  const d = new Date()
  return localDate(new Date(d.getFullYear() - 2, d.getMonth(), d.getDate() + 1))
}

/** 18:00, or an hour ago when that is still to come today. */
function usualStart(date) {
  const now = new Date()
  if (date !== localDate(now) || now.getHours() >= 19) return '18:00'
  const ago = new Date(Math.max(now - 3600000, parseDate(date)))
  return `${String(ago.getHours()).padStart(2, '0')}:${String(ago.getMinutes()).padStart(2, '0')}`
}

export default function PastWorkout() {
  const { categories, error, refresh } = useGym()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const routines = useLoad(() => api.get('/routines'), [])
  const [date, setDate] = useState(() => (/^\d{4}-\d\d-\d\d$/.test(params.get('date')) ? params.get('date') : localDate(new Date(Date.now() - 86400000))))
  const [time, setTime] = useState(() => usualStart(date))
  const [minutes, setMinutes] = useState(60)
  const [mood, setMood] = useState(null)
  const [routine, setRoutine] = useState(null)
  const [picked, setPicked] = useState([])

  const earliest = twoYearsAgo()
  const problem =
    !date || !time ? 'Pick a date and a time'
    : date < earliest ? 'Pick a day in the last two years'
    : new Date(isoLocal(date, time, minutes)) > new Date() ? 'That would end in the future'
    : !routine && !picked.length ? 'Pick what you trained' : null

  const save = useAction(async () => {
    const body = {
      date, started_at: isoLocal(date, time), ended_at: isoLocal(date, time, minutes),
      ...(mood && { mood }), ...(routine ? { routine_id: routine } : { category_ids: picked }),
    }
    let session
    try {
      session = await api.post('/sessions/past', body)
    } catch (e) {
      // Without an answer it may have been saved all the same. Look before asking for a second one.
      const same = (s) => new Date(s.started_at).getTime() === new Date(body.started_at).getTime() && s.ended_at && new Date(s.ended_at).getTime() === new Date(body.ended_at).getTime()
      session = e.uncertain ? (await api.get(`/sessions?from=${date}&to=${date}`).catch(() => [])).find(same) : null
      if (!session) throw e
    }
    navigate(`/sessions/${session.id}`, { replace: true, state: { filling: true } })
  })

  return (
    <main className="page pt-safe pb-32 lg:max-w-[60rem]">
      <PageHeader title="Log a past workout" back="/" />
      {error && !categories && <ErrorNote onRetry={refresh}>{error}</ErrorNote>}
      {!categories && !error && <Loading />}
      {categories && (
        <div className="grid gap-6 lg:grid-cols-2 lg:gap-10">
          <div className="space-y-6">
            <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-3">
              <DateField label="Day" value={date} min={earliest} max={localDate()} onChange={(e) => setDate(e.target.value)} />
              <Field label="Started at" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
            <div role="group" aria-label="Length">
              <p className="mb-1.5 font-semibold">How long?</p>
              <div className="flex h-14 items-center justify-between rounded-xl border border-line bg-card px-1.5">
                <IconButton label="5 minutes less" className="text-ink" disabled={minutes <= 5} onClick={() => setMinutes(minutes - 5)}><MinusIcon /></IconButton>
                <span aria-live="polite" className="font-display text-[1.3rem] font-semibold tabular-nums">{minutesText(minutes)}</span>
                <IconButton label="5 minutes more" className="text-ink" disabled={minutes >= MAX_MINUTES} onClick={() => setMinutes(minutes + 5)}><PlusIcon /></IconButton>
              </div>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {[30, 45, 60, 90].map((m) => <button key={m} type="button" aria-pressed={minutes === m} onClick={() => setMinutes(m)} className={`${chip(minutes === m)} justify-center !px-1`}>{m} min</button>)}
              </div>
            </div>
            <section>
              <h2 className="mb-2 text-xl">What did you train?</h2>
              {routines.data?.length > 0 && (
                <div role="group" aria-label="Routine" className="mb-3 flex flex-wrap gap-2">
                  {routines.data.map((r) => (
                    <button key={r.id} type="button" aria-pressed={routine === r.id} onClick={() => setRoutine(routine === r.id ? null : r.id)} className={`${chip(routine === r.id)} max-w-full`}>
                      <Plates categories={r.categories} className="h-5 w-7" /><span className="truncate">{r.name}</span>
                    </button>
                  ))}
                </div>
              )}
              {!routine && <CategoryPicker categories={categories} value={picked} onChange={setPicked} />}
            </section>
          </div>
          <section>
            <h2 className="mb-2 text-xl">How did you feel? <span className="font-sans text-base font-normal text-soft">(optional)</span></h2>
            <MoodPicker value={mood} onChange={(m) => setMood(mood === m ? null : m)} />
          </section>
        </div>
      )}
      <div className="bottom-bar">
        <div className="page pb-safe space-y-2 pt-2.5">
          <ErrorNote>{save.error && `Not saved. ${save.error}`}</ErrorNote>
          <Button className="w-full" busy={save.busy} disabled={!!problem || !categories} onClick={() => save.run()}>{problem || (save.error ? 'Try again' : 'Next: fill in the sets')}</Button>
        </div>
      </div>
    </main>
  )
}
