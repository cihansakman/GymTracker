import Animal from '../components/Animal'
import { BalanceCard, ContinueBanner, GoalCard, Insights, MonthCard, PhasePrompt, RecordsCard, WeeksCard, WeightCard, Welcome } from '../components/HomeCards'
import MonthCalendar from '../components/MonthCalendar'
import HomeSkeleton from '../components/HomeSkeleton'
import { ErrorNote } from '../components/ui'
import { api, query } from '../lib/api'
import { localDate, weekDates } from '../lib/dates'
import { useLoad, useOnVisible } from '../lib/hooks'
import { phaseText } from '../lib/phases'
import { useAuth } from '../state/auth'
import { useGym } from '../state/gym'

function greeting(hour) {
  return hour < 5 ? 'Good night' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
}

const daysBack = (n) => {
  const d = new Date()
  return localDate(new Date(d.getFullYear(), d.getMonth(), d.getDate() - n))
}

export default function Home() {
  const { user } = useAuth()
  const { categories, active, error: gymError, refresh } = useGym()
  const today = localDate()
  const { data, error, reload } = useLoad(async () => {
    const [stats, recent] = await Promise.all([
      api.get(`/stats/overview?${query({ today })}`),
      api.get(`/sessions?${query({ from: daysBack(60), to: today })}`),
    ])
    return { today, stats, mood: recent.findLast((s) => s.mood)?.mood }
  }, [today], 'home')
  useOnVisible(reload)

  const retry = () => {
    reload()
    refresh()
  }
  const problem = error || gymError
  // Numbers saved in another week or month would be wrong under today's titles.
  const current = data && weekDates(data.today)[0] === weekDates(today)[0] && data.today.slice(0, 7) === today.slice(0, 7)
  const stats = current ? data.stats : undefined
  const empty = stats?.total_sessions === 0
  const phase = phaseText(user, today)

  return (
    <div className="space-y-4">
      <header className="flex items-center gap-3.5">
        <Animal mood={active?.mood || data?.mood || 'strong'} className="size-16" />
        <div className="min-w-0 flex-1">
          <h1 className="text-[1.75rem] leading-tight break-words">{greeting(new Date().getHours())}, {user.name}</h1>
          <p className="text-soft">{phase || 'No phase set yet'}</p>
        </div>
      </header>
      <ErrorNote onRetry={retry}>{problem}</ErrorNote>
      {active && <ContinueBanner session={active} onExpired={retry} />}

      {(!stats || !categories) && !problem && <HomeSkeleton />}

      {stats && categories && empty && (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <div className="space-y-4">
            <Welcome hasBody={!!stats.body} active={active} />
            {!user.phase && <PhasePrompt />}
          </div>
          <div className="space-y-4">
            <GoalCard week={stats.week} streak={0} empty />
            <MonthCalendar categories={categories} />
          </div>
        </div>
      )}

      {stats && categories && !empty && (
        <>
          <Insights insights={stats.insights} active={active} />
          {!user.phase && <PhasePrompt />}
          <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
            <div className="space-y-4">
              <GoalCard week={stats.week} streak={stats.streak_weeks} />
              <MonthCalendar categories={categories} />
            </div>
            <div className="space-y-4">
              <MonthCard month={stats.month} />
              <WeeksCard weeks={stats.weeks} />
              <WeightCard body={stats.body} />
            </div>
            <div className="grid items-start gap-4 md:col-span-2 md:grid-cols-2 xl:col-span-1 xl:grid-cols-1">
              <BalanceCard trained={stats.categories} categories={categories} />
              <RecordsCard records={stats.records} />
            </div>
          </div>
        </>
      )}
    </div>
  )
}
