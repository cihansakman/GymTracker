/** The list with one item taken out and put back at another place. Outside the list nothing moves. */
export function moveTo(list, from, to) {
  if (to < 0 || to >= list.length) return list
  const next = [...list]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

/** Where a row lands that was dragged by `offset` px. */
export const dropIndex = (from, offset, rowHeight, count) =>
  Math.min(count - 1, Math.max(0, from + Math.round(offset / rowHeight)))
