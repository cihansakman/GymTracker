import { formatClock } from './dates'

export const TRACKING_TYPES = [
  { id: 'weight_reps', label: 'Weight and reps', hint: 'Bench press, curls' },
  { id: 'bodyweight_reps', label: 'Bodyweight reps', hint: 'Pull-ups, dips' },
  { id: 'duration', label: 'Time', hint: 'Plank, wall sit' },
  { id: 'distance_duration', label: 'Distance and time', hint: 'Running, rowing' },
]

export const isPerHand = (exercise) => /dumbbell/i.test(exercise.equipment || '')

/** The usual jump between weights in kg: dumbbells go 10, 12, 14, everything else by the smallest plates. */
export const DUMBBELL_STEP = 2
export const WEIGHT_STEP = 2.5
export const weightStep = (exercise) => (isPerHand(exercise) ? DUMBBELL_STEP : WEIGHT_STEP)

/** "62,5" -> 62.5, "" -> null, anything that is not a plain number -> NaN */
export function parseNumber(text, maxDecimals = 2) {
  const t = String(text ?? '').trim().replace(',', '.')
  if (!t) return null
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return NaN
  if ((t.split('.')[1] || '').length > maxDecimals) return NaN
  return Number(t)
}

export const EMPTY_FORM = {
  weight: '',
  load: 'none', // none | added | assisted
  reps: '',
  min: '',
  sec: '',
  km: '',
  warmup: false,
}

/** Fill the form from a logged set. */
export function formFromSet(set) {
  if (!set) return EMPTY_FORM
  const { weight_kg: kg, reps, duration_s: dur, distance_m: m } = set
  return {
    weight: kg == null ? '' : String(Math.abs(kg)),
    load: !kg ? 'none' : kg > 0 ? 'added' : 'assisted',
    reps: reps == null ? '' : String(reps),
    min: dur == null ? '' : String(Math.floor(dur / 60)),
    sec: dur == null ? '' : String(dur % 60).padStart(2, '0'),
    km: m == null ? '' : String(m / 1000),
    warmup: set.is_warmup,
  }
}

/** Seconds in the form: null when both fields are empty, NaN when one is not a whole number. */
export function formSeconds(form) {
  const min = parseNumber(form.min, 0)
  const sec = parseNumber(form.sec, 0)
  return min === null && sec === null ? null : (min ?? 0) * 60 + (sec ?? 0)
}

/** Turn the form into an API body: { payload } or { error, field }. */
export function buildSetPayload(type, form) {
  const payload = {
    weight_kg: null,
    reps: null,
    duration_s: null,
    distance_m: null,
    is_warmup: !!form.warmup,
  }
  const fail = (field, error) => ({ field, error })

  const usesLoad = type === 'bodyweight_reps' || type === 'duration'
  if (type === 'weight_reps' || (usesLoad && form.load !== 'none')) {
    const kg = parseNumber(form.weight)
    const assisted = type === 'bodyweight_reps' && form.load === 'assisted'
    if (kg === null) return fail('weight', usesLoad ? 'Enter the kg, or switch the extra weight off.' : 'Enter the weight. 0 is fine.')
    if (Number.isNaN(kg)) return fail('weight', 'Weight needs a number with at most 2 decimals.')
    if (kg > (assisted ? 500 : 1500)) return fail('weight', `Weight can be at most ${assisted ? 500 : 1500} kg.`)
    payload.weight_kg = assisted && kg ? -kg : kg
  }

  if (type === 'weight_reps' || type === 'bodyweight_reps') {
    const reps = parseNumber(form.reps, 0)
    if (reps === null) return fail('reps', 'Enter the reps.')
    if (!(reps >= 1 && reps <= 1000)) return fail('reps', 'Reps must be a whole number from 1 to 1000.')
    payload.reps = reps
  } else {
    const s = formSeconds(form)
    if (!s && !Number.isNaN(s)) return fail('time', 'Enter the time.')
    if (!(s <= 86400)) return fail('time', 'Time needs whole minutes and seconds, at most 24 hours.')
    payload.duration_s = s
  }

  if (type === 'distance_duration') {
    const km = parseNumber(form.km, 3)
    if (km !== null) {
      const m = Math.round(km * 1000)
      if (!(m >= 1 && m <= 500000)) return fail('km', 'Distance must be up to 500 km, or left empty.')
      payload.distance_m = m
    }
  }
  return { payload }
}

/** Step a numeric field; an unreadable value starts from zero. */
export function stepValue(text, step, { min = 0, max = Infinity, decimals = 2 } = {}) {
  const now = parseNumber(text, 3) || 0
  return String(Number(Math.min(max, Math.max(min, now + step)).toFixed(decimals)))
}

export const formatKg = (kg) => `${Number(kg)} kg`

export const formatDistance = (m) => (m < 1000 ? `${m} m` : `${Number((m / 1000).toFixed(2))} km`)

/** Short text for a logged set, such as "60 kg × 8". */
export function describeSet(type, set) {
  const { weight_kg: kg, reps, duration_s: dur, distance_m: m } = set
  if (type === 'weight_reps') return `${formatKg(kg)} × ${reps}`
  if (type === 'bodyweight_reps') {
    if (!kg) return `${reps} reps`
    return kg > 0 ? `+${formatKg(kg)} × ${reps}` : `${formatKg(-kg)} assist × ${reps}`
  }
  const parts = [formatClock(dur)]
  if (m != null) parts.unshift(formatDistance(m))
  if (kg) parts.push(formatKg(kg))
  return parts.join(' · ')
}

/** Does a logged set hold exactly what we tried to send? */
export const sameSet = (set, payload) => Object.keys(payload).every((k) => (set[k] ?? null) === payload[k])
