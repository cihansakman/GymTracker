import { formatClock } from './dates'
import { DUMBBELL_STEP, WEIGHT_STEP, formatDistance, formatKg } from './sets'
import { countText } from './stats'

// Comparing sets: what to try next, whether a set beat last time, and whether it is a record.

const round = (n) => Number(n.toFixed(2))
const load = (s) => s.weight_kg ?? 0
const e1rm = (s) => (s.reps === 1 ? s.weight_kg : (s.weight_kg * (30 + s.reps)) / 30)

export const workingSets = (sets) => sets.filter((s) => !s.is_warmup)

const values = (set, changes = {}) => ({
  weight_kg: set.weight_kg, reps: set.reps, duration_s: set.duration_s, distance_m: set.distance_m, is_warmup: false, ...changes,
})

/**
 * A small step up from the matching set of last time. In a cut the goal is to hold it.
 * Weights go up once 10 reps were reached, with fewer reps to make room for it.
 */
export function nextTarget(type, last, { cut = false, step = WEIGHT_STEP } = {}) {
  if (cut) return values(last)
  if (type === 'weight_reps') {
    return last.reps >= 10
      ? values(last, { weight_kg: round(last.weight_kg + step), reps: Math.max(8, last.reps - 4) })
      : values(last, { reps: last.reps + 1 })
  }
  if (type === 'bodyweight_reps') return values(last, { reps: last.reps + 1 })
  if (type === 'duration') return values(last, { duration_s: last.duration_s + (last.duration_s <= 60 ? 5 : 10) })
  if (last.distance_m == null) return values(last, { duration_s: last.duration_s + 60 })
  return values(last, { distance_m: last.distance_m + Math.max(50, Math.round((last.distance_m * 0.02) / 50) * 50) })
}

/** 1 when set `a` is better than `b`, 0 when they are equal, -1 when it is not better or cannot be compared. */
export function compareSets(type, a, b) {
  const both = (x, y) => (x[0] === y[0] && x[1] === y[1] ? 0 : x[0] >= y[0] && x[1] >= y[1] ? 1 : -1)
  if (type === 'weight_reps') {
    const plain = both([a.weight_kg, a.reps], [b.weight_kg, b.reps])
    if (plain >= 0) return plain
    const goal = nextTarget(type, b, { step: DUMBBELL_STEP }) // the smallest step counts for every exercise
    const reachedGoal = a.weight_kg >= goal.weight_kg && a.reps >= goal.reps
    return reachedGoal || (a.reps <= 12 && b.reps <= 12 && e1rm(a) > e1rm(b) + 0.005) ? 1 : -1
  }
  if (type === 'bodyweight_reps') return both([load(a), a.reps], [load(b), b.reps])
  if (type === 'duration') return both([load(a), a.duration_s], [load(b), b.duration_s])
  if ((a.distance_m == null) !== (b.distance_m == null)) return -1
  if (a.distance_m == null) return Math.sign(a.duration_s - b.duration_s)
  // Further counts, and so does the same distance in less time.
  return Math.sign(a.distance_m - b.distance_m) || Math.sign(b.duration_s - a.duration_s)
}

/** Records are judged like the statistics do: weights by estimated max, up to 12 reps. */
function outranks(type, set, best) {
  if (type === 'weight_reps' && best.reps <= 12) return set.reps <= 12 && e1rm(set) > e1rm(best) + 0.005
  if (type === 'weight_reps') return set.weight_kg >= best.weight_kg && compareSets(type, set, best) > 0
  return compareSets(type, set, best) > 0
}

/**
 * For every logged set: the working set of last time with the same number, and a mark.
 * record: better than every earlier session and every earlier set of this one. beat / held: against last time.
 */
export function setMarks(type, sets, previous, best, { cut = false } = {}) {
  const done = []
  return sets.map((set) => {
    if (set.is_warmup) return { last: null, mark: null }
    const last = previous?.sets[done.length] ?? null
    const record = best && outranks(type, set, best) && done.every((s) => outranks(type, set, s))
    done.push(set)
    const result = last ? compareSets(type, set, last) : -1
    return { last, mark: record ? 'record' : result > 0 ? 'beat' : result === 0 && cut ? 'held' : null }
  })
}

/** The best working set of a list, or null. */
export function bestSet(type, sets) {
  return workingSets(sets).reduce((top, s) => (!top || (type === 'weight_reps' ? outranks(type, s, top) : compareSets(type, s, top) > 0) ? s : top), null)
}

/** The exercises as shown: in the order chosen by hand, or else see latestFirst. */
export const shownOrder = ({ arranged, exercises }) => (arranged ? exercises : latestFirst(exercises))

/** Exercises added by hand come first, the latest on top. Those of a routine follow in their planned order. */
export const latestFirst = (exercises) => [...exercises.filter((e) => !e.target_sets).reverse(), ...exercises.filter((e) => e.target_sets)]

export const workingCount = (session) => session.exercises.reduce((n, e) => n + workingSets(e.sets).length, 0)

export const isDone = (item) => !!item.target_sets && workingSets(item.sets).length >= item.target_sets

/** "2 of 4 sets", "3 sets", or nothing yet */
export function progressText({ sets, target_sets: target }) {
  const n = workingSets(sets).length
  if (target) return `${n} of ${countText(target, 'set')}`
  return n ? countText(n, 'set') : sets.length ? 'warmed up' : ''
}

/** Progress as shown on a card. Once the session ended, an exercise added by hand is done with the sets it has. */
export function progressBadge(item, logging) {
  if (logging || item.target_sets) return { text: progressText(item), done: isDone(item) }
  const n = workingSets(item.sets).length
  return { text: n ? `${n} of ${countText(n, 'set')}` : '', done: n > 0 }
}

/** The one number that sums up an exercise: its top weight, reps, time or distance. */
export function topText(type, sets) {
  const max = (key) => Math.max(...workingSets(sets).map((s) => s[key] ?? 0))
  if (!workingSets(sets).length) return ''
  if (type === 'weight_reps') return formatKg(max('weight_kg'))
  if (type === 'bodyweight_reps') return countText(max('reps'), 'rep')
  return type === 'distance_duration' && max('distance_m') ? formatDistance(max('distance_m')) : formatClock(max('duration_s'))
}

/** Which exercise to open first: the one being worked on, or the next one once its target is reached. */
export function pickFocus(exercises) {
  // The exercise with the newest set, wherever it was moved to.
  const newest = (e) => Math.max(...e.sets.map((s) => s.id ?? 0))
  const current = exercises.filter((e) => e.sets.length).reduce((a, b) => (a && newest(a) > newest(b) ? a : b), null)
  if (!current) return exercises[0]?.id ?? null
  if (!isDone(current)) return current.id
  return (exercises.find((e) => !isDone(e) && !e.sets.length) || current).id
}
