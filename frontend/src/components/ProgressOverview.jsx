import { api, query } from '../lib/api'
import { localDate } from '../lib/dates'
import { useLoad, useOnVisible } from '../lib/hooks'
import { useGym } from '../state/gym'
import { BalanceCard, MonthCard, RecordsCard, WeeksCard, WeightCard } from './HomeCards'
import { ErrorNote, SkeletonCards } from './ui'

/** The charts and totals over all exercises. */
export default function ProgressOverview() {
  const { categories, error: gymError, refresh } = useGym()
  const today = localDate()
  const { data: stats, error, reload } = useLoad(() => api.get(`/stats/overview?${query({ today })}`), [today])
  useOnVisible(reload)
  const problem = error || gymError
  const ready = stats && categories
  return (
    <>
      <ErrorNote onRetry={() => { reload(); refresh() }}>{problem}</ErrorNote>
      {!ready && !problem && <SkeletonCards label="Loading your progress" heights={['h-52', 'h-80', 'h-64']} />}
      {ready && (
        <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
          <div className="space-y-4"><MonthCard month={stats.month} /><WeightCard body={stats.body} /></div>
          <div className="space-y-4"><WeeksCard weeks={stats.weeks} /><BalanceCard trained={stats.categories} categories={categories} /></div>
          <RecordsCard records={stats.records} />
        </div>
      )}
    </>
  )
}
