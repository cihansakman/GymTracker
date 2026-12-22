import { ANIMALS, toRuns } from '../lib/animals'

const SPRITES = Object.fromEntries(Object.entries(ANIMALS).map(([mood, a]) => [mood, { ...a, ...toRuns(a) }]))

/** Pixel animal for a mood, on its own coloured tile. Decorative: the mood name is shown as text. */
export default function Animal({ mood, className = 'size-12', still = false }) {
  const a = SPRITES[mood]
  if (!a) return null
  const draw = (runs) =>
    runs.map((r) => <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={r.w} height="1" fill={a.colors[r.c]} />)
  return (
    <span aria-hidden className={`block shrink-0 overflow-hidden rounded-xl ${className}`} style={{ background: a.tint }}>
      <svg viewBox="0 0 20 20" shapeRendering="crispEdges" className={`block size-full ${still ? '' : `idle-${mood}`}`}>
        {draw(a.body)}
        <g className={still ? '' : 'eyes'}>{draw(a.eyes)}</g>
      </svg>
    </span>
  )
}
