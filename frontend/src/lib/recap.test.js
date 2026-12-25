import { expect, it } from 'vitest'
import { monthOf, monthTitle, recapDue } from './recap'

it('counts months, also over the new year', () => {
  expect(monthOf('2026-12-31')).toBe('2026-12')
  expect(monthOf('2027-01-31', -1)).toBe('2026-12')
  expect(monthOf('2026-12-31', 1)).toBe('2027-01')
  expect(monthOf('2027-03-31', -1)).toBe('2027-02')
  expect(monthTitle('2026-12')).toBe('December')
})

it('offers the last month during the first week, once', () => {
  expect(recapDue('2027-01-01', undefined)).toBe(true)
  expect(recapDue('2027-01-07', '2026-11')).toBe(true)
  expect(recapDue('2027-01-08', undefined)).toBe(false)
  expect(recapDue('2027-01-03', '2026-12')).toBe(false)
})
