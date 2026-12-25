// The statistics section of docs/API.md, computed from the mock's in-memory data.

const DAY = 86400000
const at = (date) => Date.parse(`${date}T00:00:00Z`)
const add = (date, days) => new Date(at(date) + days * DAY).toISOString().slice(0, 10)
const between = (a, b) => Math.round((at(b) - at(a)) / DAY)
const monday = (date) => add(date, -((new Date(at(date)).getUTCDay() + 6) % 7))
const sum = (list, fn) => list.reduce((n, x) => n + fn(x), 0)
const round = (n, d = 1) => Number(n.toFixed(d))

const e1rm = (s) => (s.weight_kg > 0 && s.reps <= 12 ? (s.reps === 1 ? s.weight_kg : s.weight_kg * (1 + s.reps / 30)) : null)
const working = (item) => item.sets.filter((s) => !s.is_warmup)
const isWeights = (item) => item.exercise.tracking_type === 'weight_reps'
const setsOf = (s) => sum(s.exercises, (e) => working(e).length)
const minutesOf = (s) => (s.ended_at ? (Date.parse(s.ended_at) - Date.parse(s.started_at)) / 60000 : 0)

/** Estimated calories of an ended session, or null without a body weight. */
export function caloriesOf(s, measurements) {
  const weights = measurements.filter((m) => m.weight_kg != null).sort((a, b) => a.date.localeCompare(b.date))
  const weight = weights.findLast((m) => m.date <= s.date) ?? weights[0]
  if (!weight || !s.ended_at || !setsOf(s)) return null
  const cardio = Math.min(minutesOf(s), sum(s.exercises.filter((e) => e.exercise.tracking_type === 'distance_duration'), (e) => sum(working(e), (x) => x.duration_s / 60)))
  return Math.round((weight.weight_kg * (7 * cardio + 3.5 * (minutesOf(s) - cardio))) / 600) * 10 || null
}

function score(type, s) {
  if (type === 'weight_reps') return e1rm(s) ?? s.reps / 1000
  if (type === 'bodyweight_reps') return s.reps
  return type === 'duration' ? s.duration_s : (s.distance_m ?? 0) + s.duration_s / 1e6
}

/** Every logged exercise with its sessions, oldest first. */
function logs(sessions) {
  const map = new Map()
  for (const s of [...sessions].sort((a, b) => a.started_at.localeCompare(b.started_at))) {
    for (const item of [...s.exercises].reverse()) {
      const sets = working(item)
      if (!sets.length) continue
      const log = map.get(item.exercise.id) ?? { exercise: item.exercise, days: [] }
      map.set(item.exercise.id, log)
      const same = log.days.find((d) => d.session_id === s.id)
      if (same) same.list.push(...sets)
      else log.days.push({ date: s.date, session_id: s.id, list: [...sets] })
    }
  }
  return [...map.values()]
}

function bestOf({ exercise, days }) {
  const all = days.flatMap((d) => d.list.map((s) => ({ ...s, date: d.date })))
  const top = all.reduce((a, b) => (score(exercise.tracking_type, b) > score(exercise.tracking_type, a) ? b : a))
  const m = exercise.tracking_type === 'weight_reps' ? e1rm(top) : null
  return { weight_kg: top.weight_kg, reps: top.reps, duration_s: top.duration_s, distance_m: top.distance_m, e1rm_kg: m && round(m), date: top.date }
}

/** `previous` and `best` for the exercises of one session, from the sessions before it. */
export function beforeSession(sessions, session) {
  const known = new Map(logs(sessions.filter((s) => s.started_at < session.started_at)).map((l) => [l.exercise.id, l]))
  return (exerciseId) => {
    const log = known.get(exerciseId)
    if (!log) return { previous: null, best: null }
    const { list, ...day } = log.days.at(-1)
    return { previous: { ...day, sets: list }, best: bestOf(log) }
  }
}

export const loggedExercises = (sessions, show) =>
  logs(sessions)
    .map((log) => ({ exercise: show(log.exercise), sessions: log.days.length, last_date: log.days.at(-1).date, best: bestOf(log) }))
    .sort((a, b) => b.last_date.localeCompare(a.last_date))

export function exerciseHistory(sessions, exerciseId, show) {
  const log = logs(sessions).find((l) => l.exercise.id === exerciseId)
  if (!log) return null
  const max = (list, key) => (list.some((s) => s[key] != null) ? Math.max(...list.map((s) => s[key] ?? -Infinity)) : null)
  const total = (list, key) => (list.some((s) => s[key] != null) ? sum(list, (s) => s[key] ?? 0) : null)
  const weights = log.exercise.tracking_type === 'weight_reps'
  return {
    exercise: show(log.exercise),
    best: bestOf(log),
    points: log.days.map(({ date, session_id, list }) => {
      const tops = list.map(e1rm).filter(Boolean)
      return {
        date, session_id, top_weight_kg: max(list, 'weight_kg'), e1rm_kg: weights && tops.length ? round(Math.max(...tops)) : null,
        reps: total(list, 'reps'),
        duration_s: total(list, 'duration_s'), distance_m: total(list, 'distance_m'), sets: list.length,
      }
    }),
  }
}

/** Per lift every session that beat all earlier ones, oldest first. */
const recordsOf = (all) => all.filter((l) => l.exercise.tracking_type === 'weight_reps').flatMap((log) => {
  let best = null
  return log.days.flatMap((d) => {
    const top = d.list.filter((s) => e1rm(s)).sort((a, b) => e1rm(b) - e1rm(a))[0]
    if (!top) return []
    const before = best
    best = Math.max(best ?? 0, e1rm(top))
    if (before === null || e1rm(top) <= before + 0.05) return []
    return [{ exercise_id: log.exercise.id, name: log.exercise.name, weight_kg: top.weight_kg, reps: top.reps, e1rm_kg: round(e1rm(top)), previous_e1rm_kg: round(before), date: d.date, session_id: d.session_id }]
  })
})

export function recap({ sessions, measurements, today, month, rated }) {
  const start = `${month}-01`
  const last = add(`${add(start, 31).slice(0, 7)}-01`, -1)
  const finished = last < today
  const end = finished ? last : today
  const beforeLast = add(start, -1)
  const sameDay = `${beforeLast.slice(0, 8)}${end.slice(8)}`
  const inRange = (from, to) => sessions.filter((s) => s.date >= from && s.date <= to).sort((a, b) => a.started_at.localeCompare(b.started_at))
  const pawsIn = (s) => sum([...rated(s).values()], (r) => r.paws)
  const totals = (list) => ({
    days: new Set(list.map((s) => s.date)).size, sessions: list.length, sets: sum(list, setsOf), minutes: Math.round(sum(list, minutesOf)),
    calories: sum(list, (s) => caloriesOf(s, measurements)) || null, paws: sum(list, pawsIn),
  })
  const list = inRange(start, end)
  const previous = inRange(`${beforeLast.slice(0, 8)}01`, finished || sameDay > beforeLast ? beforeLast : sameDay)

  const moods = Object.fromEntries(list.filter((s) => s.mood).map((s) => [s.date, s.mood]))
  const counts = {}
  for (const mood of Object.values(moods)) counts[mood] = (counts[mood] ?? 0) + 1
  const exercises = new Map()
  for (const s of list) for (const [exercise_id, r] of rated(s)) exercises.set(exercise_id, { exercise_id, name: r.name, paws: r.paws + (exercises.get(exercise_id)?.paws ?? 0) })
  const records = new Map()
  for (const r of recordsOf(logs(sessions)).filter((x) => x.date >= start && x.date <= end)) records.set(r.exercise_id, { ...r, previous_e1rm_kg: records.get(r.exercise_id)?.previous_e1rm_kg ?? r.previous_e1rm_kg })
  return {
    month: start, finished, totals: totals(list), previous: previous.length ? totals(previous) : null,
    moods: Object.entries(counts).map(([mood, days]) => ({ mood, days })).sort((a, b) => b.days - a.days),
    records: [...records.values()].sort((a, b) => b.e1rm_kg / b.previous_e1rm_kg - a.e1rm_kg / a.previous_e1rm_kg),
    exercises: [...exercises.values()].filter((e) => e.paws).sort((a, b) => b.paws - a.paws),
  }
}

export function overview({ sessions, measurements, categories, user, today, paws }) {
  const burned = (list) => sum(list, (s) => caloriesOf(s, measurements)) || null
  const inRange = (from, to) => sessions.filter((s) => s.date >= from && s.date <= to)
  const daysIn = (from) => [...new Set(inRange(from, add(from, 6)).map((s) => s.date))].sort()
  const thisWeek = monday(today)

  let streak = daysIn(thisWeek).length >= user.weekly_goal ? 1 : 0
  for (let w = add(thisWeek, -7); daysIn(w).length >= user.weekly_goal; w = add(w, -7)) streak++

  const monthStart = `${today.slice(0, 8)}01`
  const previousEnd = add(monthStart, -1)
  const previousStart = `${previousEnd.slice(0, 8)}01`
  const sameDay = `${previousEnd.slice(0, 8)}${today.slice(8)}`
  const month = inRange(monthStart, today)
  const previous = inRange(previousStart, sameDay < previousEnd ? sameDay : previousEnd)

  const perCategory = new Map()
  for (const s of inRange(add(today, -27), today)) {
    for (const e of s.exercises) perCategory.set(e.exercise.category_id, (perCategory.get(e.exercise.category_id) ?? 0) + working(e).length)
  }

  const all = logs(sessions)
  const records = recordsOf(all).filter((r) => between(r.date, today) < 30).sort((a, b) => b.date.localeCompare(a.date))

  const weights = measurements.filter((m) => m.weight_kg != null).sort((a, b) => b.date.localeCompare(a.date))
  const against = (days, min) => weights.slice(1).filter((m) => between(m.date, weights[0].date) >= min)
    .sort((a, b) => Math.abs(between(a.date, weights[0].date) - days) - Math.abs(between(b.date, weights[0].date) - days))[0]
  const base = weights.length ? against(30, 7) : null
  const body = weights.length ? {
    date: weights[0].date, weight_kg: weights[0].weight_kg,
    change_kg: base ? round(weights[0].weight_kg - base.weight_kg, 2) : null, change_days: base ? between(base.date, weights[0].date) : null,
  } : null

  return {
    week: { days_trained: daysIn(thisWeek).length, goal: user.weekly_goal, dates: daysIn(thisWeek) },
    streak_weeks: streak,
    month: {
      sessions: month.length, sessions_previous: previous.length, calories: burned(month), calories_previous: burned(previous),
      sets: sum(month, setsOf), minutes: Math.round(sum(month, minutesOf)),
      paws: sum(month, paws), paws_previous: sum(previous, paws),
    },
    weeks: Array.from({ length: 8 }, (_, i) => add(thisWeek, (i - 7) * 7)).map((start) => {
      const list = inRange(start, add(start, 6))
      return { start, sessions: list.length, calories: burned(list), sets: sum(list, setsOf), minutes: Math.round(sum(list, minutesOf)) }
    }),
    categories: [...perCategory].map(([cid, sets]) => ({ category: categories.find((c) => c.id === cid), sets })).filter((c) => c.category && c.sets).sort((a, b) => b.sets - a.sets),
    records: records.slice(0, 30),
    body,
    total_sessions: sessions.length,
    insights: insights({ all, sessions, measurements, records, body, user, today, against, weights, categories, trained: daysIn(thisWeek).length }),
  }
}

function insights({ all, sessions, measurements, records, body, user, today, against, weights, categories, trained }) {
  const out = []
  const push = (kind, tone, title, text, to = null, exercise_id = null) => out.push({ kind, tone, title, text, link: to && { to, exercise_id } })
  const latest = [...measurements].sort((a, b) => b.date.localeCompare(a.date))[0]
  const age = latest && between(latest.date, today)
  if (!latest && sessions.length >= 3) push('measure_due', 'nudge', 'Take your first measurements', 'A starting point makes later changes easy to see.', 'body')
  else if (age >= 30) push('measure_due', 'nudge', 'Time to measure again', `Your last measurements are ${age} days old.`, 'body')

  const month = body && against(28, 28)
  if (month && ['bulk', 'cut'].includes(user.phase)) {
    const diff = round(weights[0].weight_kg - month.weight_kg, 1)
    const wrong = user.phase === 'bulk' ? -diff : diff
    if (Math.abs(diff) < 0.5) push('weight_stable', 'nudge', 'Your weight is holding steady', `It moved ${Math.abs(diff)} kg in ${between(month.date, weights[0].date)} days. A small change in food could restart your ${user.phase}.`, 'body')
    else if (wrong >= 1 && month.date >= user.phase_started_on) push('wrong_way', 'warning', `Weight is moving away from your ${user.phase}`, `${Math.abs(diff)} kg ${diff > 0 ? 'up' : 'down'} in ${between(month.date, weights[0].date)} days. Worth a look at your meals.`, 'body')
  }

  const stuck = all.filter((l) => l.exercise.tracking_type === 'weight_reps').map((l) => {
    const top = (days) => Math.max(0, ...days.flatMap((d) => d.list.map((s) => e1rm(s) ?? 0)))
    const recent = l.days.filter((d) => between(d.date, today) < 42)
    const late = recent.filter((d) => between(d.date, today) < 21)
    return { l, n: recent.length, stuck: recent.length >= 4 && late.length > 0 && top(late) <= top(l.days.filter((d) => !late.includes(d))) }
  }).filter((x) => x.stuck).sort((a, b) => b.n - a.n)[0]
  if (stuck) push('plateau', 'nudge', `${stuck.l.exercise.name} has levelled off`, `${stuck.n} sessions in six weeks at about the same level. Try +${stuck.l.exercise.equipment === 'dumbbell' ? 2 : 2.5} kg, or one more rep per set.`, 'exercise', stuck.l.exercise.id)

  const last = {}
  for (const l of all) last[l.exercise.category_id] = [last[l.exercise.category_id] ?? '', l.days.at(-1).date].sort().at(-1)
  const quiet = categories.filter((c) => ['chest', 'back', 'shoulders', 'arms', 'legs'].includes(c.slug) && last[c.id] && between(last[c.id], today) >= 14 && between(last[c.id], today) < 60)[0]
  if (quiet && sessions.some((s) => between(s.date, today) < 14)) push('neglected', 'nudge', `${quiet.name} could use a day`, `The last ${quiet.name.toLowerCase()} work was ${between(last[quiet.id], today)} days ago.`, 'start')

  if (sessions.length && !sessions.some((s) => between(s.date, today) < 7)) push('inactive', 'nudge', 'Ready when you are', 'It has been a quiet week. A short session is enough to get going again.', 'start')
  if (trained >= user.weekly_goal) push('goal_met', 'praise', 'Weekly goal met', `${trained} training days this week. Nicely done.`)
  const record = records.find((r) => between(r.date, today) < 7)
  if (record) push('record', 'praise', `New best on ${record.name}`, `${record.weight_kg} kg × ${record.reps} lifts your estimated max to ${record.e1rm_kg} kg.`, 'exercise', record.exercise_id)
  const order = ['warning', 'nudge', 'praise']
  return out.sort((a, b) => order.indexOf(a.tone) - order.indexOf(b.tone)).slice(0, 4)
}
