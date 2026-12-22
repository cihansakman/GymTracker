import { expect, it } from 'vitest'
import { labelIndexes, nearestIndex, niceTicks, scale } from './chart'

it('niceTicks covers the data with round steps', () => {
  expect(niceTicks(0, 9300)).toEqual([0, 2500, 5000, 7500, 10000])
  expect(niceTicks(81.2, 84.9)).toEqual([81, 82, 83, 84, 85])
  expect(niceTicks(0, 1)).toEqual([0, 0.25, 0.5, 0.75, 1])
  for (const [lo, hi] of [[0, 3], [59.5, 60.1], [100, 100], [0, 0], [-15, 10], [0.1, 0.3]]) {
    const t = niceTicks(lo, hi)
    expect(t[0]).toBeLessThanOrEqual(lo)
    expect(t.at(-1)).toBeGreaterThanOrEqual(hi)
    expect(t.length).toBeGreaterThan(1)
    expect(t.length).toBeLessThan(8)
  }
})

it('scale maps, inverts, and centres a single value', () => {
  expect(scale(0, 10, 100, 0)(2.5)).toBe(75)
  expect(scale(5, 5, 0, 200)(5)).toBe(100)
})

it('finds the nearest point', () => {
  expect(nearestIndex([10, 50, 90], 71)).toBe(2)
  expect(nearestIndex([10], 400)).toBe(0)
})

it('keeps x labels apart and always prints the last one', () => {
  expect(labelIndexes([], 40)).toEqual([])
  expect(labelIndexes([5], 40)).toEqual([0])
  expect(labelIndexes([0, 10], 40)).toEqual([1])
  expect(labelIndexes([0, 30, 60, 90, 120], 50)).toEqual([0, 2, 4])
})
