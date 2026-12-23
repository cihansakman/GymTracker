import { Link, NavLink } from 'react-router-dom'
import { APP_NAME } from '../lib/app'
import { localDate } from '../lib/dates'
import { phaseText } from '../lib/phases'
import { useAuth } from '../state/auth'
import { useGym } from '../state/gym'
import { HomeIcon, ListIcon, MailIcon, PeopleIcon, PersonIcon, PlayIcon, PlusIcon, TapeIcon, TrendIcon } from './icons'

const MAIN = [
  { to: '/', label: 'Home', Icon: HomeIcon },
  { to: '/progress', label: 'Progress', Icon: TrendIcon },
  { to: '/body', label: 'Body', Icon: TapeIcon },
  { to: '/profile', label: 'Profile', Icon: PersonIcon },
]
const ADMIN = [
  { to: '/invites', label: 'Invites', Icon: MailIcon },
  { to: '/users', label: 'Users', Icon: PeopleIcon },
]

const useStart = () => {
  const active = useGym()?.active // there is no gym yet while the account loads
  return active ? { to: `/sessions/${active.id}`, label: 'Continue', long: 'Continue session', Icon: PlayIcon, running: true } : { to: '/start', label: 'Start', long: 'Start session', Icon: PlusIcon }
}
const startTone = (running) => (running ? 'bg-butter text-ink [--edge:#b98b1f]' : 'bg-main text-white [--edge:var(--color-main-deep)]')

function Tab({ to, label, Icon }) {
  return (
    <NavLink to={to} end={to === '/'} className="group flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl text-[0.8rem] font-semibold text-soft aria-[current=page]:text-main-deep">
      <span className="relative grid h-7.5 w-13 place-items-center">
        <span className="absolute inset-0 scale-x-50 rounded-full bg-main-pale opacity-0 transition duration-200 group-aria-[current=page]:scale-x-100 group-aria-[current=page]:opacity-100" />
        <Icon className="relative size-6" />
      </span>
      {label}
    </NavLink>
  )
}

export function BottomNav() {
  const start = useStart()
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-card pb-[max(env(safe-area-inset-bottom),0.25rem)] lg:hidden">
      <div className="mx-auto grid max-w-[34rem] grid-cols-5 px-1 pt-1">
        {MAIN.slice(0, 2).map((item) => <Tab key={item.to} {...item} />)}
        <Link to={start.to} aria-label={start.long} className="flex flex-col items-center justify-end pb-1 text-[0.8rem] font-bold">
          <span className={`key -mt-7 mb-1.5 grid size-15 place-items-center rounded-[1.35rem] ring-5 ring-oat ${startTone(start.running)}`}><start.Icon className="size-7" /></span>
          {start.label}
        </Link>
        {MAIN.slice(2).map((item) => <Tab key={item.to} {...item} />)}
      </div>
    </nav>
  )
}

function SideLink({ to, label, Icon }) {
  return (
    <NavLink to={to} end={to === '/'} className="group relative flex min-h-12 items-center gap-3 rounded-xl px-3 font-semibold text-soft transition-colors hover:bg-oat aria-[current=page]:bg-main-pale aria-[current=page]:text-main-deep">
      <span className="absolute left-0 h-6 w-1 scale-y-0 rounded-full bg-main transition-transform duration-200 group-aria-[current=page]:scale-y-100" />
      <Icon />
      {label}
    </NavLink>
  )
}

export function Sidebar() {
  const { user } = useAuth()
  const start = useStart()
  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col overflow-y-auto border-r border-line bg-card p-4 lg:flex">
      <Link to="/" className="mb-6 flex items-center gap-3 rounded-xl font-display text-xl font-bold">
        <img src="/icon-192.png" alt="" className="size-11 rounded-xl [image-rendering:pixelated]" />
        {APP_NAME}
      </Link>
      <Link to={start.to} className={`key mb-6 flex min-h-13 shrink-0 items-center justify-center gap-2 rounded-2xl font-display text-lg font-semibold ${startTone(start.running)}`}>
        <start.Icon className="size-5" />{start.long}
      </Link>
      <nav aria-label="Main" className="space-y-1">
        {[...MAIN.slice(0, 2), { to: '/routines', label: 'Routines', Icon: ListIcon }, ...MAIN.slice(2)].map((item) => <SideLink key={item.to} {...item} />)}
        {user.is_admin && (
          <>
            <p className="px-3 pt-6 pb-1 text-sm font-semibold text-soft">Admin</p>
            {ADMIN.map((item) => <SideLink key={item.to} {...item} />)}
          </>
        )}
      </nav>
      <div className="mt-auto border-t border-line pt-4">
        <p className="truncate px-3 font-semibold">{user.name}</p>
        <p className="truncate px-3 text-sm text-soft">{phaseText(user, localDate()) || user.email}</p>
      </div>
    </aside>
  )
}
