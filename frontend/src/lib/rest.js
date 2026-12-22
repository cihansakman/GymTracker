// The rest timer is two timestamps, so it stays right through a locked phone or a reload.

export const REST_LENGTHS = [60, 90, 120, 150, 180, 240]
const FORGET_AFTER = 5 * 60000

export const startRest = (sessionId, seconds, now) => ({ sessionId, startedAt: now, endsAt: now + seconds * 1000 })

/** Whole seconds left, 0 when it is over. */
export const restLeft = (rest, now) => Math.max(0, Math.ceil((rest.endsAt - now) / 1000))

/** Share of the rest still to go, 1 to 0. */
export const restShare = (rest, now) => Math.min(1, Math.max(0, (rest.endsAt - now) / Math.max(1, rest.endsAt - rest.startedAt)))

/** Add or take seconds. A finished timer counts on from now. */
export const adjustRest = (rest, seconds, now) => ({ ...rest, endsAt: Math.max(now, Math.max(rest.endsAt, now) + seconds * 1000) })

/** A stored timer that still matters to this session, else null. */
export function readRest(json, sessionId, now) {
  try {
    const rest = JSON.parse(json)
    return rest?.sessionId === sessionId && Number.isFinite(rest.endsAt) && now - rest.endsAt < FORGET_AFTER ? rest : null
  } catch {
    return null
  }
}

/** The chosen rest length. The timer is off until the user picks one. */
export function readLength(text) {
  const n = Number(text)
  return text !== null && (n === 0 || REST_LENGTHS.includes(n)) ? n : 0
}
