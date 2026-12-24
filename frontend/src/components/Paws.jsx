import { Link } from 'react-router-dom'
import { countText } from '../lib/stats'
import { NextIcon, PawIcon } from './icons'

const signed = (n) => `${n < 0 ? '−' : '+'}${Math.abs(n)}`

/** "9 paws", or "−1 paw" with a real minus sign */
export const pawText = (n) => `${n < 0 ? '−' : ''}${countText(Math.abs(n), 'paw')}`
/** The same for what was won or lost: "+9 paws" */
export const pawChange = (n) => `${n > 0 ? '+' : ''}${pawText(n)}`
const toneOf = (n) => (n < 0 ? 'bg-oat-deep text-soft' : 'bg-main-pale text-main-deep')

/** "+9" with a paw, for what one exercise or day earned. Lost paws are grey, not alarming. */
export function PawBadge({ paws, className = '' }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-0.5 font-display text-base font-semibold tabular-nums ${toneOf(paws)} ${className}`}>
      <PawIcon className="size-4" /><span aria-hidden>{signed(paws)}</span><span className="sr-only">{pawChange(paws)}</span>
    </span>
  )
}

/** The paws of one day inside a small paw, for the calendar. */
export const DayPaw = ({ paws }) => (
  <svg aria-hidden viewBox="0 0 28 25" className={`day-paw mt-px h-4.75 w-[1.33rem] shrink-0 ${paws < 0 ? 'lost' : ''}`}>
    <ellipse cx="3.700" cy="10" rx="2.500" ry="3.300" transform="rotate(-20 3.7 10)" />
    <ellipse cx="10" cy="4.200" rx="2.700" ry="3.600" />
    <ellipse cx="18" cy="4.200" rx="2.700" ry="3.600" />
    <ellipse cx="24.300" cy="10" rx="2.500" ry="3.300" transform="rotate(20 24.3 10)" />
    <path d="M14 8.600c-4.600 0-8.900 4.700-8.900 9.700 0 3.700 2.500 5.700 5 5.700 1.600 0 2.500-.5 3.900-.5s2.300.5 3.900.5c2.500 0 5-2 5-5.700 0-5-4.300-9.700-8.900-9.700z" />
    <text x="14" y="20.200" textAnchor="middle">{`${paws < 0 ? '−' : ''}${Math.abs(paws)}`}</text>
  </svg>
)

/** The paws of a whole session, leading to the page that explains them. */
export function SessionPaws({ paws }) {
  return (
    <Link to="/paws" className={`flex min-h-12 w-full items-center gap-2.5 rounded-xl px-3.5 text-left ${toneOf(paws)}`}>
      <PawIcon className="size-6" />
      <span className="min-w-0 flex-1 font-display text-lg font-bold">{pawChange(paws)}</span>
      <span className="text-[0.95rem] font-semibold">How paws work</span><NextIcon className="-ml-1.5 size-4" />
    </Link>
  )
}
