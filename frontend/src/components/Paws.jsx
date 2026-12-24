import { Link } from 'react-router-dom'
import { countText } from '../lib/stats'
import { NextIcon, PawIcon } from './icons'

export const pawText = (n) => countText(n, 'paw')

/** "+9" with a paw, for what one exercise or day earned. */
export function PawBadge({ paws, className = '' }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-lg bg-main-pale px-2 py-0.5 font-display text-base font-semibold text-main-deep tabular-nums ${className}`}>
      <PawIcon className="size-4" /><span className="sr-only">earned </span>+{paws}<span className="sr-only"> {paws === 1 ? 'paw' : 'paws'}</span>
    </span>
  )
}

/** The paws of a whole session, leading to the page that explains them. */
export function SessionPaws({ paws }) {
  return (
    <Link to="/paws" className="flex min-h-12 w-full items-center gap-2.5 rounded-xl bg-main-pale px-3.5 text-left text-main-deep">
      <PawIcon className="size-6" />
      <span className="min-w-0 flex-1 font-display text-lg font-bold">+{pawText(paws)}</span>
      <span className="text-[0.95rem] font-semibold">How paws work</span><NextIcon className="-ml-1.5 size-4" />
    </Link>
  )
}
