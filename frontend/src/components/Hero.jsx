import { Link } from 'react-router-dom'
import { countText } from '../lib/stats'
import Animal from './Animal'
import { CheckIcon, PencilIcon } from './icons'
import { Skeleton } from './ui'
import WeekStamps from './WeekStamps'

/** The top of Home. The animal looks over the edge of this week, which waits for `week` while it loads. */
export default function Hero({ title, phase, mood, week, streak, empty = false }) {
  return (
    <section className="hero">
      <div className="flex min-h-26 items-end">
        <div className="min-w-0 flex-1 self-center py-3 pl-1.5">
          <h1 className="text-[1.7rem] leading-[1.1] break-words">{title}</h1>
          <p className="mt-1">{phase}</p>
        </div>
        <Animal mood={mood} bare className="-mr-3 size-26" />
      </div>
      <div className="relative rounded-[1.25rem] bg-card p-3">
        {week ? <Week week={week} streak={streak} empty={empty} /> : <WeekOutline />}
      </div>
    </section>
  )
}

function Week({ week, streak, empty }) {
  const left = week.goal - week.days_trained
  return (
    <>
      <WeekStamps trained={week.dates} showRest={!empty} />
      <div className="mt-1 flex min-h-11 items-center justify-between gap-3">
        <Link to="/profile" aria-label={`${week.days_trained} of ${countText(week.goal, 'day')}. Edit goal`} className="flex min-h-11 items-center gap-1.5 whitespace-nowrap">
          <span className="flex items-baseline gap-1.5"><span className="font-display text-3xl leading-none font-bold">{week.days_trained}</span><span className="font-display text-lg font-semibold text-soft">of {countText(week.goal, 'day')}</span></span>
          <PencilIcon className="size-3.5 text-soft/70" />
        </Link>
        {empty ? <p className="text-right text-sm leading-snug text-soft">Each training day gets the animal of your mood.</p>
          : streak > 1 ? <p className="flex items-center gap-1 rounded-lg bg-butter-pale px-2.5 py-1 text-[0.95rem] font-semibold">{left <= 0 && <CheckIcon className="size-4" />}{countText(streak, 'week')} in a row</p>
            : left <= 0 ? <p className="flex items-center gap-1 rounded-lg bg-butter px-2.5 py-1 text-[0.95rem] font-semibold"><CheckIcon className="size-4" />Goal met</p>
              : <p className="text-[0.95rem] text-soft">{left} more by Sunday</p>}
      </div>
    </>
  )
}

const WeekOutline = () => (
  <div aria-hidden>
    <div className="grid grid-cols-7 gap-1.5">{Array.from({ length: 7 }, (_, i) => <Skeleton key={i} className="aspect-square" />)}</div>
    <Skeleton className="mt-9 mb-1.5 h-7 w-32" />
  </div>
)

/** The same shape before anything is known, not even the name. */
export const HeroOutline = () => (
  <section className="hero">
    <div className="flex min-h-26 flex-col justify-center gap-3 pl-1.5"><Skeleton className="h-7 w-52 opacity-60" /><Skeleton className="h-4 w-28 opacity-60" /></div>
    <div className="rounded-[1.25rem] bg-card p-3"><WeekOutline /></div>
  </section>
)
