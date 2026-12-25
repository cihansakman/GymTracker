import { useWaiting } from '../lib/waiting'
import { HeroOutline } from './Hero'
import { Skeleton } from './ui'

/** Home in outline, so that nothing jumps when the numbers arrive. `hero` is for before the user is known. */
export default function HomeSkeleton({ hero = true }) {
  useWaiting()
  const month = new Date().toLocaleDateString('en-GB', { month: 'long' })
  return (
    <div>
      <span className="sr-only">Loading your overview</span>
      <div aria-hidden className="home-grid">
        <div className="space-y-4">
          {hero && <HeroOutline />}
          <div className="flex gap-3 panel p-3"><Skeleton className="size-10" /><div className="flex-1 space-y-2.5 py-1"><Skeleton className="h-4 w-2/3 !rounded-md" /><Skeleton className="h-4 !rounded-md" /><Skeleton className="h-4 w-1/2 !rounded-md" /></div></div>
        </div>
        <div className="panel p-4 md:row-span-2">
          <h2 className="mb-4 text-[1.2rem] leading-tight">{month}</h2>
          <div className="grid grid-cols-7 justify-items-center gap-y-7 py-3">{Array.from({ length: 35 }, (_, i) => <Skeleton key={i} className="size-7.5 !rounded-[9px]" />)}</div>
        </div>
        <div className="grid grid-cols-2 gap-3"><Skeleton className="h-32 !rounded-3xl" /><Skeleton className="h-32 !rounded-3xl" /></div>
      </div>
    </div>
  )
}
