import { m } from 'framer-motion'
import { ANIMALS, MOODS } from '../lib/animals'
import Animal from './Animal'
import { CheckIcon } from './icons'
import Plates from './Plates'

const picked = 'border-main bg-main-pale [--edge:var(--color-main)]'
const idle = 'border-line bg-card'

/** A second tap on the chosen mood takes it back: `onChange(null)`. */
export function MoodPicker({ value, onChange }) {
  return (
    <div role="group" aria-label="Mood" className="grid grid-cols-3 gap-2.5">
      {MOODS.map((mood) => (
        <button
          key={mood}
          type="button"
          aria-pressed={value === mood}
          onClick={() => onChange(value === mood ? null : mood)}
          className={`key flex flex-col items-center rounded-2xl border-2 p-2 pb-1.5 ${value === mood ? picked : idle}`}
        >
          <m.span className="block" animate={{ scale: value === mood ? [1, 1.12, 1] : 1 }} transition={{ duration: 0.22 }}>
            <Animal mood={mood} className="size-18" still={!!value && value !== mood} />
          </m.span>
          <span className="mt-1 font-display text-[1.05rem] font-semibold">{ANIMALS[mood].label}</span>
        </button>
      ))}
    </div>
  )
}

export function CategoryPicker({ categories, value, onChange }) {
  const toggle = (id) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id])
  return (
    <div role="group" aria-label="Categories" className="grid grid-cols-2 gap-2.5">
      {categories.map((c) => {
        const on = value.includes(c.id)
        return (
          <button
            key={c.id}
            type="button"
            aria-pressed={on}
            onClick={() => toggle(c.id)}
            className={`key flex min-h-12 items-center gap-2.5 rounded-xl border-2 px-3 text-left font-semibold ${on ? picked : idle}`}
          >
            <Plates categories={[c]} className="h-7 w-4" />
            <span className="min-w-0 flex-1">{c.name}</span>
            {on && <CheckIcon className="size-5 text-main" />}
          </button>
        )
      })}
    </div>
  )
}
