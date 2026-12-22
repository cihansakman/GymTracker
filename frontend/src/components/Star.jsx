import { m } from 'framer-motion'
import { useFavorite } from '../state/favorites'
import { StarIcon } from './icons'

export default function Star({ exercise, className = '' }) {
  const [on, toggle] = useFavorite(exercise)
  return (
    <button type="button" aria-pressed={!!on} aria-label={`Favourite: ${exercise.name}`} onClick={toggle} className={`grid size-12 shrink-0 place-items-center rounded-xl text-soft active:bg-oat-deep ${className}`}>
      <m.span key={String(on)} initial={{ scale: 0.75 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}>
        <StarIcon filled={on} />
      </m.span>
    </button>
  )
}
