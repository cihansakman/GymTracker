// Draws every app icon from MASCOT in src/lib/app.js: `npm run icons`, then commit public/.
import { writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'
import { toRuns } from '../src/lib/animals.js'
import { MASCOT } from '../src/lib/app.js'

const GRID = 20
const out = (name) => new URL(`../public/${name}`, import.meta.url)
const { body, eyes } = toRuns(MASCOT)
const runs = [...body, ...eyes].map((r) => ({ ...r, color: MASCOT.colors[r.c] }))
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

function chunk(type, data) {
  const content = Buffer.concat([Buffer.from(type), data])
  const size = Buffer.alloc(4)
  const crc = Buffer.alloc(4)
  size.writeUInt32BE(data.length)
  crc.writeUInt32BE(crc32(content))
  return Buffer.concat([size, content, crc])
}

/** Opaque and square: the phone rounds the corners. Whole pixels only, centred; `share` leaves room around it. */
function png(size, share = 1) {
  const scale = Math.floor((size * share) / GRID)
  const from = Math.floor((size - scale * GRID) / 2)
  const row = 1 + size * 3 // each row starts with its filter byte, 0
  const data = Buffer.alloc(row * size)
  const paint = (x0, y0, w, h, color) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) data.set(color, y * row + 1 + x * 3)
  }
  paint(0, 0, size, size, rgb(MASCOT.tint))
  for (const r of runs) paint(from + r.x * scale, from + r.y * scale, r.w * scale, scale, rgb(r.color))
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header.set([8, 2], 8) // 8 bits, RGB without transparency
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(data, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
}

writeFileSync(out('apple-touch-icon.png'), png(180))
writeFileSync(out('icon-192.png'), png(192))
writeFileSync(out('icon-512.png'), png(512))
writeFileSync(out('icon-maskable-512.png'), png(512, 0.71)) // inside the safe circle of 80%

const rects = runs.map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="1" fill="${r.color}"/>`).join('')
writeFileSync(out('favicon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${GRID} ${GRID}" shape-rendering="crispEdges"><rect width="${GRID}" height="${GRID}" rx="4" fill="${MASCOT.tint}"/>${rects}</svg>\n`)
