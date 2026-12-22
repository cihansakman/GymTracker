import { describe, expect, it } from 'vitest'
import { bodyChanges, buildMeasurement, formFromMeasurement, lastValues } from './body'
import { phaseText, phaseWeek } from './phases'
import { agoText, bestText, compact, formatChange, metricsFor, minutesText } from './stats'

describe('change formatting', () => {
  it('signs, rounds and names no change', () => {
    expect(formatChange(1.25, 'kg', 2)).toBe('+1.25 kg')
    expect(formatChange(-3)).toBe('−3')
    expect(formatChange(0, 'kg')).toBe('no change')
    expect(formatChange(-0.04, 'kg')).toBe('no change')
    expect(formatChange(82.4 - 81.2, 'kg')).toBe('+1.2 kg')
    expect(formatChange(-12400, 'kg', 0)).toBe('−12,400 kg')
  })
  it('other short texts', () => {
    expect([950, 2500, 12400].map(compact)).toEqual(['950', '2,500', '12.4k'])
    expect([0, 45, 60, 95].map(minutesText)).toEqual(['0 min', '45 min', '1 h', '1 h 35 min'])
    expect(agoText('2026-12-22', '2026-12-22')).toBe('today')
    expect(agoText('2026-12-17', '2026-12-22')).toBe('5 days ago')
    expect(agoText('2026-11-02', '2026-12-22')).toBe('2 Nov')
    expect(agoText('2025-12-31', '2026-01-20')).toBe('31 Dec 2025')
  })
})

it('phase weeks count from 1 and survive clock changes', () => {
  expect(phaseWeek('2026-12-22', '2026-12-22')).toBe(1)
  expect(phaseWeek('2026-12-16', '2026-12-22')).toBe(1)
  expect(phaseWeek('2026-12-15', '2026-12-22')).toBe(2)
  expect(phaseWeek('2026-03-28', '2026-04-04')).toBe(2)
  expect(phaseWeek('2026-12-25', '2026-12-22')).toBeNull()
  expect(phaseText({ phase: 'bulk', phase_started_on: '2026-11-16' }, '2026-12-22')).toBe('Bulk, week 6')
  expect(phaseText({ phase: null }, '2026-12-22')).toBeNull()
})

describe('exercise measures', () => {
  it('offers only measures that hold values', () => {
    const p = { e1rm_kg: null, top_weight_kg: 60, volume_kg: 900, reps: 15 }
    expect(metricsFor('weight_reps', [p]).map((m) => m.id)).toEqual(['top', 'volume'])
    expect(metricsFor('bodyweight_reps', [{ reps: 20, top_weight_kg: null }]).map((m) => m.id)).toEqual(['reps'])
  })
  it('describes the best set', () => {
    expect(bestText({ weight_kg: 102.5, reps: 5 })).toBe('102.5 kg × 5')
    expect(bestText({ weight_kg: null, reps: 1 })).toBe('1 rep')
    expect(bestText({ weight_kg: -15, reps: 8 })).toBe('15 kg assist × 8')
    expect(bestText({ duration_s: 1500, distance_m: 5000 })).toBe('5 km · 25:00')
    expect(bestText(null)).toBe('No working sets yet')
  })
})

describe('measurements', () => {
  const day = { weight_kg: 82.4, waist_cm: 84 }
  it('sends only what was typed', () => {
    expect(buildMeasurement({ ...formFromMeasurement(null), weight_kg: '82,4' }).payload).toEqual({ weight_kg: 82.4 })
    expect(buildMeasurement(formFromMeasurement(null)).error).toBeTruthy()
  })
  it('sends changes and clears when editing', () => {
    const form = { ...formFromMeasurement(day), waist_cm: '', arms_cm: '38' }
    expect(buildMeasurement(form, day).payload).toEqual({ waist_cm: null, arms_cm: 38 })
    expect(buildMeasurement(formFromMeasurement(day), day).error).toMatch(/changed/)
    expect(buildMeasurement({ ...formFromMeasurement(day), weight_kg: '', waist_cm: '' }, day).field).toBe('weight_kg')
  })
  it('checks bounds and decimals', () => {
    expect(buildMeasurement({ weight_kg: '8,2' }).field).toBe('weight_kg')
    expect(buildMeasurement({ chest_cm: '100,55' }).field).toBe('chest_cm')
  })
  it('compares each part with entries that hold it', () => {
    const entries = [{ weight_kg: 83 }, { weight_kg: 82, waist_cm: 84 }, { weight_kg: 80, waist_cm: 86 }]
    expect(bodyChanges(entries).map((c) => [c.key, c.now, c.sincePrevious, c.sinceFirst])).toEqual([
      ['weight_kg', 83, 1, 3],
      ['waist_cm', 84, -2, -2],
    ])
    expect(bodyChanges([{ weight_kg: 83 }])[0].sincePrevious).toBeNull()
    expect(lastValues(entries).waist_cm).toBe(84)
  })
})
