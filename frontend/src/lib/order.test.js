import { expect, it } from 'vitest'
import { dropIndex, moveTo } from './order'

it('moves an item up and down', () => {
  expect(moveTo(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd'])
  expect(moveTo(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c'])
  expect(moveTo(['a', 'b'], 1, 1)).toEqual(['a', 'b'])
  expect(moveTo(['a', 'b'], 0, -1)).toEqual(['a', 'b'])
  expect(moveTo(['a', 'b'], 1, 2)).toEqual(['a', 'b'])
})

it('drops a row after half its height, and never outside the list', () => {
  expect(dropIndex(1, 29, 60, 4)).toBe(1)
  expect(dropIndex(1, 31, 60, 4)).toBe(2)
  expect(dropIndex(1, -70, 60, 4)).toBe(0)
  expect(dropIndex(1, 900, 60, 4)).toBe(3)
  expect(dropIndex(1, -900, 60, 4)).toBe(0)
})
