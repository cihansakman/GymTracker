import { weekDates } from '../lib/dates'
import { useWaiting } from '../lib/waiting'
import { Card, Skeleton } from './ui'

const times = (n, render) => Array.from({ length: n }, (_, i) => render(i))
const Line = ({ className }) => <Skeleton className={`h-4 !rounded-md ${className}`} />

/** Home in outline: the real cards with their titles, so that nothing jumps when the numbers arrive. */
export default function HomeSkeleton() {
  useWaiting()
  const month = new Date().toLocaleDateString('en-GB', { month: 'long' })
  return (
    <div>
      <span className="sr-only">Loading your overview</span>
      <div aria-hidden className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        <div className="space-y-4">
          <Card title="This week">
            <Skeleton className="h-9 w-32" />
            <div className="mt-4 grid grid-cols-7 gap-1.5">{weekDates().map((d) => <Skeleton key={d} className="aspect-square" />)}</div>
            <Line className="mt-6 w-3/5" />
          </Card>
          <Card title={month}>
            <div className="grid grid-cols-7 justify-items-center gap-y-5 py-2">{times(28, (i) => <Skeleton key={i} className="size-9 !rounded-[10px]" />)}</div>
          </Card>
        </div>
        <div className="space-y-4">
          <Card title={`${month} so far`}>
            <div className="grid grid-cols-2 gap-5">{times(4, (i) => <div key={i} className="space-y-2.5"><Line className="w-1/2" /><Skeleton className="h-7 w-3/4" /></div>)}</div>
          </Card>
          <Card title="Last 8 weeks">
            <div className="flex h-40 items-end gap-3">{[55, 80, 50, 65, 75, 90, 85, 30].map((h, i) => <Skeleton key={i} className="flex-1 !rounded-md" style={{ height: `${h}%` }} />)}</div>
          </Card>
        </div>
        <div className="grid items-start gap-4 md:col-span-2 md:grid-cols-2 xl:col-span-1 xl:grid-cols-1">
          <Card title="Muscle balance"><div className="space-y-4">{[90, 80, 70, 55, 40].map((w) => <Skeleton key={w} className="h-5 !rounded-md" style={{ width: `${w}%` }} />)}</div></Card>
          <Card title="Recent records"><div className="space-y-5">{times(4, (i) => <div key={i} className="flex justify-between gap-8"><Line className="w-1/2" /><Line className="w-1/4" /></div>)}</div></Card>
        </div>
      </div>
    </div>
  )
}
