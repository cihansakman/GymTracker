import { ANIMALS, toRuns } from '../lib/animals'
import { PHASES } from '../lib/phases'

const prepare = (set) => Object.fromEntries(Object.entries(set).map(([id, a]) => [id, { ...a, ...toRuns(a) }]))
const MOOD_ART = prepare(ANIMALS)
const PHASE_ART = prepare(PHASES)

/** Pixel art on its own coloured tile, or `bare` without it. Decorative: its meaning is always written next to it. */
export function PixelArt({ art, className, motion = '', bare = false }) {
  if (!art.body) art = { ...art, ...toRuns(art) }
  const size = art.rows.length
  const draw = (runs) =>
    runs.map((r) => <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={r.w} height="1" fill={art.colors[r.c]} />)
  return (
    <span aria-hidden className={`block shrink-0 ${bare ? '' : 'overflow-hidden rounded-xl'} ${className}`} style={bare ? undefined : { background: art.tint }}>
      <svg viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className={`block size-full ${motion}`}>
        {draw(art.body)}
        <g className={motion && 'eyes'}>{draw(art.eyes)}</g>
      </svg>
    </span>
  )
}

export default function Animal({ mood, className = 'size-12', still = false, bare = false }) {
  const art = MOOD_ART[mood]
  return art ? <PixelArt art={art} bare={bare} className={className} motion={still ? '' : `idle-${mood}`} /> : null
}

export const PhaseIcon = ({ phase, className = 'size-12' }) => <PixelArt art={PHASE_ART[phase]} className={`p-1 ${className}`} />
