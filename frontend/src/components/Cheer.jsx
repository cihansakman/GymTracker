import { useEffect } from 'react'
import { AnimatePresence, m, useReducedMotion } from 'framer-motion'
import Animal from './Animal'

// Fixed pixel confetti: [x, y], relative to the animal.
const BITS = [[-130, -60], [-95, -110], [-50, -135], [10, -145], [60, -125], [105, -95], [135, -45], [-140, 15], [140, 25], [-110, 75], [115, 80]]
const COLORS = ['#f5cf6b', 'var(--color-ink)', '#d8584a', '#f09a3a', '#8b7fa6']

/** The mood animal, popping up with confetti around it. */
export function Cheer({ mood, className = 'size-32', spread = 1 }) {
  const reduced = useReducedMotion()
  return (
    <div className="relative shrink-0">
      {!reduced && BITS.map(([x, y], i) => (
        <m.span
          key={i}
          aria-hidden
          className="absolute top-1/2 left-1/2 size-2.5"
          style={{ background: COLORS[i % COLORS.length] }}
          initial={{ x: 0, y: 0, opacity: 1 }}
          animate={{ x: x * spread, y: (y + 20) * spread, opacity: [1, 1, 0] }}
          transition={{ duration: 0.9, delay: 0.12, ease: 'easeOut' }}
        />
      ))}
      <m.div className="relative" initial={{ scale: 0.7 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 16 }}>
        <Animal mood={mood || 'strong'} className={className} />
      </m.div>
    </div>
  )
}

/** A record, shown for a moment above everything without taking a tap. `record` is { id, name, text } or null. */
export function RecordMoment({ record, mood, onDone }) {
  useEffect(() => {
    if (!record) return undefined
    const id = setTimeout(onDone, 2800)
    return () => clearTimeout(id)
  }, [record, onDone])
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+0.75rem)] z-30 flex justify-center px-4 lg:left-60">
      <AnimatePresence>
        {record && (
          <m.div key={record.id} initial={{ opacity: 0, y: -24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="flex w-full max-w-[28rem] items-center gap-4 rounded-3xl border-2 border-[#b98b1f] bg-butter p-3 pr-5 shadow-[0_10px_30px_rgb(45_34_48/0.3)]">
            <Cheer mood={mood} className="size-20" spread={0.8} />
            <p className="min-w-0">
              <span className="block font-display text-[1.7rem] leading-tight font-bold">New record</span>
              <span className="block font-display text-xl font-semibold">{record.text}</span>
              <span className="block truncate text-[0.95rem]">{record.name}</span>
            </p>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  )
}
