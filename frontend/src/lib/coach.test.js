import { describe, expect, it } from 'vitest'
import { bestSet, compareSets, latestFirst, nextTarget, pickFocus, progressBadge, progressText, setMarks, shownOrder, topText } from './coach'
import { weightStep } from './sets'

const set = (v) => ({ weight_kg: null, reps: null, duration_s: null, distance_m: null, is_warmup: false, ...v })
const lift = (weight_kg, reps, more) => set({ weight_kg, reps, ...more })

describe('nextTarget', () => {
  it('weights: one more rep, then more weight with fewer reps from 10 on', () => {
    expect(nextTarget('weight_reps', lift(60, 8))).toEqual(lift(60, 9))
    expect(nextTarget('weight_reps', lift(60, 9))).toEqual(lift(60, 10))
    expect(nextTarget('weight_reps', lift(60, 10))).toEqual(lift(62.5, 8))
    expect(nextTarget('weight_reps', lift(11.25, 15))).toEqual(lift(13.75, 11))
    expect(nextTarget('weight_reps', lift(14, 12), { step: weightStep({ equipment: 'dumbbell' }) })).toEqual(lift(16, 8))
    expect(weightStep({ equipment: 'barbell' })).toBe(2.5)
    expect(weightStep({ equipment: null })).toBe(2.5)
  })
  it('bodyweight, time and distance', () => {
    expect(nextTarget('bodyweight_reps', lift(-15, 12))).toEqual(lift(-15, 13))
    expect(nextTarget('duration', set({ duration_s: 45 })).duration_s).toBe(50)
    expect(nextTarget('duration', set({ duration_s: 60 })).duration_s).toBe(65)
    expect(nextTarget('duration', set({ duration_s: 65, weight_kg: 10 }))).toEqual(set({ duration_s: 75, weight_kg: 10 }))
    expect(nextTarget('distance_duration', set({ duration_s: 1500, distance_m: 5000 }))).toEqual(set({ duration_s: 1500, distance_m: 5100 }))
    expect(nextTarget('distance_duration', set({ duration_s: 90, distance_m: 400 })).distance_m).toBe(450)
    expect(nextTarget('distance_duration', set({ duration_s: 600 }))).toEqual(set({ duration_s: 660 }))
  })
  it('holds last time in a cut', () => {
    expect(nextTarget('weight_reps', lift(60, 10), { cut: true })).toEqual(lift(60, 10))
  })
  it('reaching the target always beats last time', () => {
    const cases = [
      ['weight_reps', lift(60, 8)], ['weight_reps', lift(60, 10)], ['weight_reps', lift(100, 12)], ['weight_reps', lift(5, 20)], ['weight_reps', lift(0, 10)],
      ['bodyweight_reps', lift(null, 5)], ['bodyweight_reps', lift(-20, 5)], ['duration', set({ duration_s: 60 })],
      ['distance_duration', set({ duration_s: 1500, distance_m: 5000 })], ['distance_duration', set({ duration_s: 1500 })],
    ]
    for (const [type, last] of cases) {
      for (const step of [2, 2.5]) expect(compareSets(type, nextTarget(type, last, { step }), last)).toBe(1)
    }
  })
})

describe('compareSets', () => {
  it('weights', () => {
    expect(compareSets('weight_reps', lift(60, 8), lift(60, 8))).toBe(0)
    expect(compareSets('weight_reps', lift(60, 7), lift(60, 8))).toBe(-1)
    expect(compareSets('weight_reps', lift(70, 6), lift(60, 8))).toBe(1) // higher estimated max
    expect(compareSets('weight_reps', lift(62.5, 3), lift(60, 8))).toBe(-1)
    expect(compareSets('weight_reps', lift(20, 15), lift(60, 8))).toBe(-1)
  })
  it('less assistance is better, more reps with more assistance is not', () => {
    expect(compareSets('bodyweight_reps', lift(-10, 8), lift(-15, 8))).toBe(1)
    expect(compareSets('bodyweight_reps', lift(-15, 10), lift(null, 8))).toBe(-1)
    expect(compareSets('bodyweight_reps', lift(null, 8), lift(0, 8))).toBe(0)
  })
  it('distance first, then time', () => {
    const run = (distance_m, duration_s) => set({ distance_m, duration_s })
    expect(compareSets('distance_duration', run(5100, 1600), run(5000, 1500))).toBe(1)
    expect(compareSets('distance_duration', run(5000, 1450), run(5000, 1500))).toBe(1)
    expect(compareSets('distance_duration', run(null, 1600), run(5000, 1500))).toBe(-1)
  })
})

describe('setMarks', () => {
  const previous = { sets: [lift(60, 8), lift(60, 8), lift(60, 7)] }
  const marks = (sets, best = null, options) => setMarks('weight_reps', sets, previous, best, options).map((m) => m.mark)

  it('matches working sets by number, whatever warm-ups come before', () => {
    const result = setMarks('weight_reps', [lift(40, 10, { is_warmup: true }), lift(60, 9), lift(60, 8), lift(60, 7), lift(60, 9)], previous, null)
    expect(result.map((m) => m.last?.reps ?? null)).toEqual([null, 8, 8, 7, null])
    expect(result.map((m) => m.mark)).toEqual([null, 'beat', null, null, null])
  })
  it('matching last time counts in a cut only', () => {
    expect(marks([lift(60, 8)])).toEqual([null])
    expect(marks([lift(60, 8), lift(60, 6)], null, { cut: true })).toEqual(['held', null])
  })
  it('a record beats earlier sessions and the sets before it', () => {
    const best = lift(65, 8)
    expect(marks([lift(65, 8), lift(67.5, 8), lift(67.5, 8), lift(70, 8)], best)).toEqual(['beat', 'record', 'beat', 'record'])
    expect(marks([lift(200, 8)], null)).toEqual(['beat']) // a first time has nothing to beat
    expect(marks([lift(67.5, 8, { is_warmup: true })], best)).toEqual([null])
    expect(marks([lift(60, 13)], best)).toEqual(['beat']) // above 12 reps there is no estimated max
  })
  it('works without a previous session', () => {
    expect(setMarks('duration', [set({ duration_s: 70 })], null, set({ duration_s: 60 }))).toEqual([{ last: null, mark: 'record' }])
    expect(setMarks('duration', [set({ duration_s: 70 })], null, null)).toEqual([{ last: null, mark: null }])
  })
})

it('sums up an exercise and a session', () => {
  const sets = [lift(40, 10, { is_warmup: true }), lift(60, 8), lift(62.5, 5)]
  expect(topText('weight_reps', sets)).toBe('62.5 kg')
  expect(topText('weight_reps', [])).toBe('')
  expect(bestSet('weight_reps', sets)).toBe(sets[1])
  expect(progressText({ sets, target_sets: 4 })).toBe('2 of 4 sets')
  expect(progressText({ sets, target_sets: null })).toBe('2 sets')
})

it('counts an exercise added by hand as done once the session ended', () => {
  const warmup = lift(40, 10, { is_warmup: true })
  const sets = [warmup, lift(60, 8), lift(60, 8)]
  const byHand = { sets, target_sets: null }
  expect(progressBadge(byHand, true)).toEqual({ text: '2 sets', done: false })
  expect(progressBadge(byHand, false)).toEqual({ text: '2 of 2 sets', done: true })
  expect(progressBadge({ sets: [warmup, lift(60, 8)], target_sets: null }, false)).toEqual({ text: '1 of 1 set', done: true })
  expect(progressBadge({ sets: [warmup], target_sets: null }, false)).toEqual({ text: '', done: false })
  expect(progressBadge({ sets, target_sets: 3 }, false)).toEqual({ text: '2 of 3 sets', done: false })
  expect(progressBadge({ sets, target_sets: 2 }, false)).toEqual({ text: '2 of 2 sets', done: true })
})

it('puts the latest added exercise on top and keeps the plan of a routine', () => {
  const list = [{ id: 1, target_sets: 4 }, { id: 2, target_sets: 3 }, { id: 3, target_sets: null }, { id: 4, target_sets: null }]
  expect(latestFirst(list).map((e) => e.id)).toEqual([4, 3, 1, 2])
  expect(shownOrder({ arranged: false, exercises: list }).map((e) => e.id)).toEqual([4, 3, 1, 2])
  expect(shownOrder({ arranged: true, exercises: list })).toBe(list)
})

it('opens the exercise being worked on', () => {
  const item = (id, n, target_sets = null) => ({ id, target_sets, sets: Array(n).fill(lift(60, 8)) })
  expect(pickFocus([])).toBeNull()
  expect(pickFocus([item(1, 0, 3), item(2, 0, 3)])).toBe(1)
  expect(pickFocus([item(1, 3, 3), item(2, 1, 3), item(3, 0, 3)])).toBe(2)
  expect(pickFocus([item(1, 3, 3), item(2, 0, 3)])).toBe(2)
  expect(pickFocus([item(1, 3), item(2, 0)])).toBe(1)
  expect(pickFocus([item(1, 3, 3)])).toBe(1)
  // After moving exercises, the newest set tells
  expect(pickFocus([{ id: 1, sets: [{ id: 9 }] }, { id: 2, sets: [{ id: 7 }, { id: 8 }] }])).toBe(1)
})
