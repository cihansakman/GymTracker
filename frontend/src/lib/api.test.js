import { afterEach, beforeEach, expect, it, vi } from 'vitest'

let api, slowRequests, calls
const store = new Map()
const answer = (status, data = {}) => ({ status, ok: status < 400, text: async () => JSON.stringify(data) })

/** `plan(call number, path)` answers with a response, or throws. */
const serve = (plan) => {
  calls = []
  vi.stubGlobal('fetch', async (url, { method }) => {
    calls.push(`${method} ${url}`)
    return plan(calls.length, url)
  })
}
const after = (ms, value) => new Promise((done) => setTimeout(() => done(value), ms))
const offline = () => { throw new TypeError('Load failed') }

beforeEach(async () => {
  vi.useFakeTimers()
  store.clear()
  vi.stubGlobal('localStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) })
  vi.resetModules() // every test starts with a sleeping server
  ;({ api, slowRequests } = await import('./api'))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('waits for a server that needs a minute, and says so meanwhile', async () => {
  serve(() => after(60_000, answer(200, { hello: 1 })))
  const result = api.get('/x')
  await vi.advanceTimersByTimeAsync(2000)
  expect(slowRequests.get()).toBe(null)
  await vi.advanceTimersByTimeAsync(1000)
  expect(slowRequests.get()).toBe('waking')
  await vi.advanceTimersByTimeAsync(58_000)
  expect(await result).toEqual({ hello: 1 })
  expect(slowRequests.get()).toBe(null)
  expect(calls).toHaveLength(1)
})

it('reads again while the hosting answers for the server', async () => {
  serve((n) => answer(n < 4 ? 502 : 200, { n }))
  const result = api.get('/x')
  await vi.advanceTimersByTimeAsync(10_000)
  expect(await result).toEqual({ n: 4 })
})

it('wakes the server before writing, and writes once', async () => {
  serve((n, url) => (url.endsWith('/health') ? after(50_000, answer(200)) : answer(201, { id: 1 })))
  const both = Promise.all([api.post('/sets', {}), api.post('/other', {})])
  await vi.advanceTimersByTimeAsync(51_000)
  expect(await both).toEqual([{ id: 1 }, { id: 1 }])
  expect(calls).toEqual(['GET /api/health', 'POST /api/sets', 'POST /api/other'])
  await api.post('/sets', {})
  expect(calls).toHaveLength(4) // still awake
  vi.setSystemTime(Date.now() + 11 * 60_000)
  const later = api.post('/sets', {})
  await vi.advanceTimersByTimeAsync(51_000)
  await later
  expect(calls.slice(4)).toEqual(['GET /api/health', 'POST /api/sets'])
})

it('never repeats a write that may have arrived', async () => {
  serve((n, url) => (url.endsWith('/health') ? answer(200) : answer(502)))
  const error = await api.post('/sets', {}).catch((e) => e)
  expect([error.status, error.uncertain]).toEqual([502, true])
  expect(calls).toHaveLength(2)
})

it('reports a missing connection within seconds', async () => {
  serve(offline)
  const read = api.get('/x').catch((e) => e)
  const write = api.post('/sets', {}).catch((e) => e)
  await vi.advanceTimersByTimeAsync(8000)
  expect((await read).message).toMatch('Could not reach the server')
  expect((await write).uncertain).toBe(false) // it was never sent
  expect(calls.some((c) => c.startsWith('POST'))).toBe(false)
})

it('passes real errors on at once', async () => {
  serve(() => answer(404, { detail: 'Not found' }))
  await expect(api.get('/x')).rejects.toMatchObject({ message: 'Not found', status: 404, uncertain: false })
  expect(calls).toHaveLength(1)
})
