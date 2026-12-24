import { parseDate, weekDates } from './dates'
import { readSaved, save } from './saved'

// Tips closed on Home stay away for a week on this device. One that still holds then comes back.
const DAYS_HIDDEN = 7

/** A new record, or the goal of another week, is news again even with the same title. */
const keyOf = (tip, today) => [tip.kind, tip.title, tip.kind === 'record' ? tip.text : tip.kind === 'goal_met' ? weekDates(today)[0] : ''].join('|')

const recent = (closed, today) =>
  Object.fromEntries(Object.entries(closed ?? {}).filter(([, date]) => parseDate(today) - parseDate(date) < DAYS_HIDDEN * 86400000 - 7200000))

export const openTips = (tips, closed, today) => {
  const hidden = recent(closed, today)
  return tips.filter((tip) => !(keyOf(tip, today) in hidden))
}
export const closeTip = (closed, tip, today) => ({ ...recent(closed, today), [keyOf(tip, today)]: today })

export const readClosed = () => readSaved('closed-tips')
export const saveClosed = (closed) => save('closed-tips', closed)
