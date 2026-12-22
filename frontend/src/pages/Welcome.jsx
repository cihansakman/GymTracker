import { Link } from 'react-router-dom'
import { CheckIcon } from '../components/icons'
import Lineup from '../components/Lineup'
import { APP_NAME } from '../lib/app'

const button = 'key flex min-h-14 items-center justify-center rounded-2xl px-6 font-display text-lg font-semibold'

const BENEFITS = [
  { title: 'Beat last time', text: 'Your previous sets sit right next to today’s, with a small target to go for.', Picture: Target },
  { title: 'Start in two taps', text: 'Save your usual workouts as routines and begin with everything filled in.', Picture: Routine },
  { title: 'See it add up', text: 'Every exercise gets a chart, and every new best gets a cheer.', Picture: Chart },
]

/** What signed-out visitors see first. */
export default function Welcome() {
  return (
    <main className="flex min-h-dvh flex-col">
      <header className="flex flex-col bg-butter pt-safe lg:min-h-[66dvh] lg:justify-between lg:pt-14">
        <div className="mx-auto w-full max-w-[76rem] px-5 pt-3 lg:grid lg:grid-cols-[auto_minmax(0,26rem)] lg:items-center lg:justify-between lg:gap-16 lg:px-10 lg:pt-0">
          <h1 className="text-[clamp(4rem,24vw,13rem)] leading-[0.85] tracking-tight lg:text-[clamp(8rem,13vw,12.5rem)]">{APP_NAME}</h1>
          <div>
            <p className="mt-4 text-[1.2rem] leading-snug font-medium md:text-2xl lg:mt-0">The gym log that remembers your last workout and helps you beat it.</p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:mt-7">
              <Link to="/login" className={`${button} bg-main text-white [--edge:var(--color-main-deep)]`}>Sign in</Link>
              <Link to="/signup" className={`${button} bg-card whitespace-nowrap [--edge:#cfa53a]`}>I have an invite code</Link>
            </div>
          </div>
        </div>
        <Lineup left={['energetic', 'calm']} right={['sore', 'beast']} className="mt-6 [--size:11.75rem] md:[--size:17rem] lg:[--size:20rem]" />
      </header>

      <ul className="pb-safe mx-auto grid w-full max-w-[76rem] flex-1 content-start gap-3 px-5 pt-14 md:grid-cols-3 md:pt-22 md:gap-5 lg:px-10 lg:content-center lg:pt-20 lg:pb-10">
        {BENEFITS.map(({ title, text, Picture }) => (
          <li key={title} className="flex items-center gap-4 rounded-2xl bg-card p-4 shadow-[0_1px_2px_rgb(45_34_48/0.1),0_6px_18px_rgb(45_34_48/0.06)] md:flex-col md:items-stretch md:p-5">
            <div aria-hidden className="grid h-22 w-28 shrink-0 place-items-center rounded-xl bg-oat p-2.5 md:h-32 md:w-full">
              <Picture />
            </div>
            <div>
              <h2 className="text-[1.3rem] leading-tight">{title}</h2>
              <p className="mt-1 text-[0.95rem] leading-snug text-soft md:text-base">{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </main>
  )
}

function Target() {
  const row = 'flex items-center justify-between rounded-lg px-2 py-1 font-display font-semibold whitespace-nowrap tabular-nums'
  return (
    <div className="w-full max-w-52 space-y-1.5 text-[0.95rem] md:text-lg">
      <p className={`${row} text-soft`}>60 kg × 8</p>
      <p className={`${row} bg-butter`}>60 kg × 9<CheckIcon className="hidden size-5 md:block" /></p>
    </div>
  )
}

function Routine() {
  return (
    <div className="w-full max-w-52 rounded-lg bg-card p-2 shadow-[0_1px_3px_rgb(45_34_48/0.15)]">
      <p className="font-display text-[0.95rem] leading-tight font-bold md:text-lg">Push day</p>
      {['w-full', 'w-4/5', 'w-3/5'].map((w) => <span key={w} className={`mt-1.5 block h-1.5 rounded-full bg-oat-deep ${w}`} />)}
    </div>
  )
}

function Chart() {
  return (
    <div className="flex h-full w-full max-w-44 items-end justify-between gap-1.5">
      {[38, 46, 43, 60, 72, 100].map((h, i, all) => <span key={h} className={`flex-1 rounded-t ${i === all.length - 1 ? 'bg-main' : 'bg-mute/60'}`} style={{ height: `${h}%` }} />)}
    </div>
  )
}
