import { m } from 'framer-motion'
import { BAR_ROWS, MASCOT } from '../lib/app'
import Animal, { PixelArt } from './Animal'

// The bar here runs across the whole page, so the mascot leaves its own plates at home.
const LIFTER = { ...MASCOT, rows: MASCOT.rows.map((r) => r.replace(/^b|p/gi, '.')) }
const [barTop, barEnd] = BAR_ROWS.map((row) => row / MASCOT.rows.length)

const rise = (order) => ({ initial: { y: '100%' }, animate: { y: 0 }, transition: { duration: 0.28, delay: 0.05 * order, ease: 'easeOut' } })
const share = (n) => `calc(var(--size) * ${n})`

const Plates = ({ className }) => (
  <span className={`absolute flex -translate-y-1/2 items-center gap-1 ${className}`} style={{ top: share((barTop + barEnd) / 2) }}>
    <span className="w-6 rounded-md bg-main lg:w-9" style={{ height: share(0.62) }} />
    <span className="w-4 rounded-md bg-[#d8d2c5] lg:w-6" style={{ height: share(0.44) }} />
  </span>
)

/**
 * The gorilla lifts a bar that spans its container, friends look over it. The bar is the lower edge of the
 * coloured panel above: only the hands reach below. Set `--size` (the gorilla) with a class.
 */
export default function Lineup({ left, right, className = '' }) {
  // One friend on each side of a narrow page. The last one is drawn up to the plates, as the raven has no far side.
  const friends = (moods, side, main) => (
    <div className={`flex min-w-0 flex-1 items-end ${side}`}>
      {moods.map((mood, i) => (
        <m.span key={mood} {...rise(i + 1)} className={`shrink-0 ${mood === main ? 'block' : 'hidden xl:block'}`} style={{ width: share(0.42), height: share(0.42) }}>
          <Animal mood={mood} bare className="size-full" />
        </m.span>
      ))}
    </div>
  )
  return (
    <div aria-hidden className={`relative ${className}`} style={{ height: share(barEnd) }}>
      <div className="absolute inset-0 flex items-end overflow-hidden px-9 lg:px-20" style={{ paddingBottom: share(0.035) }}>
        {friends(left, 'justify-evenly', left[0])}
        <span className="shrink-0" style={{ width: share(0.8) }} />
        {friends(right, right.includes('beast') ? 'justify-end gap-[14%]' : 'justify-evenly', right.at(-1))}
      </div>
      <span className="absolute inset-x-0" style={{ top: share(barTop), height: share(barEnd - barTop), background: MASCOT.colors.b }} />
      <Plates className="left-2 lg:left-6" />
      <Plates className="right-2 flex-row-reverse lg:right-6" />
      <span className="absolute top-0 left-1/2 -translate-x-1/2" style={{ width: 'var(--size)', height: 'var(--size)' }}>
        <PixelArt art={LIFTER} bare className="size-full" />
      </span>
    </div>
  )
}
