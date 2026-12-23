const KEY = 'gymtracker.token'

export const getToken = () => localStorage.getItem(KEY)
export const setToken = (t) => (t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY))

export class ApiError extends Error {
  constructor(message, status, sent = true) {
    super(message)
    this.status = status
    this.sent = sent
  }
  /** The request may have been carried out although we never saw the answer. */
  get uncertain() {
    return this.sent && (this.status === 0 || this.status >= 500)
  }
}

let onUnauthorized = () => {}
export const setUnauthorizedHandler = (fn) => (onUnauthorized = fn)

function messageFrom(data, status) {
  const d = data?.detail
  if (typeof d === 'string') return d
  if (Array.isArray(d) && d.length) {
    return d
      .map(({ loc, msg }) => {
        const field = loc?.at(-1)
        const text = String(msg).replace(/^Value error, /, '')
        return typeof field === 'string' && field !== 'body' ? `${field.replaceAll('_', ' ')}: ${text}` : text
      })
      .join('. ')
  }
  return status >= 500 ? 'The server had a problem. Please try again.' : 'That did not work. Please try again.'
}

// The free server falls asleep after 15 minutes without use and needs about a minute to wake up. It holds the
// request that wakes it, so waiting is all it takes. Reading is simply patient and tries again. Writing first
// wakes the server with a harmless request, so a change is never sent to a server that may not answer.
const AWAKE_FOR = 10 * 60_000
const HOLD = 100_000 // one attempt at reading
const GIVE_UP = 180_000 // no new attempt after this
const WRITE = 45_000
const SLOW = 2500 // say something after this
const UNREACHABLE = 'Could not reach the server. Check your connection and try again.'

let lastAnswer = -Infinity
let waking = null
const isAwake = () => Date.now() - lastAnswer < AWAKE_FOR
const pause = (ms) => new Promise((done) => setTimeout(done, ms))

/** One attempt. `status` is 0 without an answer. */
async function send(method, path, { body, token, timeout }) {
  try {
    const res = await fetch(`/api${path}`, {
      method,
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
    })
    const text = await res.text()
    // 502 to 504 come from the hosting while our server is not there yet.
    if (res.status < 502 || res.status > 504) lastAnswer = Date.now()
    let data = null
    try {
      data = text ? JSON.parse(text) : null
    } catch {
      // An HTML error page from a proxy; the status says enough.
    }
    return { ok: res.ok, status: res.status, data }
  } catch (e) {
    return { ok: false, status: 0, data: null, timedOut: e.name === 'TimeoutError' }
  }
}

/** Read, and try again while the server is waking up. A missing connection is reported within seconds. */
async function patiently(path, token) {
  const started = Date.now()
  let unreachable = 0
  for (let attempt = 0; ; attempt++) {
    const answer = await send('GET', path, { token, timeout: HOLD })
    if (answer.status && (answer.status < 502 || answer.status > 504)) return answer
    unreachable = answer.status || answer.timedOut ? 0 : unreachable + 1
    if (unreachable > 3 || Date.now() - started > GIVE_UP) return answer
    await pause(Math.min(1000 * 2 ** attempt, 5000))
  }
}

/** Get the server going before it is needed. Requests at the same time share one. */
export function wake() {
  if (isAwake()) return Promise.resolve({ ok: true })
  waking ??= patiently('/health').finally(() => (waking = null))
  return waking
}

// Requests that take noticeably long: null, 'waking' or 'slow'.
let slowCount = 0
let slowState = null
const listeners = new Set()
const setSlow = (by) => {
  slowCount += by
  slowState = slowCount ? (slowState ?? (isAwake() ? 'slow' : 'waking')) : null
  listeners.forEach((fn) => fn())
}
export const slowRequests = {
  get: () => slowState,
  subscribe: (fn) => {
    listeners.add(fn)
    return () => listeners.delete(fn)
  },
}

async function request(method, path, body) {
  let shown = false
  const timer = setTimeout(() => {
    shown = true
    setSlow(1)
  }, SLOW)
  try {
    if (method !== 'GET' && !(await wake()).ok) throw new ApiError(UNREACHABLE, 0, false)
    const token = getToken()
    const answer = method === 'GET' ? await patiently(path, token) : await send(method, path, { body, token, timeout: WRITE })
    if (answer.ok) return answer.data
    if (!answer.status) throw new ApiError(answer.timedOut ? 'The server is taking too long. Please try again.' : UNREACHABLE, 0)
    // Ignore a late 401 that belongs to a token we have already replaced.
    if (answer.status === 401 && token && token === getToken()) onUnauthorized()
    throw new ApiError(messageFrom(answer.data, answer.status), answer.status)
  } finally {
    clearTimeout(timer)
    if (shown) setSlow(-1)
  }
}

export const api = {
  get: (path) => request('GET', path),
  post: (path, body) => request('POST', path, body),
  put: (path, body) => request('PUT', path, body),
  patch: (path, body) => request('PATCH', path, body),
  del: (path) => request('DELETE', path),
}

export const query = (params) =>
  new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString()
