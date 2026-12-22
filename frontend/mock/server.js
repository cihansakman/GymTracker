// In-memory stand-in for the API, following docs/API.md. Development only: `npm run mock`.
// Accounts: admin@example.com and friend@example.com, password "password".
// Extra controls: POST /__mock/fail {count, status, afterSave}  the next writes fail (status 0 drops the connection)
//                 POST /__mock/age {minutes}                    the open session started that long ago
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'

const seed = JSON.parse(readFileSync(new URL('../../backend/app/seed/exercises.json', import.meta.url)))
const TWO_HOURS = 2 * 3600 * 1000
const MOODS = ['strong', 'energetic', 'calm', 'tired', 'sore', 'grumpy']

let nextId = 1000
const id = () => nextId++
const categories = [
  ['full-body', 'Full Body', '#5B3F86'], ['upper-body', 'Upper Body', '#5174A6'], ['lower-body', 'Lower Body', '#4E6F0F'],
  ['chest', 'Chest', '#763122'], ['back', 'Back', '#075359'], ['shoulders', 'Shoulders', '#AA7308'], ['arms', 'Arms', '#E78BAF'],
  ['legs', 'Legs', '#E79848'], ['core', 'Core', '#69A477'], ['cardio', 'Cardio', '#BA4A5D'],
].map(([slug, name, color_hex], i) => ({ id: i + 1, slug, name, color_hex }))
const bySlug = Object.fromEntries(categories.map((c) => [c.slug, c]))
const INCLUDES = { 'upper-body': ['chest', 'back', 'shoulders', 'arms'], 'lower-body': ['legs'] }

const exercises = seed.map(({ category, source_id, ...e }, i) => ({ ...e, id: i + 1, category_id: bySlug[category]?.id ?? null, owner: null }))
const users = [
  { id: 1, email: 'admin@example.com', name: 'Alex', is_admin: true, password: 'password' },
  { id: 2, email: 'friend@example.com', name: 'Robin', is_admin: false, password: 'password' },
]
const invites = [
  { id: 1, code: 'k3vQ9-example-code', email: 'new.member@example.com', created_at: new Date().toISOString(), used_at: null },
  { id: 2, code: 'used-example-code', email: 'friend@example.com', created_at: new Date(Date.now() - 9e8).toISOString(), used_at: new Date(Date.now() - 8e8).toISOString() },
]
let sessions = []

const pad = (n) => String(n).padStart(2, '0')
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

function seedSessions() {
  const plans = [['chest', 'arms'], ['back'], ['legs', 'core'], ['full-body'], ['shoulders', 'arms', 'cardio'], ['upper-body'], ['lower-body', 'cardio'], ['chest', 'back', 'shoulders', 'arms']]
  const picks = ['weight_reps', 'bodyweight_reps', 'duration', 'distance_duration'].map((t) => exercises.find((e) => e.tracking_type === t && e.is_common) || exercises.find((e) => e.tracking_type === t))
  const values = [{ weight_kg: 62.5, reps: 8 }, { weight_kg: -15, reps: 6 }, { duration_s: 90 }, { duration_s: 1500, distance_m: 5000 }]
  for (let back = 1, n = 0; back < 60; back += 1 + (n % 3 === 0) + (n % 4 === 1), n++) {
    const start = new Date()
    start.setDate(start.getDate() - back)
    start.setHours(18, 10, 0, 0)
    sessions.push({
      id: id(), owner: 1, date: ymd(start), mood: MOODS[n % 6], notes: null,
      started_at: start.toISOString(), ended_at: new Date(+start + (45 + n) * 60000).toISOString(), auto_end_at: new Date(+start + TWO_HOURS).toISOString(),
      categories: plans[n % plans.length].map((s) => bySlug[s]),
      exercises: picks.map((e, i) => ({ id: id(), position: i + 1, exercise: e, sets: [1, 2].map((k) => makeSet(k, { ...values[i], is_warmup: k === 1 && i === 0 })) })),
    })
  }
}
const makeSet = (set_number, v) => ({ id: id(), set_number, weight_kg: null, reps: null, duration_s: null, distance_m: null, is_warmup: false, ...v })
seedSessions()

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
const showExercise = ({ owner, instructions, source_id, ...e }) => e
const showSession = ({ owner, ...s }) => ({ ...s, exercises: s.exercises.map((x) => ({ ...x, exercise: showExercise(x.exercise) })) })
const showUser = ({ password, ...u }) => u
const login = (u) => ({ access_token: `mock-${u.id}`, token_type: 'bearer', user: showUser(u) })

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

const routes = [
  ['GET', '/health', () => ({ status: 'ok' }), 'open'],
  ['POST', '/auth/login', ({ body }) => login(need(users.find((u) => u.email === body.email?.toLowerCase() && u.password === body.password), 401, 'Wrong email or password')), 'open'],
  ['POST', '/auth/signup', ({ body }) => {
    const email = body.email.toLowerCase()
    need(!users.some((u) => u.email === email), 409, 'This email is already registered')
    const invite = need(invites.find((i) => i.code === body.invite_code && i.email === email && !i.used_at), 403, 'This invite code is not valid for this email')
    const user = { id: id(), email, name: body.name, is_admin: false, password: body.password }
    users.push(user)
    invite.used_at = new Date().toISOString()
    return [201, login(user)]
  }, 'open'],
  ['GET', '/auth/me', ({ user }) => showUser(user)],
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
  ['GET', '/exercises', ({ q, user }) => {
    const squash = (s) => s.toLowerCase().replace(/[-\s]/g, '')
    const words = (q.get('q') || '').split(/\s+/).filter(Boolean).map(squash)
    const cat = categories.find((c) => c.id === Number(q.get('category_id')))
    const ids = !cat || cat.slug === 'full-body' ? null : [cat, ...(INCLUDES[cat.slug] || []).map((s) => bySlug[s])].map((c) => c.id)
    const found = exercises
      .filter((e) => (e.owner === null || e.owner === user.id) && (!ids || ids.includes(e.category_id)) && words.every((w) => squash(e.name).includes(w)))
      .sort((a, b) => b.is_common - a.is_common || a.name.localeCompare(b.name))
    const offset = Number(q.get('offset') || 0)
    return { items: found.slice(offset, offset + Number(q.get('limit') || 50)).map(showExercise), total: found.length }
  }],
  ['POST', '/exercises', ({ body, user }) => {
    need(body.name?.trim() && FIELDS[body.tracking_type], 422, 'Name and tracking type are required')
    const e = { id: id(), name: body.name.trim(), category_id: body.category_id ?? null, tracking_type: body.tracking_type, equipment: body.equipment ?? null, primary_muscles: [], secondary_muscles: [], instructions: [], is_common: false, owner: user.id }
    exercises.push(e)
    return [201, showExercise(e)]
  }],
  ['GET', '/exercises/:id', ({ p }) => {
    const { instructions, ...e } = need(exercises.find((x) => x.id === p.id), 404, 'Exercise not found')
    return { ...showExercise(e), instructions }
  }],
  ['POST', '/sessions', ({ body, user, mine }) => {
    need(!mine().some((s) => !s.ended_at), 409, 'A session is already open')
    need(body.category_ids?.length && (body.mood == null || MOODS.includes(body.mood)), 422, 'Choose at least one category')
    need(Math.abs(Date.parse(body.date) - Date.parse(new Date().toISOString().slice(0, 10))) <= 864e5, 422, 'The date is too far from today')
    const now = Date.now()
    const s = { id: id(), owner: user.id, date: body.date, mood: body.mood ?? null, started_at: new Date(now).toISOString(), ended_at: null, auto_end_at: new Date(now + TWO_HOURS).toISOString(), notes: null, categories: categories.filter((c) => body.category_ids.includes(c.id)), exercises: [] }
    sessions.push(s)
    return [201, showSession(s)]
  }],
  ['GET', '/sessions/active', ({ mine }) => mine().filter((s) => !s.ended_at).map(showSession)[0] ?? null],
  ['GET', '/sessions', ({ q, mine }) => mine()
    .filter((s) => s.date >= q.get('from') && s.date <= q.get('to'))
    .sort((a, b) => a.date.localeCompare(b.date) || a.started_at.localeCompare(b.started_at))
    .map(({ exercises: list, notes, auto_end_at, owner, ...s }) => ({ ...s, exercise_count: list.length, set_count: list.reduce((n, e) => n + e.sets.length, 0) }))],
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
    need(!s.ended_at, 409, 'This session has ended')
    const exercise = need(exercises.find((e) => e.id === body.exercise_id), 404, 'Exercise not found')
    const se = { id: id(), position: s.exercises.length + 1, exercise, sets: [] }
    s.exercises.push(se)
    return [201, { ...se, exercise: showExercise(exercise) }]
  }],
  ['DELETE', '/sessions/:id/exercises/:se', ({ s, se }) => {
    s.exercises = s.exercises.filter((e) => e !== se)
    s.exercises.forEach((e, i) => (e.position = i + 1))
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
].map(([method, path, run, access]) => ({ method, run, access, re: new RegExp(`^${path.replace(/:(\w+)/g, '(?<$1>\\d+)')}$`) }))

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
    const user = users.find((u) => req.headers.authorization === `Bearer mock-${u.id}`)
    if (r.access !== 'open') need(user, 401, 'Not signed in')
    if (r.access === 'admin') need(user.is_admin, 403, 'Admins only')
    expire()
    const p = Object.fromEntries(Object.entries(match.groups || {}).map(([k, v]) => [k, Number(v)]))
    const ctx = { p, body, user, q: url.searchParams, mine: () => sessions.filter((s) => s.owner === user.id) }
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
