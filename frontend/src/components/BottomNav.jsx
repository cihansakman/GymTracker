import { Link, NavLink } from 'react-router-dom'
import { useGym } from '../state/gym'
import { CalendarIcon, PersonIcon } from './icons'

const tab = ({ isActive }) =>
  `grid min-h-13 w-18 shrink-0 place-items-center rounded-xl text-[0.8rem] font-semibold ${isActive ? 'text-pine-deep' : 'text-soft'}`

export default function BottomNav() {
  const { active } = useGym()
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-oat pb-[max(env(safe-area-inset-bottom),0.5rem)]">
      <div className="page flex items-center gap-2 pt-2.5">
        <NavLink to="/" end className={tab}><CalendarIcon />Calendar</NavLink>
        <Link
          to={active ? `/sessions/${active.id}` : '/start'}
          className="key flex min-h-13 flex-1 items-center justify-center rounded-2xl bg-pine font-display text-lg font-semibold text-white [--edge:var(--color-pine-deep)]"
        >
          {active ? 'Continue session' : 'Start session'}
        </Link>
        <NavLink to="/profile" className={tab}><PersonIcon />Profile</NavLink>
      </div>
    </nav>
  )
}
