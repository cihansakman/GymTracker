import { formatClock, parseDate } from './dates'
import { formatDistance } from './sets'

const number = (n, decimals = 0) => Number(n).toLocaleString('en-GB', { maximumFractionDigits: decimals })

export const kgText = (n, decimals = 1) => `${number(n, decimals)} kg`
export const countText = (n, word) => `${number(n)} ${word}${n === 1 ? '' : 's'}`

/** 12400 -> "12.4k", for axes only */
export const compact = (n) => (Math.abs(n) >= 10000 ? `${number(n / 1000, 1)}k` : number(n, 1))

/** Signed difference with a real minus sign: "+1.2 kg", "−3", "no change" */
export function formatChange(delta, unit = '', decimals = 1) {
  const text = number(Math.abs(delta), decimals)
  if (text === '0') return 'no change'
  return `${delta > 0 ? '+' : '−'}${text}${unit && ` ${unit}`}`
}

/** 95 -> "1 h 35 min" */
export function minutesText(min) {
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  return [h && `${number(h)} h`, (m || !h) && `${m} min`].filter(Boolean).join(' ')
}

export const shortDay = (date, withYear = false) =>
  parseDate(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(withYear && { year: 'numeric' }) })

/** "today", "yesterday", "5 days ago", then the date */
export function agoText(date, today) {
  const days = Math.round((parseDate(today) - parseDate(date)) / 86400000)
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  return days < 14 ? `${days} days ago` : shortDay(date, date.slice(0, 4) !== today.slice(0, 4))
}

const METRICS = {
  e1rm: { label: 'Est. max', key: 'e1rm_kg', format: (v) => kgText(v), axis: compact },
  top: { label: 'Top weight', key: 'top_weight_kg', format: (v) => kgText(v, 2), axis: compact },
  volume: { label: 'Volume', key: 'volume_kg', format: (v) => kgText(v, 0), axis: compact },
  reps: { label: 'Reps', key: 'reps', format: (v) => countText(v, 'rep'), axis: compact },
  time: { label: 'Time', key: 'duration_s', format: formatClock, axis: formatClock },
  distance: { label: 'Distance', key: 'distance_m', format: formatDistance, axis: (m) => `${number(m / 1000, 1)} km` },
}
const BY_TYPE = {
  weight_reps: ['e1rm', 'top', 'volume'],
  bodyweight_reps: ['reps', 'top'],
  duration: ['time', 'top'],
  distance_duration: ['distance', 'time'],
}

/** The measures worth charting for an exercise: those of its type that hold any value. */
export const metricsFor = (type, points) =>
  BY_TYPE[type].map((id) => ({ id, ...METRICS[id] })).filter((m) => points.some((p) => p[m.key] != null))

/** Short text for a BestSet, whichever values it has. */
export function bestText(best) {
  if (!best) return 'No working sets yet'
  if (best.duration_s != null) {
    return [best.distance_m != null && formatDistance(best.distance_m), formatClock(best.duration_s), best.weight_kg && kgText(best.weight_kg, 2)].filter(Boolean).join(' · ')
  }
  if (best.weight_kg == null) return countText(best.reps, 'rep')
  if (best.weight_kg < 0) return `${kgText(-best.weight_kg, 2)} assist × ${best.reps}`
  return `${kgText(best.weight_kg, 2)} × ${best.reps}`
}
