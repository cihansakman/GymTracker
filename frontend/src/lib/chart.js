/** Round axis values that cover lo..hi, about `count` steps apart. */
export function niceTicks(lo, hi, count = 4) {
  if (lo === hi) {
    const pad = Math.abs(lo) * 0.05 || 1
    lo -= pad
    hi += pad
  }
  const raw = (hi - lo) / count
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((s) => s >= raw * 0.999)
  const first = Math.floor(lo / step + 1e-9)
  const last = Math.ceil(hi / step - 1e-9)
  return Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(12)))
}

/** Linear map from [d0, d1] to [r0, r1]. An empty domain lands in the middle. */
export const scale = (d0, d1, r0, r1) => (v) => (d1 === d0 ? (r0 + r1) / 2 : r0 + ((v - d0) / (d1 - d0)) * (r1 - r0))

export function nearestIndex(positions, x) {
  let best = 0
  positions.forEach((p, i) => {
    if (Math.abs(p - x) < Math.abs(positions[best] - x)) best = i
  })
  return best
}

/** Indexes of the x labels to print: first, last, and evenly between while they keep `gap` px apart. */
export function labelIndexes(positions, gap) {
  const last = positions.length - 1
  if (last < 0) return []
  const kept = [last]
  for (let i = last - 1; i > 0; i--) {
    if (positions[kept[0]] - positions[i] >= gap && positions[i] - positions[0] >= gap) kept.unshift(i)
  }
  if (last > 0 && positions[kept[0]] - positions[0] >= gap) kept.unshift(0)
  return kept
}
