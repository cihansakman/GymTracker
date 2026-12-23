import { describe, expect, it } from 'vitest'
import { formatClock, formatDate, localDate, monthGrid, monthRange, parseDate, wasAutoEnded } from './dates'

describe('localDate', () => {
  it('uses the local day just after and just before midnight', () => {
    expect(localDate(new Date(2026, 11, 22, 0, 5))).toBe('2026-12-22')
    expect(localDate(new Date(2026, 11, 22, 23, 55))).toBe('2026-12-22')
    expect(localDate(new Date(2026, 0, 3))).toBe('2026-01-03')
  })
  it('round-trips through parseDate', () => {
    expect(localDate(parseDate('2026-03-29'))).toBe('2026-03-29')
  })
})

it('writes a day in full', () => {
  expect(formatDate('2026-12-03')).toBe('3 December 2026')
})

describe('monthGrid', () => {
  it('starts on Monday', () => {
    const dec = monthGrid(2026, 11) // 1 Dec 2026 is a Tuesday
    expect(dec[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'])
    expect(dec.at(-1).slice(0, 4)).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'])
  })
  it('handles a month starting on Sunday, one starting on Monday, and a leap February', () => {
    expect(monthGrid(2026, 10)[0]).toEqual([null, null, null, null, null, null, '2026-11-01'])
    expect(monthGrid(2026, 10)).toHaveLength(6)
    expect(monthGrid(2027, 1)).toHaveLength(4)
    expect(monthGrid(2028, 1).flat().filter(Boolean)).toHaveLength(29)
  })
  it('has every day once across clock changes', () => {
    for (let m = 0; m < 12; m++) {
      const days = monthGrid(2026, m).flat().filter(Boolean)
      expect(new Set(days).size).toBe(days.length)
    }
  })
  it('gives the inclusive range', () => {
    expect(monthRange(2026, 1)).toEqual({ from: '2026-02-01', to: '2026-02-28' })
  })
})

it('formats the clock', () => {
  expect([0, 65, 3725, -4].map(formatClock)).toEqual(['0:00', '1:05', '1:02:05', '0:00'])
})

it('detects an auto-ended session whatever the offset notation', () => {
  expect(wasAutoEnded({ ended_at: '2026-12-22T12:00:00Z', auto_end_at: '2026-12-22T13:00:00+01:00' })).toBe(true)
  expect(wasAutoEnded({ ended_at: null, auto_end_at: '2026-12-22T13:00:00+01:00' })).toBe(false)
})
