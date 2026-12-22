import { workingSets } from './coach'

export const MAX_EXERCISES = 30

/** A new routine made of what was done in a session. An exercise done twice is kept once. */
export function draftFrom(session) {
  const exercises = []
  for (const { exercise, target_sets, sets } of session.exercises) {
    if (exercises.length < MAX_EXERCISES && !exercises.some((e) => e.exercise.id === exercise.id)) {
      exercises.push({ exercise, target_sets: target_sets ?? (Math.min(20, workingSets(sets).length) || null) })
    }
  }
  return { name: session.categories.map((c) => c.name).join(' and ').slice(0, 60), categories: session.categories, exercises }
}

/** Swap an item with its neighbour. */
export function moveItem(list, index, by) {
  const next = [...list]
  ;[next[index], next[index + by]] = [next[index + by], next[index]]
  return next
}

/** Target sets go 1 to 20; below 1 there is no target. */
export const stepTarget = (target, by) => Math.min(20, (target ?? 0) + by) || null
