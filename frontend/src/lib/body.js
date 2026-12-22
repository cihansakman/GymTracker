import { parseNumber } from './sets'

export const BODY_FIELDS = [
  { key: 'weight_kg', label: 'Weight', unit: 'kg', min: 20, max: 400, decimals: 2 },
  { key: 'body_fat_pct', label: 'Body fat', unit: '%', min: 2, max: 70, decimals: 1 },
  { key: 'chest_cm', label: 'Chest', unit: 'cm', min: 10, max: 300, decimals: 1 },
  { key: 'waist_cm', label: 'Waist', unit: 'cm', min: 10, max: 300, decimals: 1 },
  { key: 'hips_cm', label: 'Hips', unit: 'cm', min: 10, max: 300, decimals: 1 },
  { key: 'shoulders_cm', label: 'Shoulders', unit: 'cm', min: 10, max: 300, decimals: 1 },
  { key: 'arms_cm', label: 'Arms', unit: 'cm', min: 10, max: 300, decimals: 1 },
  { key: 'thighs_cm', label: 'Thighs', unit: 'cm', min: 10, max: 300, decimals: 1 },
]

/** Read one optional number: { value } (null when empty) or { error }. */
export function readNumber({ label, unit, min, max, decimals }, text) {
  const value = parseNumber(text, decimals)
  if (value === null) return { value }
  if (Number.isNaN(value)) return { error: `${label} needs a number with at most ${decimals} decimal${decimals === 1 ? '' : 's'}.` }
  if (value < min || value > max) return { error: `${label} must be between ${min} and ${max} ${unit}.` }
  return { value }
}

/**
 * The body to send for a day: only what the user changed against `existing`, the entry of that day.
 * A cleared field is sent as null. Hints from earlier days are never included.
 */
export function buildMeasurement(form, existing = null) {
  const payload = {}
  let filled = 0
  for (const field of BODY_FIELDS) {
    const { value, error } = readNumber(field, form[field.key])
    if (error) return { error, field: field.key }
    if (value !== null) filled++
    if (value !== (existing?.[field.key] ?? null)) payload[field.key] = value
  }
  if (!filled) return { error: 'Enter at least one value.', field: 'weight_kg' }
  if (!Object.keys(payload).length) return { error: 'Nothing has changed yet.' }
  return { payload }
}

export const formFromMeasurement = (m) =>
  Object.fromEntries(BODY_FIELDS.map(({ key }) => [key, m?.[key] == null ? '' : String(m[key])]))

/** Latest known value of every field, from entries that are newest first. */
export const lastValues = (entries) =>
  Object.fromEntries(BODY_FIELDS.map(({ key }) => [key, entries.find((e) => e[key] != null)?.[key] ?? null]))

/** Per field: the latest value and its change since the previous and the first entry holding it. */
export function bodyChanges(entries) {
  return BODY_FIELDS.flatMap((field) => {
    const values = entries.filter((e) => e[field.key] != null)
    if (!values.length) return []
    const [now, previous] = values
    const first = values.at(-1)
    return [{
      ...field,
      now: now[field.key],
      sincePrevious: previous ? now[field.key] - previous[field.key] : null,
      sinceFirst: previous ? now[field.key] - first[field.key] : null,
    }]
  })
}
