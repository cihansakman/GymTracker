const KEY = 'gymtracker.token'

export const getToken = () => localStorage.getItem(KEY)
export const setToken = (t) => (t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY))

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
  /** The request may have been carried out although we never saw the answer. */
  get uncertain() {
    return this.status === 0 || this.status >= 500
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

async function request(method, path, body) {
  const token = getToken()
  let res
  let data = null
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    })
    const text = await res.text()
    if (text) {
      try {
        data = JSON.parse(text)
      } catch {
        // An HTML error page from a proxy; the status below says enough.
      }
    }
  } catch {
    throw new ApiError('Could not reach the server. Check your connection and try again.', 0)
  }
  if (res.ok) return data
  // Ignore a late 401 that belongs to a token we have already replaced.
  if (res.status === 401 && token && token === getToken()) onUnauthorized()
  throw new ApiError(messageFrom(data, res.status), res.status)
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
