import { localDate, parseDate } from './dates'
import { readSaved, save } from './saved'

/** "2026-12", some months earlier or later */
export function monthOf(date, by = 0) {
  const d = parseDate(date)
  return localDate(new Date(d.getFullYear(), d.getMonth() + by, 1)).slice(0, 7)
}

export const monthTitle = (month, options = { month: 'long' }) => parseDate(`${month}-01`).toLocaleDateString('en-GB', options)

// In the first week of a month, Home points to the recap of the last one until it was opened or closed.
const DAYS_SHOWN = 7
export const recapDue = (today, seen) => Number(today.slice(8)) <= DAYS_SHOWN && seen !== monthOf(today, -1)
export const readSeen = () => readSaved('recap-seen')
export const saveSeen = (month) => save('recap-seen', month)
