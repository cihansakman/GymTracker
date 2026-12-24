// The rules of backend/app/stats/paws.py for the mock's in-memory data.

const DAY = 86400000
const strength = (load, amount, timed) => (timed ? load * amount ** 0.25 : amount === 1 ? load : (load * (30 + Math.min(amount, 12) + Math.max(amount - 12, 0) / 2)) / 30)

/** Map of session id -> Map of exercise id -> {paws, sets_mark, name}. `cut` tells whether a session was in a cut. */
export function pawsOf(sessions, measurements, cut) {
  const weights = measurements.filter((m) => m.weight_kg != null).sort((a, b) => a.date.localeCompare(b.date))
  const seen = new Map()
  const out = new Map()
  for (const s of [...sessions].sort((a, b) => a.started_at.localeCompare(b.started_at))) {
    const body = (weights.findLast((m) => m.date <= s.date) ?? weights[0])?.weight_kg ?? 70
    const results = new Map()
    out.set(s.id, results)
    for (const { exercise, sets: all } of s.exercises) {
      const type = exercise.tracking_type
      const sets = all.filter((x) => !x.is_warmup)
      if (!sets.length || type === 'distance_duration') continue
      const own = type === 'weight_reps' ? 0 : body
      const load = (x) => own + (x.weight_kg ?? 0)
      const ranked = (list, limit = Infinity) => list.filter((x) => load(x) > 0).map((x) => strength(Math.min(load(x), limit), x.reps ?? x.duration_s, type === 'duration')).sort((a, b) => b - a)
      const visits = seen.get(exercise.id) ?? []
      seen.set(exercise.id, [...visits, { date: s.date, sets }])
      const recent = visits.filter((v) => Date.parse(s.date) - Date.parse(v.date) <= 56 * DAY)
      const past = recent.map((v) => ranked(v.sets)).filter((x) => x.length)
      if (!past.length) {
        if (ranked(sets).length) results.set(exercise.id, { paws: 0, sets_mark: true, name: exercise.name })
        continue
      }
      const heaviest = Math.max(...recent.flatMap((v) => v.sets.map(load)))
      const mine = ranked(sets, Math.max(heaviest + (exercise.equipment === 'dumbbell' ? 2 : 2.5), heaviest * 1.1))
      const last = past.at(-1).slice(0, 3)
      const gain = last.reduce((n, _, i) => n + (i < mine.length ? Math.max(0, mine[i] / Math.max(...past.map((p) => p[i] ?? 0)) - 1) : 0), 0) / last.length * 100
      let paws = gain < 0.25 ? 0 : Math.min(10, Math.max(1, Math.floor(Number(gain.toFixed(6)) + 0.5)))
      if (!paws && cut(s) && last.every((x, i) => mine[i] >= x - 1e-9)) paws = 1
      results.set(exercise.id, { paws, sets_mark: false, name: exercise.name })
    }
  }
  return out
}

export const totalPaws = (results) => [...results.values()].reduce((n, r) => n + r.paws, 0)
