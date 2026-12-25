import { useId, useState } from 'react'
import { labelIndexes, nearestIndex, niceTicks, scale } from '../lib/chart'
import { useWidth } from '../lib/hooks'

const TOP = 10
const BOTTOM = 24
const RIGHT = 14
const axisText = { fontSize: 12, fill: 'var(--color-soft)' }

/**
 * What both charts share: real-pixel size, y axis, touch and keyboard selection with the exact value
 * written above the plot, and a table for screen readers.
 * points: [{ key, label, tick, value }], `label` names the point in full, `tick` on the axis.
 */
function Frame({ name, points, ticks, format, axis, height, place, children }) {
  const [ref, width] = useWidth()
  const [picked, setPicked] = useState(null)
  const selected = points[picked] ? picked : points.length - 1
  const left = Math.max(...ticks.map((t) => String(axis(t)).length)) * 7 + 10
  const plot = { left, right: Math.max(left, width - RIGHT), top: TOP, bottom: height - BOTTOM }
  const y = scale(ticks[0], ticks.at(-1), plot.bottom, plot.top)
  const xs = place(plot)
  const pick = (e) => setPicked(nearestIndex(xs, e.clientX - e.currentTarget.getBoundingClientRect().left))
  const current = points[selected]

  return (
    <div className="relative rounded-xl has-focus-visible:outline-3 has-focus-visible:outline-offset-4 has-focus-visible:outline-main">
      <p className="mb-1 flex flex-wrap items-baseline gap-x-2">
        <span className="font-display text-xl font-bold">{format(current.value)}</span>
        <span className="text-[0.95rem] text-soft">{current.label}</span>
      </p>
      {points.length > 1 && (
        <input type="range" className="sr-only" aria-label={`${name}: choose a point`} min={0} max={points.length - 1} value={selected} aria-valuetext={`${current.label}: ${format(current.value)}`} onChange={(e) => setPicked(Number(e.target.value))} />
      )}
      <div ref={ref} onPointerDown={pick} onPointerMove={pick} className="touch-pan-y select-none">
        <svg aria-hidden width={width} height={height} className="block">
          {width > 0 && (
            <>
              {ticks.map((t) => (
                <g key={t}>
                  <line x1={plot.left} x2={plot.right} y1={y(t)} y2={y(t)} stroke="var(--color-line)" />
                  <text x={plot.left - 8} y={y(t) + 4} textAnchor="end" {...axisText}>{axis(t)}</text>
                </g>
              ))}
              {children({ plot, xs, y, selected })}
              {labelIndexes(xs, 58).map((i) => (
                <text key={i} x={Math.min(xs[i], width - 21)} y={height - 5} textAnchor="middle" {...axisText}>{points[i].tick}</text>
              ))}
            </>
          )}
        </svg>
      </div>
      <div className="sr-only">
        <table>
          <caption>{name}</caption>
          <tbody>{points.map((p) => <tr key={p.key}><th scope="row">{p.label}</th><td>{format(p.value)}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  )
}

export function BarChart({ points, height = 170, ...rest }) {
  const ticks = niceTicks(0, Math.max(...points.map((p) => p.value)) || 1, 3)
  const place = ({ left, right }) => points.map((_, i) => left + ((i + 0.5) * (right - left)) / points.length)
  return (
    <Frame points={points} ticks={ticks} height={height} place={place} {...rest}>
      {({ plot, xs, y, selected }) => {
        const w = Math.min(28, ((plot.right - plot.left) / points.length) * 0.7)
        return points.map((p, i) => {
          const top = y(p.value)
          const r = Math.min(7, plot.bottom - top)
          if (!p.value) return null
          return (
            <path
              key={p.key}
              className="bar-grow"
              fill={i === selected ? 'var(--color-main)' : 'var(--color-mute)'}
              d={`M${xs[i] - w / 2} ${plot.bottom}V${top + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${plot.bottom}z`}
            />
          )
        })
      }}
    </Frame>
  )
}

/** Points also carry `time` (ms), so uneven gaps between days stay visible. */
export function LineChart({ points, target, height = 210, ...rest }) {
  const shade = useId()
  const values = points.map((p) => p.value).concat(target ? target.value : [])
  const ticks = niceTicks(Math.min(...values), Math.max(...values))
  const place = ({ left, right }) => {
    const x = scale(points[0].time, points.at(-1).time, left + 10, right - 4)
    return points.map((p) => x(p.time))
  }
  return (
    <Frame points={points} ticks={ticks} height={height} place={place} {...rest}>
      {({ plot, xs, y, selected }) => (
        <>
          {target && (
            <>
              <line x1={plot.left} x2={plot.right} y1={y(target.value)} y2={y(target.value)} stroke="var(--color-soft)" strokeWidth="1.5" strokeDasharray="6 4" />
              <text x={plot.left + 4} y={y(target.value) + (y(target.value) < TOP + 16 ? 15 : -6)} fontSize="12" fontWeight="600" fill="var(--color-ink)" stroke="var(--color-card)" strokeWidth="4" paintOrder="stroke">{target.label}</text>
            </>
          )}
          <linearGradient id={shade} x1="0" x2="0" y1="0" y2="1"><stop stopColor="var(--color-main)" stopOpacity="0.2" /><stop offset="1" stopColor="var(--color-main)" stopOpacity="0" /></linearGradient>
          {points.length > 1 && <path fill={`url(#${shade})`} d={`M${xs[0]} ${plot.bottom}${points.map((p, i) => `L${xs[i]} ${y(p.value)}`).join('')}L${xs.at(-1)} ${plot.bottom}z`} />}
          <line x1={xs[selected]} x2={xs[selected]} y1={plot.top} y2={plot.bottom} stroke="var(--color-soft)" />
          <polyline points={points.map((p, i) => `${xs[i]},${y(p.value)}`).join(' ')} fill="none" stroke="var(--color-main)" strokeWidth="2.500" strokeLinejoin="round" strokeLinecap="round" />
          {points.map((p, i) => (i === selected || points.length <= 20) && (
            <circle key={p.key} cx={xs[i]} cy={y(p.value)} r={i === selected ? 6.5 : 4} fill="var(--color-main)" stroke="var(--color-card)" strokeWidth="2" />
          ))}
        </>
      )}
    </Frame>
  )
}
