import { describe, expect, it } from 'vitest'
import { EMPTY_FORM, buildSetPayload, describeSet, formFromSet, parseNumber, stepValue } from './sets'

const form = (values) => ({ ...EMPTY_FORM, ...values })
const nulls = { weight_kg: null, reps: null, duration_s: null, distance_m: null, is_warmup: false }

describe('parseNumber', () => {
  it('accepts comma and dot', () => {
    expect(parseNumber('62,5')).toBe(62.5)
    expect(parseNumber(' 62.25 ')).toBe(62.25)
    expect(parseNumber('60,')).toBe(60)
    expect(parseNumber(',5')).toBe(0.5)
    expect(parseNumber('0')).toBe(0)
  })
  it('tells empty from invalid', () => {
    expect(parseNumber('')).toBeNull()
    for (const bad of ['1,000.5', '1.2.3', 'abc', '-5', '1e3', '2,555', '.']) expect(parseNumber(bad)).toBeNaN()
    expect(parseNumber('8,5', 0)).toBeNaN()
  })
})

describe('buildSetPayload', () => {
  it('weight_reps needs both and allows 0 kg', () => {
    expect(buildSetPayload('weight_reps', form({ weight: '62,5', reps: '8', warmup: true })).payload).toEqual({
      ...nulls, weight_kg: 62.5, reps: 8, is_warmup: true,
    })
    expect(buildSetPayload('weight_reps', form({ weight: '0', reps: '8' })).payload.weight_kg).toBe(0)
    expect(buildSetPayload('weight_reps', form({ reps: '8' })).field).toBe('weight')
    expect(buildSetPayload('weight_reps', form({ weight: '1501', reps: '8' })).field).toBe('weight')
    expect(buildSetPayload('weight_reps', form({ weight: '60' })).field).toBe('reps')
    expect(buildSetPayload('weight_reps', form({ weight: '60', reps: '0' })).field).toBe('reps')
    expect(buildSetPayload('weight_reps', form({ weight: '60', reps: '8,5' })).field).toBe('reps')
  })
  it('bodyweight_reps signs the assistance and drops a hidden weight', () => {
    const f = { weight: '15', reps: '6' }
    expect(buildSetPayload('bodyweight_reps', form(f)).payload).toEqual({ ...nulls, reps: 6 })
    expect(buildSetPayload('bodyweight_reps', form({ ...f, load: 'added' })).payload.weight_kg).toBe(15)
    expect(buildSetPayload('bodyweight_reps', form({ ...f, load: 'assisted' })).payload.weight_kg).toBe(-15)
    expect(buildSetPayload('bodyweight_reps', form({ reps: '6', load: 'added' })).field).toBe('weight')
    expect(buildSetPayload('bodyweight_reps', form({ weight: '501', reps: '6', load: 'assisted' })).field).toBe('weight')
  })
  it('duration combines minutes and seconds', () => {
    expect(buildSetPayload('duration', form({ min: '1', sec: '30', reps: '9' })).payload).toEqual({ ...nulls, duration_s: 90 })
    expect(buildSetPayload('duration', form({ sec: '90' })).payload.duration_s).toBe(90)
    expect(buildSetPayload('duration', form({ min: '1', load: 'added', weight: '10' })).payload.weight_kg).toBe(10)
    for (const bad of [{}, { min: '0' }, { min: 'x', sec: '5' }, { min: '1441' }]) {
      expect(buildSetPayload('duration', form(bad)).field).toBe('time')
    }
  })
  it('distance_duration sends metres and lets the distance be empty', () => {
    expect(buildSetPayload('distance_duration', form({ min: '25', km: '5,25', weight: '9' })).payload).toEqual({
      ...nulls, duration_s: 1500, distance_m: 5250,
    })
    expect(buildSetPayload('distance_duration', form({ min: '25' })).payload.distance_m).toBeNull()
    expect(buildSetPayload('distance_duration', form({ min: '25', km: '501' })).field).toBe('km')
  })
  it('round-trips a logged set through the form', () => {
    const cases = [
      ['weight_reps', { ...nulls, weight_kg: 62.25, reps: 8, is_warmup: true }],
      ['bodyweight_reps', { ...nulls, weight_kg: -12.5, reps: 5 }],
      ['bodyweight_reps', { ...nulls, reps: 5 }],
      ['duration', { ...nulls, duration_s: 65, weight_kg: 5 }],
      ['distance_duration', { ...nulls, duration_s: 1505, distance_m: 5001 }],
    ]
    for (const [type, set] of cases) expect(buildSetPayload(type, formFromSet(set)).payload).toEqual(set)
  })
})

it('steps values without float noise and never below the minimum', () => {
  expect(stepValue('62,5', 2.5)).toBe('65')
  expect(stepValue('0.1', 0.2)).toBe('0.3')
  expect(stepValue('1', -2.5)).toBe('0')
  expect(stepValue('', 1, { min: 1 })).toBe('1')
})

it('describes sets', () => {
  expect(describeSet('weight_reps', { weight_kg: 60, reps: 8 })).toBe('60 kg × 8')
  expect(describeSet('bodyweight_reps', { weight_kg: null, reps: 8 })).toBe('8 reps')
  expect(describeSet('bodyweight_reps', { weight_kg: -15, reps: 8 })).toBe('15 kg assist × 8')
  expect(describeSet('distance_duration', { duration_s: 1500, distance_m: 5000 })).toBe('5 km · 25:00')
})
