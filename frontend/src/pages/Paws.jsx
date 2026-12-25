import { useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { PawBadge } from '../components/Paws'
import { NextIcon, PawIcon } from '../components/icons'
import { Card, ErrorNote, PageHeader, Skeleton } from '../components/ui'
import { api, query } from '../lib/api'
import { localDate, parseDate } from '../lib/dates'
import { useLoad, useOnVisible } from '../lib/hooks'
import { hidePawsIntro } from '../lib/paws'

const monthName = (date, year = 'numeric') => parseDate(date).toLocaleDateString('en-GB', { month: 'long', year })

export default function Paws() {
  const today = localDate()
  const { data: months, error, reload } = useLoad(() => api.get(`/stats/paws?${query({ today })}`), [today])
  useOnVisible(reload)
  useEffect(hidePawsIntro, [])
  const navigate = useNavigate()
  const back = useLocation().key === 'default' ? undefined : () => navigate(-1)
  const [now, ...past] = months ?? []
  const most = Math.max(1, ...(months ?? []).map((m) => m.paws))

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="Paws" back="/" onBack={back} />
      <ErrorNote onRetry={reload}>{error}</ErrorNote>
      {!months && !error && <Skeleton className="h-48" />}
      {now && (
        <Card title={monthName(now.month, undefined)}>
          <p className="flex items-center gap-3">
            <span className="grid size-14 place-items-center rounded-2xl bg-main-pale text-main"><PawIcon className="size-8" /></span>
            <span><span className="font-display text-4xl leading-none font-bold">{String(now.paws).replace('-', '−')}</span> <span className="font-display text-xl font-semibold text-soft">{Math.abs(now.paws) === 1 ? 'paw' : 'paws'} so far</span></span>
          </p>
          {now.exercises.length > 0 ? (
            <ul className="mt-3 divide-y divide-line border-t border-line">
              {now.exercises.map((e) => (
                <li key={e.exercise_id}>
                  <Link to={`/progress/${e.exercise_id}`} className="flex min-h-12 items-center gap-3 py-1.5">
                    <span className="min-w-0 flex-1 leading-snug">{e.name}</span><PawBadge paws={e.paws} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-soft">Beat your best of the last 8 weeks on any exercise and the first ones land here.</p>}
        </Card>
      )}
      {past.length > 0 && (
        <Card title="Past months">
          <ul className="-my-1.5">
            {past.map((m) => (
              <li key={m.month}>
                <Link to={`/recap/${m.month.slice(0, 7)}`} className="grid min-h-11 grid-cols-[8.5rem_1fr_auto] items-center gap-2 text-[0.95rem]">
                  <span>{monthName(m.month)}</span>
                  <span className="flex items-center gap-2">
                    {m.paws > 0 && <span className="h-5 rounded-r-[4px] bg-main/75" style={{ width: `${(m.paws / most) * 80}%` }} />}
                    <span className="font-display font-semibold tabular-nums">{String(m.paws).replace('-', '−')}</span>
                  </span>
                  <NextIcon className="size-4 text-soft" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <HowItWorks />
    </div>
  )
}

const EXAMPLES = [
  ['20 kg × 12, 10, 8', '22.5 kg × 10, 8, 8', 9],
  ['20 kg × 10, 10, 10', '20 kg × 11, 11, 11', 3],
  ['Pull-ups 8, 8, 8', 'Pull-ups 9, 9, 9', 3],
  ['20 kg × 10, 10, 10', '17.5 kg × 10, 10, 10', -8],
]

const Part = ({ title, children }) => (
  <div>
    <h3 className="text-[1.05rem]">{title}</h3>
    <div className="mt-0.5 leading-relaxed">{children}</div>
  </div>
)

function HowItWorks() {
  return (
    <Card title="How paws work">
      <div className="space-y-4">
        <p className="text-[1.05rem] leading-relaxed"><strong>You only compete with yourself.</strong> Lift more kg, do more reps, or find a good mix of both, and you earn paws. One paw means about 1% stronger than your best of the last 8 weeks.</p>
        <div>
          <h3 className="text-[1.05rem]">For example</h3>
          <ul className="mt-1.5 divide-y divide-line rounded-xl bg-oat px-3">
            {EXAMPLES.map(([before, after, paws]) => (
              <li key={after} className="flex items-center gap-3 py-2">
                <span className="min-w-0 flex-1 leading-snug"><span className="block text-[0.95rem] text-soft">{before}</span><span className="sr-only">, then </span><span className="block font-semibold">{after}</span></span>
                <PawBadge paws={paws} />
              </li>
            ))}
          </ul>
        </div>
        <Part title="Kg and reps count together">Both go into an estimate of the most you could lift once. More kg with a few reps less can still be a step up. Reps above 12 count half, and a big jump in kg with only two or three reps earns nothing, so there is no reason to rush the weight.</Part>
        <Part title="Extra sets earn nothing extra">Your three best sets count. Three or four sets at the same kg and reps give the same paws. Doing fewer sets than last time gives fewer, so skipping the tiring ones never pays. Warm-ups are left out.</Part>
        <Part title="When you lose paws">A little less than your best is normal and costs nothing. Ending clearly below it, more than about two reps on every set, takes some paws away. They show in grey once the session has ended. Staying at that level costs nothing more, and working your way back returns them. So a light week is no loss in the end.</Part>
        <Part title="No paws is fine too">Many good sessions change nothing. Progress gets slower the longer you train, and holding your level is worth something in itself.</Part>
        <Part title="First time, cutting, no weights">The first time on an exercise, or the first after 8 weeks away, sets your mark. While you are cutting, matching last time earns 1 paw. Pull-ups and other bodyweight exercises include your body weight, and planks count by time. Cardio does not earn paws yet.</Part>
        <Part title="Every month starts at zero">Your months stay here to look back on. An exercise can win or lose up to 10 paws per session.</Part>
        <details className="rounded-xl bg-oat px-3">
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Why it works this way</summary>
          <div className="space-y-2 pb-3 text-[0.95rem] leading-relaxed">
            <p>In small studies, <Source href="https://pmc.ncbi.nlm.nih.gov/articles/PMC9528903/">adding kg and adding reps worked about equally well</Source>, so both earn paws.</p>
            <p>About <Source href="https://pmc.ncbi.nlm.nih.gov/articles/PMC9070879/">one rep of difference between two days is normal</Source>. That is why you are compared with 8 weeks and not only with last time.</p>
            <p>People go to the gym a little more <Source href="https://faculty.wharton.upenn.edu/wp-content/uploads/2014/06/Dai_Fresh_Start_2014_Mgmt_Sci.pdf">at the start of a month</Source>, so a fresh start can help.</p>
            <p>Paws are a friendly estimate, not a measurement. The 8 weeks and the limits are our own choice.</p>
          </div>
        </details>
      </div>
    </Card>
  )
}

const Source = ({ href, children }) => <a href={href} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-2">{children}</a>
