// About four months of believable training and body data for the mock's first account.

const DAY = 86400000
const PROGRAM = [
  { cats: ['chest', 'shoulders', 'arms'], lifts: [['Barbell Bench Press', 70, 0.9, 8], ['Dumbbell Bench Press', 24, 0.25, 10], ['Barbell Overhead Press (Military Press)', 40, 0.5, 6], ['Triceps Pushdown', 25, 0.3, 12]] },
  { cats: ['back', 'arms'], lifts: [['Barbell Deadlift', 110, 1.6, 5], ['Pull-Up', null, 0, 7], ['Bent Over Barbell Row', 60, 0.8, 8], ['Barbell Curl', 27.5, 0.3, 10]] },
  { cats: ['legs', 'core'], lifts: [['Barbell Back Squat', 90, 1.5, 6], ['Leg Press', 140, 3, 10], ['Plank', null, 0, 60]] },
  { cats: ['upper-body', 'cardio'], lifts: [['Barbell Bench Press', 65, 0.9, 10], ['Lat Pulldown', 55, 0.6, 10], ['Running, Treadmill', null, 0, 25]] },
]
const MOODS = ['strong', 'energetic', 'calm', 'beast', 'tired', 'strong', 'sore']

export function buildHistory({ exercises, bySlug, makeSet, id, ymd }) {
  const find = (name) => exercises.find((e) => e.name === name) || exercises.find((e) => e.name.includes(name.split(' ').at(-1)))
  const sessions = []
  const today = new Date()
  let n = 0
  for (let back = 119; back >= 1; back--) {
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back, 18, 10)
    const slot = [1, 2, 4, 6].indexOf(start.getDay())
    if (slot < 0 || (back * 7) % 23 === 0 || (back > 60 && back < 68)) continue
    const plan = PROGRAM[slot]
    if (plan.cats[0] === 'legs' && back < 18) continue // legs were left out lately
    const week = (119 - back) / 7
    const wobble = [0, 1, -1, 0, 1][n % 5]
    const lifts = plan.lifts.map(([name, base, gain, reps], i) => {
      const exercise = find(name)
      const stalled = name === 'Barbell Bench Press' ? Math.min(week, 10.5) : week
      const kg = base === null ? null : Math.round((base + gain * stalled) / 2.5) * 2.5
      const work = [0, 1, 2].map((k) => {
        if (exercise.tracking_type === 'weight_reps') return { weight_kg: kg, reps: Math.max(1, reps + wobble - (k === 2 ? 1 : 0)) }
        if (exercise.tracking_type === 'bodyweight_reps') return { reps: Math.round(reps + week / 4) - k }
        if (exercise.tracking_type === 'duration') return { duration_s: 60 + Math.round(week) * 5 }
        return k ? null : { duration_s: 1500, distance_m: 4200 + Math.round(week * 60) + wobble * 100 }
      }).filter(Boolean)
      if (kg && i === 0) work.unshift({ weight_kg: Math.round(kg * 0.24) * 2.5, reps: 8, is_warmup: true })
      return { id: id(), position: i + 1, exercise, sets: work.map((s, k) => makeSet(k + 1, s)) }
    })
    sessions.push({
      id: id(), owner: 1, date: ymd(start), mood: MOODS[n % MOODS.length], notes: null,
      started_at: start.toISOString(), ended_at: new Date(+start + (52 + ((n * 7) % 25)) * 60000).toISOString(), auto_end_at: new Date(+start + 72e5).toISOString(),
      categories: plan.cats.map((s) => bySlug[s]), exercises: lifts,
    })
    n++
  }

  const measurements = []
  for (let back = 112, i = 0; back >= 5; back -= i % 2 ? 6 : 9, i++) {
    const t = (112 - back) / 107
    const round = (v) => Math.round(v * 10) / 10
    const full = i % 3 === 0
    measurements.push({
      id: id(), owner: 1, date: ymd(new Date(today - back * DAY)),
      weight_kg: round(79.6 + 3.1 * t + [0, 0.3, -0.2][i % 3]), body_fat_pct: full ? round(16.4 + 0.6 * t) : null,
      chest_cm: full ? round(101 + 2.5 * t) : null, waist_cm: full ? round(83 + 1.2 * t) : null, hips_cm: null,
      shoulders_cm: full ? round(119 + 2 * t) : null, arms_cm: full ? round(36.5 + 1.4 * t) : null, thighs_cm: full ? round(58 + 1.6 * t) : null, notes: null,
    })
  }
  return { sessions, measurements, phaseStart: ymd(new Date(today - 38 * DAY)) }
}
