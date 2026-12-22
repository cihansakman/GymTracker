import { expect, it } from 'vitest'
import { REST_DAY, toRuns } from './animals'
import { weekDates } from './dates'

it('lists the week from Monday, across months and clock changes', () => {
  expect(weekDates('2026-12-22')).toEqual(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'])
  expect(weekDates('2026-11-01')[0]).toBe('2026-10-26')
  expect(weekDates('2026-10-26').at(-1)).toBe('2026-11-01')
  expect(weekDates('2026-03-29')).toHaveLength(7)
})

it('draws the rest day in a square', () => {
  expect(REST_DAY.rows.every((r) => r.length === REST_DAY.rows.length)).toBe(true)
  expect(toRuns(REST_DAY).body.every((r) => REST_DAY.colors[r.c])).toBe(true)
})
