import { expect, it } from 'vitest'
import { draftFrom, moveItem, stepTarget } from './routines'

it('drafts a routine from a session', () => {
  const item = (id, target_sets, sets) => ({ exercise: { id }, target_sets, sets: Array(sets).fill({ is_warmup: false }).concat({ is_warmup: true }) })
  const draft = draftFrom({ categories: [{ name: 'Chest' }, { name: 'Arms' }], exercises: [item(1, 4, 2), item(2, null, 3), item(3, null, 0), item(1, null, 1)] })
  expect(draft.name).toBe('Chest and Arms')
  expect(draft.exercises.map((e) => [e.exercise.id, e.target_sets])).toEqual([[1, 4], [2, 3], [3, null]])
})

it('reorders and steps', () => {
  expect(moveItem(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b'])
  expect([stepTarget(null, 1), stepTarget(1, -1), stepTarget(20, 1), stepTarget(3, -1)]).toEqual([1, null, 20, 2])
})
