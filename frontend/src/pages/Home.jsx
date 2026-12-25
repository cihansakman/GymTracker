import Hero from '../components/Hero'
import { ContinueBanner, Insights, MonthTiles, PawsIntro, PhasePrompt, RecapCard, Welcome } from '../components/HomeCards'
import MonthCalendar from '../components/MonthCalendar'
import HomeSkeleton from '../components/HomeSkeleton'
import { ErrorNote } from '../components/ui'
import { api, query } from '../lib/api'
import { localDate } from '../lib/dates'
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
    return { stats, recent, mood: recent.findLast((s) => s.mood)?.mood }
  }, [today])
  useOnVisible(reload)

  const retry = () => {
    reload()
    refresh()
  }
  const problem = error || gymError
  const stats = data?.stats
  const empty = stats?.total_sessions === 0
  const ready = stats && categories
  const hero = <Hero title={`${greeting(new Date().getHours())}, ${user.name}`} phase={phaseText(user, today) || 'No phase set yet'} mood={active?.mood || data?.mood || 'strong'} week={stats?.week} streak={stats?.streak_weeks} empty={empty} />
  const notes = (
    <>
      <ErrorNote onRetry={retry}>{problem}</ErrorNote>
      {active && <ContinueBanner session={active} onExpired={retry} />}
    </>
  )

  return (
    <div className="space-y-4">
      {!ready && <>{hero}{notes}</>}
      {!ready && !problem && <HomeSkeleton hero={false} />}
      {ready && (
        <div className="home-grid">
          <div className="space-y-4">
            {hero}
            {notes}
            {empty ? <Welcome hasBody={!!stats.body} active={active} /> : (
              <>
                <RecapCard sessions={data.recent} />
                <PawsIntro />
                <Insights insights={stats.insights} active={active} />
              </>
            )}
            {!user.phase && <PhasePrompt />}
          </div>
          <div className="md:row-span-2"><MonthCalendar categories={categories} /></div>
          {!empty && <MonthTiles month={stats.month} />}
        </div>
      )}
    </div>
  )
}
