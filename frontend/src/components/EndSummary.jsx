import { m, useReducedMotion } from 'framer-motion'
import { formatLength } from '../lib/dates'
import Animal from './Animal'
import { CategoryTags } from './Plates'
import { Button, Sheet } from './ui'

// Fixed pixel confetti: [x, y], relative to the animal.
const BITS = [[-130, -60], [-95, -110], [-50, -135], [10, -145], [60, -125], [105, -95], [135, -45], [-140, 15], [140, 25], [-110, 75], [115, 80]]
const COLORS = ['#f5cf6b', '#2b6a66', '#d8584a', '#f09a3a', '#8b7fa6']

const cheer = (sets) => (sets === 0 ? 'You showed up. That counts.' : sets < 10 ? 'Short and solid.' : sets < 20 ? 'That was proper work.' : 'That was a big one.')

export default function EndSummary({ session, onClose }) {
  const reduced = useReducedMotion()
  const sets = session.exercises.reduce((n, e) => n + e.sets.length, 0)
  const stats = [
    [formatLength(session), 'Time'],
    [session.exercises.length, 'Exercises'],
    [sets, 'Sets'],
  ]
  return (
    <Sheet title="Session done" onClose={onClose}>
      <div className="flex flex-col items-center gap-4 overflow-hidden pt-6 text-center">
        <div className="relative">
          {!reduced && BITS.map(([x, y], i) => (
            <m.span
              key={i}
              aria-hidden
              className="absolute top-1/2 left-1/2 size-2.5"
              style={{ background: COLORS[i % COLORS.length] }}
              initial={{ x: 0, y: 0, opacity: 1 }}
              animate={{ x, y: y + 20, opacity: [1, 1, 0] }}
              transition={{ duration: 0.9, delay: 0.12, ease: 'easeOut' }}
            />
          ))}
          <m.div className="relative" initial={{ scale: 0.7 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 16 }}>
            <Animal mood={session.mood || 'strong'} className="size-32" />
          </m.div>
        </div>
        <p className="font-display text-2xl font-bold">{cheer(sets)}</p>
        <CategoryTags categories={session.categories} className="justify-center" />
        <dl className="grid w-full grid-cols-3 rounded-2xl border border-line bg-card py-3">
          {stats.map(([value, label]) => (
            <div key={label} className="flex flex-col-reverse">
              <dt className="text-sm text-soft">{label}</dt>
              <dd className="font-display text-xl font-bold">{value}</dd>
            </div>
          ))}
        </dl>
        <Button className="mb-1 w-full" onClick={onClose}>Back to calendar</Button>
      </div>
    </Sheet>
  )
}
