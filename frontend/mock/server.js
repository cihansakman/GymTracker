// In-memory stand-in for the API, following docs/API.md. Development only: `npm run mock`.
// Accounts, all with password "password": admin@example.com (four months of data),
//                 friend@example.com (a few sessions), new@example.com (empty)
// Extra controls: POST /__mock/fail {count, status, afterSave}  the next writes fail (status 0 drops the connection)
//                 POST /__mock/age {minutes}                    the open session started that long ago
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { buildHistory } from './history.js'
import { pawsOf, totalPaws } from './paws.js'
import { beforeSession, caloriesOf, exerciseHistory, loggedExercises, overview, recap } from './stats.js'

const seed = JSON.parse(readFileSync(new URL('../../backend/app/seed/exercises.json', import.meta.url)))
const TWO_HOURS = 2 * 3600 * 1000
const MOODS = ['beast', 'strong', 'energetic', 'calm', 'tired', 'sore']

let nextId = 1000
const id = () => nextId++
const categories = [
  ['full-body', 'Full Body', '#B29EF6'], ['upper-body', 'Upper Body', '#4B92D3'], ['lower-body', 'Lower Body', '#A4AD41'],
  ['chest', 'Chest', '#EE9990'], ['back', 'Back', '#5AC2C0'], ['shoulders', 'Shoulders', '#FED067'], ['arms', 'Arms', '#C16B9A'],
  ['legs', 'Legs', '#C37626'], ['core', 'Core', '#A6E5B4'], ['cardio', 'Cardio', '#F0C2F0'],
].map(([slug, name, color_hex], i) => ({ id: i + 1, slug, name, color_hex }))
const bySlug = Object.fromEntries(categories.map((c) => [c.slug, c]))
const INCLUDES = { 'upper-body': ['chest', 'back', 'shoulders', 'arms'], 'lower-body': ['legs'] }

const exercises = seed.map(({ category, source_id, ...e }, i) => ({ ...e, id: i + 1, category_id: bySlug[category]?.id ?? null, owner: null }))
const DAY = 86400000
const newUser = (u) => ({ is_admin: false, height_cm: null, phase: null, phase_started_on: null, target_weight_kg: null, weekly_goal: 3, theme: 'crimson', version: 0, favorites: new Set(), created_at: new Date().toISOString(), ...u })
const users = [
  newUser({ id: 1, email: 'admin@example.com', name: 'Alex', is_admin: true, password: 'password', height_cm: 181, phase: 'bulk', target_weight_kg: 85, weekly_goal: 4, created_at: new Date(Date.now() - 125 * DAY).toISOString() }),
  newUser({ id: 2, email: 'friend@example.com', name: 'Robin', password: 'password', created_at: new Date(Date.now() - 9 * DAY).toISOString() }),
  newUser({ id: 3, email: 'new@example.com', name: 'Sam', password: 'password' }),
]
const invites = [
  { id: 1, code: 'k3vQ9-example-code', email: 'new.member@example.com', created_at: new Date().toISOString(), used_at: null },
  { id: 2, code: 'used-example-code', email: 'friend@example.com', created_at: new Date(Date.now() - 9e8).toISOString(), used_at: new Date(Date.now() - 8e8).toISOString() },
]

const pad = (n) => String(n).padStart(2, '0')
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

const makeSet = (set_number, v) => ({ id: id(), set_number, weight_kg: null, reps: null, duration_s: null, distance_m: null, is_warmup: false, ...v })

const history = buildHistory({ exercises, bySlug, makeSet, id, ymd })
let sessions = history.sessions
let measurements = history.measurements
users[0].phase_started_on = history.phaseStart
for (const name of ['Barbell Bench Press', 'Barbell Back Squat', 'Pull-Up', 'Dumbbell Shrug']) users[0].favorites.add(exercises.find((e) => e.name === name).id)
sessions.push(...history.sessions.slice(-2).map((s) => ({ ...s, id: id(), owner: 2, exercises: s.exercises.map((e) => ({ ...e, id: id() })) })))

const named = (name) => exercises.find((e) => e.name === name)
let routines = [
  { name: 'Push day', cats: ['chest', 'shoulders', 'arms'], list: [['Barbell Bench Press', 4], ['Dumbbell Bench Press', 3], ['Barbell Overhead Press (Military Press)', 3], ['Triceps Pushdown', 3]] },
  { name: 'Pull day', cats: ['back', 'arms'], list: [['Barbell Deadlift', 3], ['Pull-Up', 3], ['Bent Over Barbell Row', 3], ['Barbell Curl', 3]] },
  { name: 'Everything', cats: ['full-body', 'cardio'], list: [['Barbell Back Squat', 4], ['Lying Close-Grip Barbell Triceps Extension Behind The Head', 3], ['Leg Press', 3], ['Pull-Up', 3], ['Plank', 2], ['Barbell Curl', 2], ['Bent Over Barbell Row', 3], ['Barbell Shrug', null], ['Crunches', 3], ['Barbell Hip Thrust', 3], ['Running, Treadmill', 1]] },
].map(({ name, cats, list }, i) => ({
  id: id(), owner: 1, name, last_used_on: i < 2 ? history.sessions.at(-1 - i * 3).date : null, categories: cats.map((c) => bySlug[c]),
  exercises: list.map(([n, target_sets]) => ({ exercise: named(n), target_sets })).filter((x) => x.exercise),
}))

class Fail extends Error {
  constructor(status, detail) {
    super(detail)
    this.status = status
  }
}
const need = (value, status, detail) => {
  if (!value) throw new Fail(status, detail)
  return value
}
const showExerciseTo = (user) => ({ owner, instructions, source_id, ...e }) => ({ ...e, is_favorite: user.favorites.has(e.id) })
const showSession = ({ owner, ...s }) => {
  const show = showExerciseTo(users.find((u) => u.id === owner))
  const history = beforeSession(sessions.filter((x) => x.owner === owner), s)
  const rated = pawsFor(owner).get(s.id)
  return { arranged: false, ...s, calories: caloriesOf(s, measurements.filter((m) => m.owner === owner)), exercises: s.exercises.map((x) => ({ target_sets: null, ...x, exercise: show(x.exercise), ...history(x.exercise.id), paws: rated.get(x.exercise.id)?.paws ?? 0, sets_mark: rated.get(x.exercise.id)?.sets_mark ?? false })) }
}
const renumber = (s) => s.exercises.forEach((e, i) => (e.position = i + 1))
const pawsFor = (owner) => {
  const user = users.find((u) => u.id === owner)
  return pawsOf(sessions.filter((s) => s.owner === owner), measurements.filter((m) => m.owner === owner), (s) => user.phase === 'cut' && s.date >= user.phase_started_on)
}
const showItem = (s, item) => showSession(s).exercises.find((x) => x.id === item.id)
const showRoutine = ({ owner, ...r }) => ({ ...r, exercises: r.exercises.map((x) => ({ ...x, exercise: showExerciseTo(users.find((u) => u.id === owner))(x.exercise) })) })
const showUser = ({ password, version, favorites, created_at, ...u }) => u
const showMeasurement = ({ owner, ...m }) => m
const login = (u) => ({ access_token: `mock-${u.id}-${u.version}`, token_type: 'bearer', user: showUser(u) })

function expire() {
  for (const s of sessions) if (!s.ended_at && Date.now() >= Date.parse(s.auto_end_at)) s.ended_at = s.auto_end_at
}

const FIELDS = {
  weight_reps: { required: ['weight_kg', 'reps'], optional: [], minKg: 0 },
  bodyweight_reps: { required: ['reps'], optional: ['weight_kg'], minKg: -500 },
  duration: { required: ['duration_s'], optional: ['weight_kg'], minKg: 0 },
  distance_duration: { required: ['duration_s'], optional: ['distance_m'] },
}
function checkSet(type, body) {
  const rule = FIELDS[type]
  const bounds = { weight_kg: [rule.minKg, 1500], reps: [1, 1000], duration_s: [1, 86400], distance_m: [1, 500000] }
  const out = { is_warmup: !!body.is_warmup }
  for (const [f, [lo, hi]] of Object.entries(bounds)) {
    const v = body[f] ?? null
    if (v === null) need(!rule.required.includes(f), 422, `${f} is required`)
    else {
      need(rule.required.includes(f) || rule.optional.includes(f), 422, `${f} does not apply to this exercise`)
      need(typeof v === 'number' && v >= lo && v <= hi && (f === 'weight_kg' ? Number(v.toFixed(2)) === v : Number.isInteger(v)), 422, `${f} is out of range`)
    }
    out[f] = v
  }
  return out
}

function readRoutine(body) {
  need(body.name?.trim() && body.name.trim().length <= 60 && body.category_ids?.length && body.exercises?.length && body.exercises.length <= 30, 422, 'A routine needs a name, a category and an exercise')
  need(new Set(body.exercises.map((x) => x.exercise_id)).size === body.exercises.length, 422, 'An exercise can be in a routine only once')
  return {
    name: body.name.trim(),
    categories: categories.filter((c) => body.category_ids.includes(c.id)),
    exercises: body.exercises.map((x) => ({ exercise: need(exercises.find((e) => e.id === x.exercise_id), 404, 'Exercise not found'), target_sets: x.target_sets ?? null })),
  }
}

function createSession(user, body, start, end) {
  need(body.mood == null || MOODS.includes(body.mood), 422, 'Unknown mood')
  need(body.category_ids?.length || body.routine_id, 422, 'Choose at least one category')
  const routine = body.routine_id ? need(routines.find((r) => r.id === body.routine_id && r.owner === user.id), 404, 'Routine not found') : null
  if (routine && (routine.last_used_on ?? '') < body.date) routine.last_used_on = body.date
  const s = {
    id: id(), owner: user.id, date: body.date, mood: body.mood ?? null, notes: null,
    started_at: start.toISOString(), ended_at: end?.toISOString() ?? null, auto_end_at: new Date(+start + TWO_HOURS).toISOString(),
    categories: body.category_ids?.length ? categories.filter((c) => body.category_ids.includes(c.id)) : routine.categories,
    exercises: (routine?.exercises ?? []).map((x, i) => ({ id: id(), position: i + 1, target_sets: x.target_sets, exercise: x.exercise, sets: [] })),
  }
  sessions.push(s)
  return s
}

const routes = [
  ['GET', '/health', () => ({ status: 'ok' }), 'open'],
  ['POST', '/auth/login', ({ body }) => login(need(users.find((u) => u.email === body.email?.toLowerCase() && u.password === body.password), 401, 'Wrong email or password')), 'open'],
  ['POST', '/auth/signup', ({ body }) => {
    const email = body.email.toLowerCase()
    need(!users.some((u) => u.email === email), 409, 'This email is already registered')
    const invite = need(invites.find((i) => i.code === body.invite_code && i.email === email && !i.used_at), 403, 'This invite code is not valid for this email')
    const user = newUser({ id: id(), email, name: body.name, password: body.password })
    users.push(user)
    invite.used_at = new Date().toISOString()
    return [201, login(user)]
  }, 'open'],
  ['GET', '/auth/me', ({ user }) => showUser(user)],
  ['PATCH', '/auth/me', ({ user, body, today }) => {
    const ranges = { height_cm: [100, 250], target_weight_kg: [30, 300], weekly_goal: [1, 7] }
    for (const [k, [lo, hi]] of Object.entries(ranges)) if (body[k] != null) need(body[k] >= lo && body[k] <= hi, 422, `${k} is out of range`)
    need(!('name' in body) || body.name?.trim(), 422, 'Name is required')
    if (body.phase && body.phase !== user.phase && !body.phase_started_on) body.phase_started_on = today
    if (body.phase === null) body.phase_started_on = null
    for (const k of ['name', 'height_cm', 'phase', 'phase_started_on', 'target_weight_kg', 'weekly_goal', 'theme']) if (k in body) user[k] = body[k]
    return showUser(user)
  }],
  ['PUT', '/auth/password', ({ user, body }) => {
    need(user.password === body.current_password, 400, 'The current password is wrong')
    need(body.new_password?.length >= 8, 422, 'The password needs at least 8 characters')
    user.password = body.new_password
    user.version++
    return login(user)
  }],
  ['GET', '/admin/users', () => users.map((u) => {
    const own = sessions.filter((s) => s.owner === u.id)
    return { id: u.id, email: u.email, name: u.name, is_admin: u.is_admin, created_at: u.created_at, sessions: own.length, last_session_date: own.map((s) => s.date).sort().at(-1) ?? null }
  }), 'admin'],
  ['PUT', '/admin/users/:id/password', ({ p, body }) => {
    const u = need(users.find((x) => x.id === p.id), 404, 'User not found')
    need(body.new_password?.length >= 8, 422, 'The password needs at least 8 characters')
    u.password = body.new_password
    u.version++
    return [204]
  }, 'admin'],
  ['DELETE', '/admin/users/:id', ({ p }) => {
    const u = need(users.find((x) => x.id === p.id), 404, 'User not found')
    need(!u.is_admin, 400, 'Admins cannot be deleted')
    users.splice(users.indexOf(u), 1)
    sessions = sessions.filter((s) => s.owner !== u.id)
    measurements = measurements.filter((m) => m.owner !== u.id)
    return [204]
  }, 'admin'],
  ['GET', '/measurements', ({ user, q }) => measurements.filter((m) => m.owner === user.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, Number(q.get('limit') || 100)).map(showMeasurement)],
  ['PUT', '/measurements/:date', ({ user, body, p }) => {
    const keys = ['weight_kg', 'body_fat_pct', 'chest_cm', 'waist_cm', 'hips_cm', 'shoulders_cm', 'arms_cm', 'thighs_cm']
    const old = measurements.find((m) => m.owner === user.id && m.date === p.date)
    const next = { id: id(), owner: user.id, date: p.date, notes: null, ...Object.fromEntries(keys.map((k) => [k, null])), ...old, ...Object.fromEntries(Object.entries(body).filter(([k]) => keys.includes(k) || k === 'notes')) }
    need(keys.some((k) => next[k] != null), 422, 'Enter at least one value')
    measurements = [...measurements.filter((m) => m !== old), next]
    return showMeasurement(next)
  }],
  ['DELETE', '/measurements/:id', ({ user, p }) => {
    const m = need(measurements.find((x) => x.owner === user.id && x.id === p.id), 404, 'Measurement not found')
    measurements = measurements.filter((x) => x !== m)
    return [204]
  }],
  ['GET', '/stats/overview', ({ user, q, mine }) => overview({ sessions: mine(), measurements: measurements.filter((m) => m.owner === user.id), categories, user, today: q.get('today'), paws: (s) => totalPaws(pawsFor(user.id).get(s.id)) })],
  ['GET', '/stats/paws', ({ mine, user, q }) => {
    const rated = pawsFor(user.id)
    const months = new Map([[q.get('today').slice(0, 7), new Map()]])
    for (const s of mine().sort((a, b) => b.date.localeCompare(a.date))) {
      const month = months.get(s.date.slice(0, 7)) ?? new Map()
      months.set(s.date.slice(0, 7), month)
      for (const [exercise_id, r] of rated.get(s.id)) if (r.paws) month.set(exercise_id, { exercise_id, name: r.name, paws: r.paws + (month.get(exercise_id)?.paws ?? 0) })
    }
    return [...months].slice(0, 12).map(([m, list]) => ({ month: `${m}-01`, paws: totalPaws(list), exercises: [...list.values()].sort((a, b) => b.paws - a.paws) }))
  }],
  ['GET', '/stats/recap', ({ user, q, mine }) => {
    const [today, month] = [q.get('today'), q.get('month')]
    need(/^\d{4}-(0[1-9]|1[0-2])$/.test(month) && month <= today.slice(0, 7), 422, 'month: Must be a month up to this one')
    const rated = pawsFor(user.id)
    return recap({ sessions: mine(), measurements: measurements.filter((m) => m.owner === user.id), today, month, rated: (s) => rated.get(s.id) })
  }],
  ['GET', '/stats/exercises', ({ mine, showExercise }) => loggedExercises(mine(), showExercise)],
  ['GET', '/stats/exercises/:id', ({ mine, p, showExercise }) => need(exerciseHistory(mine(), p.id, showExercise), 404, 'Not logged yet')],
  ['PUT', '/exercises/:id/favorite', ({ user, p }) => {
    need(exercises.some((e) => e.id === p.id), 404, 'Exercise not found')
    user.favorites.add(p.id)
    return [204]
  }],
  ['DELETE', '/exercises/:id/favorite', ({ user, p }) => {
    user.favorites.delete(p.id)
    return [204]
  }],
  ['GET', '/admin/invites', () => [...invites].sort((a, b) => b.created_at.localeCompare(a.created_at)), 'admin'],
  ['POST', '/admin/invites', ({ body }) => {
    const email = body.email.toLowerCase()
    need(!users.some((u) => u.email === email) && !invites.some((i) => i.email === email && !i.used_at), 409, 'This email is registered or already has an unused code')
    const invite = { id: id(), code: Math.random().toString(36).slice(2, 14), email, created_at: new Date().toISOString(), used_at: null }
    invites.push(invite)
    return [201, invite]
  }, 'admin'],
  ['DELETE', '/admin/invites/:id', ({ p }) => {
    const i = invites.findIndex((x) => x.id === p.id)
    need(i >= 0, 404, 'Invite not found')
    need(!invites[i].used_at, 409, 'This invite was already used')
    invites.splice(i, 1)
    return [204]
  }, 'admin'],
  ['GET', '/categories', () => categories],
  ['GET', '/exercises', ({ q, user, showExercise }) => {
    const squash = (s) => s.toLowerCase().replace(/[-\s]/g, '')
    const words = (q.get('q') || '').split(/\s+/).filter(Boolean).map((w) => squash(w).replace(/s$/, ''))
    const cat = categories.find((c) => c.id === Number(q.get('category_id')))
    const ids = !cat || cat.slug === 'full-body' ? null : [cat, ...(INCLUDES[cat.slug] || []).map((s) => bySlug[s])].map((c) => c.id)
    const found = exercises
      .filter((e) => (e.owner === null || e.owner === user.id) && (!ids || ids.includes(e.category_id)) && words.every((w) => squash(e.name).includes(w)) && (q.get('favorites') !== 'true' || user.favorites.has(e.id)))
      .sort((a, b) => (words.length ? (squash(b.name) === words.join('')) - (squash(a.name) === words.join('')) : 0) || user.favorites.has(b.id) - user.favorites.has(a.id) || b.is_common - a.is_common || a.name.localeCompare(b.name))
    const offset = Number(q.get('offset') || 0)
    return { items: found.slice(offset, offset + Number(q.get('limit') || 50)).map(showExercise), total: found.length }
  }],
  ['POST', '/exercises', ({ body, user, showExercise }) => {
    need(body.name?.trim() && FIELDS[body.tracking_type], 422, 'Name and tracking type are required')
    const e = { id: id(), name: body.name.trim(), category_id: body.category_id ?? null, tracking_type: body.tracking_type, equipment: body.equipment ?? null, primary_muscles: [], secondary_muscles: [], instructions: [], is_common: false, owner: user.id }
    exercises.push(e)
    return [201, showExercise(e)]
  }],
  ['GET', '/exercises/:id/alternatives', ({ p, q, user, showExercise }) => {
    const of = need(exercises.find((e) => e.id === p.id), 404, 'Exercise not found')
    const inReps = (e) => ['weight_reps', 'bodyweight_reps'].includes(e.tracking_type)
    const overlap = (a, b) => (a.length + b.length ? a.filter((x) => b.includes(x)).length / new Set([...a, ...b]).size : 1)
    const score = (e) => {
      const primary = overlap(of.primary_muscles, e.primary_muscles)
      return primary && 0.6 * primary + 0.4 * overlap(of.secondary_muscles, e.secondary_muscles) + 0.2 * e.is_common + 0.1 * user.favorites.has(e.id)
    }
    return exercises
      .filter((e) => e !== of && (e.owner === null || e.owner === user.id) && (e.tracking_type === of.tracking_type || (inReps(e) && inReps(of))) && score(e))
      .sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name))
      .slice(0, Number(q.get('limit') || 12))
      .map(showExercise)
  }],
  ['GET', '/exercises/:id', ({ p, showExercise }) => {
    const { instructions, ...e } = need(exercises.find((x) => x.id === p.id), 404, 'Exercise not found')
    return { ...showExercise(e), instructions }
  }],
  ['GET', '/routines', ({ user }) => routines.filter((r) => r.owner === user.id).sort((a, b) => (b.last_used_on ?? '').localeCompare(a.last_used_on ?? '') || a.name.localeCompare(b.name)).map(showRoutine)],
  ['POST', '/routines', ({ user, body }) => {
    const r = { id: id(), owner: user.id, last_used_on: null, ...readRoutine(body) }
    routines.push(r)
    return [201, showRoutine(r)]
  }],
  ['PUT', '/routines/:id', ({ user, body, p }) => showRoutine(Object.assign(need(routines.find((r) => r.id === p.id && r.owner === user.id), 404, 'Routine not found'), readRoutine(body)))],
  ['DELETE', '/routines/:id', ({ user, p }) => {
    const r = need(routines.find((x) => x.id === p.id && x.owner === user.id), 404, 'Routine not found')
    routines = routines.filter((x) => x !== r)
    return [204]
  }],
  ['POST', '/sessions', ({ body, user, mine }) => {
    need(!mine().some((s) => !s.ended_at), 409, 'A session is already open')
    need(Math.abs(Date.parse(body.date) - Date.parse(new Date().toISOString().slice(0, 10))) <= 864e5, 422, 'The date is too far from today')
    return [201, showSession(createSession(user, body, new Date(), null))]
  }],
  ['POST', '/sessions/past', ({ body, user }) => {
    need([body.started_at, body.ended_at].every((t) => /(Z|[+-]\d\d:\d\d)$/.test(t)), 422, 'Times need an offset')
    const [start, end] = [new Date(body.started_at), new Date(body.ended_at)]
    need(end > start && end - start <= 6 * 36e5 && end <= Date.now() && Date.now() - start < 2 * 366 * 864e5, 422, 'The times of this workout are not valid')
    return [201, showSession(createSession(user, body, start, end))]
  }],
  ['GET', '/sessions/active', ({ mine }) => mine().filter((s) => !s.ended_at).map(showSession)[0] ?? null],
  ['GET', '/sessions', ({ q, mine, user }, rated = pawsFor(user.id)) => mine()
    .filter((s) => s.date >= q.get('from') && s.date <= q.get('to'))
    .sort((a, b) => a.date.localeCompare(b.date) || a.started_at.localeCompare(b.started_at))
    .map(({ exercises: list, notes, auto_end_at, owner, arranged, ...s }) => ({ ...s, exercise_count: list.length, set_count: list.reduce((n, e) => n + e.sets.length, 0), paws: totalPaws(rated.get(s.id)) }))],
  ['GET', '/sessions/:id', ({ s }) => showSession(s)],
  ['PATCH', '/sessions/:id', ({ s, body }) => {
    if (body.category_ids) s.categories = categories.filter((c) => body.category_ids.includes(c.id))
    if ('mood' in body) s.mood = body.mood
    if ('notes' in body) s.notes = body.notes
    return showSession(s)
  }],
  ['POST', '/sessions/:id/end', ({ s }) => {
    s.ended_at ??= new Date().toISOString()
    return showSession(s)
  }],
  ['DELETE', '/sessions/:id', ({ s }) => {
    sessions = sessions.filter((x) => x !== s)
    return [204]
  }],
  ['POST', '/sessions/:id/exercises', ({ s, body }) => {
    const exercise = need(exercises.find((e) => e.id === body.exercise_id), 404, 'Exercise not found')
    const se = { id: id(), position: s.exercises.length + 1, target_sets: null, exercise, sets: [] }
    if (s.arranged) s.exercises.unshift(se)
    else s.exercises.push(se)
    renumber(s)
    return [201, showItem(s, se)]
  }],
  ['PUT', '/sessions/:id/exercises/order', ({ s, body }) => {
    need([...body.entry_ids].sort().join() === s.exercises.map((e) => e.id).sort().join(), 409, 'The exercises changed in the meantime')
    s.exercises = body.entry_ids.map((x) => s.exercises.find((e) => e.id === x))
    s.arranged = true
    renumber(s)
    return [204]
  }],
  ['PUT', '/sessions/:id/exercises/:se', ({ s, se, body }) => {
    const exercise = need(exercises.find((e) => e.id === body.exercise_id), 404, 'Exercise not found')
    if (exercise === se.exercise) return showSession(s)
    if (!se.sets.length || body.move_sets) {
      need(!se.sets.length || exercise.tracking_type === se.exercise.tracking_type, 422, 'exercise id: These sets do not fit that exercise')
      se.exercise = exercise
    } else {
      const done = Math.max(1, se.sets.filter((x) => !x.is_warmup).length)
      s.exercises.splice(s.exercises.indexOf(se) + 1, 0, { id: id(), target_sets: se.target_sets && Math.max(1, se.target_sets - done), exercise, sets: [] })
      if (se.target_sets) se.target_sets = done
      renumber(s)
    }
    return showSession(s)
  }],
  ['DELETE', '/sessions/:id/exercises/:se', ({ s, se }) => {
    s.exercises = s.exercises.filter((e) => e !== se)
    renumber(s)
    return [204]
  }],
  ['POST', '/sessions/:id/exercises/:se/sets', ({ se, body }) => {
    const set = makeSet(se.sets.length + 1, checkSet(se.exercise.tracking_type, body))
    se.sets.push(set)
    return [201, set]
  }],
  ['PUT', '/sessions/:id/exercises/:se/sets/:set', ({ se, set, body }) => Object.assign(set, checkSet(se.exercise.tracking_type, body))],
  ['DELETE', '/sessions/:id/exercises/:se/sets/:set', ({ se, set }) => {
    se.sets = se.sets.filter((x) => x !== set)
    se.sets.forEach((x, i) => (x.set_number = i + 1))
    return [204]
  }],
].map(([method, path, run, access]) => ({ method, run, access, re: new RegExp(`^${path.replace(/:(\w+)/g, (_, k) => `(?<${k}>${k === 'date' ? '[\\d-]+' : '\\d+'})`)}$`) }))

let failure = { count: 0 }

function handle(req, url, body) {
  if (url.pathname === '/__mock/fail') return [200, (failure = body)]
  if (url.pathname === '/__mock/age') {
    const s = sessions.find((x) => !x.ended_at)
    s.started_at = new Date(Date.now() - body.minutes * 60000).toISOString()
    s.auto_end_at = new Date(Date.parse(s.started_at) + TWO_HOURS).toISOString()
    return [200, {}]
  }
  const path = url.pathname.replace(/^\/api/, '')
  for (const r of routes) {
    const match = r.method === req.method && path.match(r.re)
    if (!match) continue
    const user = users.find((u) => req.headers.authorization === `Bearer mock-${u.id}-${u.version}`)
    if (r.access !== 'open') need(user, 401, 'Not signed in')
    if (r.access === 'admin') need(user.is_admin, 403, 'Admins only')
    expire()
    const p = Object.fromEntries(Object.entries(match.groups || {}).map(([k, v]) => [k, k === 'date' ? v : Number(v)]))
    const ctx = { p, body, user, q: url.searchParams, today: ymd(new Date()), showExercise: user && showExerciseTo(user), mine: () => sessions.filter((s) => s.owner === user.id) }
    if (path.startsWith('/sessions/') && p.id) ctx.s = need(ctx.mine().find((s) => s.id === p.id), 404, 'Session not found')
    if (p.se) ctx.se = need(ctx.s.exercises.find((e) => e.id === p.se), 404, 'Exercise not found in this session')
    if (p.set) ctx.set = need(ctx.se.sets.find((x) => x.id === p.set), 404, 'Set not found')
    const out = r.run(ctx)
    return Array.isArray(out) && typeof out[0] === 'number' ? out : [200, out]
  }
  throw new Fail(404, 'Not Found')
}

createServer(async (req, res) => {
  let raw = ''
  for await (const chunk of req) raw += chunk
  const url = new URL(req.url, 'http://mock')
  const fails = req.method !== 'GET' && !url.pathname.startsWith('/__mock') && failure.count > 0
  if (fails) failure.count--
  const send = (status, data) => {
    if (fails && !failure.status) return req.socket.destroy()
    res.writeHead(status, { 'Content-Type': 'application/json' })
    res.end(status === 204 ? undefined : JSON.stringify(data))
  }
  if (fails && !failure.afterSave) return send(failure.status, { detail: 'Mock failure' })
  try {
    send(...handle(req, url, raw ? JSON.parse(raw) : {}))
  } catch (e) {
    send(e.status || 500, { detail: e.message })
  }
}).listen(Number(process.env.MOCK_PORT || 5291), '127.0.0.1', () => console.log('Mock API ready'))
