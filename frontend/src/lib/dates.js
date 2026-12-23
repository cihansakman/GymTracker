const pad = (n) => String(n).padStart(2, '0')

/** The calendar date on the user's own clock. toISOString() would give the UTC date. */
export function localDate(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Parse YYYY-MM-DD as local midnight. new Date(str) would read it as UTC. */
export function parseDate(str) {
  const [y, m, d] = str.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** Weeks of a month (month is 0-11), Monday first. Cells outside the month are null. */
export function monthGrid(year, month) {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7
  const days = new Date(year, month + 1, 0).getDate()
  const cells = Array(lead).fill(null)
  for (let d = 1; d <= days; d++) cells.push(localDate(new Date(year, month, d)))
  while (cells.length % 7) cells.push(null)
  const weeks = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}

/** The seven dates of the week, from Monday. */
export function weekDates(today = localDate()) {
  const day = parseDate(today)
  const monday = day.getDate() - ((day.getDay() + 6) % 7)
  return Array.from({ length: 7 }, (_, i) => localDate(new Date(day.getFullYear(), day.getMonth(), monday + i)))
}

export function monthRange(year, month) {
  return { from: localDate(new Date(year, month, 1)), to: localDate(new Date(year, month + 1, 0)) }
}

export const formatDay = (str) =>
  parseDate(str).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

/** 23 December 2026 */
export const formatDate = (str) => parseDate(str).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

export const formatMonth = (year, month) =>
  new Date(year, month, 1).toLocaleDateString('en-GB', { month: 'long' })

export const formatTime = (iso) =>
  new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

/** 3725 -> "1:02:05", 65 -> "1:05" */
export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`
}

export function formatLength(session) {
  const min = Math.max(1, Math.round((new Date(session.ended_at) - new Date(session.started_at)) / 60000))
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60 ? `${min % 60} min` : ''}`.trim()
}

export const wasAutoEnded = (s) =>
  !!s.ended_at && new Date(s.ended_at).getTime() === new Date(s.auto_end_at).getTime()

/** Local date and time, some minutes later, as ISO with the offset valid at that moment. */
export function isoLocal(date, time, plusMinutes = 0) {
  const [h, min] = time.split(':').map(Number)
  const d = parseDate(date)
  d.setHours(h, min, 0, 0)
  const at = new Date(d.getTime() + plusMinutes * 60000)
  const offset = -at.getTimezoneOffset()
  const abs = Math.abs(offset)
  return `${localDate(at)}T${pad(at.getHours())}:${pad(at.getMinutes())}:00${offset < 0 ? '-' : '+'}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
}
