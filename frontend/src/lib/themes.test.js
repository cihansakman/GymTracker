import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { THEMES } from './themes'

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
const css = readFileSync('src/index.css', 'utf8')
const token = (name) => css.match(new RegExp(`--color-${name}: (#[0-9a-f]{6})`))[1]

describe('themes', () => {
  it('starts from the colours in index.css', () => {
    for (const [name, value] of Object.entries(THEMES.crimson.colors)) expect(value, name).toBe(token(name))
  })

  it.each(Object.entries(THEMES))('%s keeps text readable', (_, { colors }) => {
    for (const [text, ground] of [
      ['#ffffff', colors.main],
      [colors.main, colors.oat],
      [colors['main-deep'], colors['main-pale']],
      [token('soft'), colors['oat-deep']],
      [token('ink'), colors.day],
    ]) expect(contrast(text, ground), `${text} on ${ground}`).toBeGreaterThanOrEqual(4.5)
  })
})
