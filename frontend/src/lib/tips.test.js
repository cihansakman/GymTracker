import { expect, it } from 'vitest'
import { closeTip, openTips } from './tips'

const tip = (kind, title, text = '') => ({ kind, title, text })

it('hides a closed tip for a week', () => {
  const measure = tip('measure_due', 'Time to measure again', '30 days old')
  const chest = tip('neglected', 'Chest could use a day')
  const closed = closeTip(undefined, measure, '2026-12-24')
  expect(openTips([measure, chest], closed, '2026-12-24')).toEqual([chest])
  expect(openTips([{ ...measure, text: '36 days old' }], closed, '2026-12-30')).toEqual([])
  expect(openTips([measure], closed, '2026-12-31')).toEqual([measure])
  expect(Object.values(closeTip(closed, chest, '2027-01-05'))).toEqual(['2027-01-05'])
})

it('shows real news again', () => {
  const record = tip('record', 'New best on Squat', '100 kg')
  const goal = tip('goal_met', 'Weekly goal met')
  const closed = closeTip(closeTip({}, record, '2026-12-27'), goal, '2026-12-27')
  expect(openTips([record, goal], closed, '2026-12-27')).toEqual([])
  expect(openTips([{ ...record, text: '105 kg' }, goal], closed, '2026-12-28')).toHaveLength(2)
})
