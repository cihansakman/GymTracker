import { expect, it } from 'vitest'
import { isoLocal } from './dates'
import { adjustRest, readLength, readRest, restLeft, restShare, startRest } from './rest'

const T = 1_800_000_000_000

it('counts down from timestamps, also after a long sleep', () => {
  const rest = startRest(7, 90, T)
  expect(restLeft(rest, T)).toBe(90)
  expect(restLeft(rest, T + 400)).toBe(90)
  expect(restLeft(rest, T + 60_000)).toBe(30)
  expect(restLeft(rest, T + 3_600_000)).toBe(0)
  expect(restShare(rest, T + 45_000)).toBe(0.5)
  expect(restShare(rest, T + 200_000)).toBe(0)
})

it('adjusts, never into the past, and restarts a finished timer from now', () => {
  const rest = startRest(7, 60, T)
  expect(restLeft(adjustRest(rest, 15, T), T)).toBe(75)
  expect(restLeft(adjustRest(rest, -15, T + 50_000), T + 50_000)).toBe(0)
  expect(restLeft(adjustRest(rest, 15, T + 90_000), T + 90_000)).toBe(15)
})

it('restores only a recent timer of the same session', () => {
  const json = JSON.stringify(startRest(7, 60, T))
  expect(restLeft(readRest(json, 7, T + 20_000), T + 20_000)).toBe(40)
  expect(readRest(json, 8, T)).toBeNull()
  expect(readRest(json, 7, T + 60_000 + 301_000)).toBeNull()
  for (const bad of [null, 'x', '{}', 'null']) expect(readRest(bad, 7, T)).toBeNull()
})

it('reads the stored length', () => {
  expect([null, '0', '90', '91', 'x'].map(readLength)).toEqual([120, 0, 90, 120, 120])
})

it('writes local times with their offset', () => {
  const iso = isoLocal('2026-12-19', '23:30', 45)
  expect(iso).toMatch(/^2026-12-20T00:15:00[+-]\d\d:\d\d$/)
  expect(new Date(iso).getTime()).toBe(new Date(2026, 11, 20, 0, 15).getTime())
  expect(new Date(isoLocal('2026-06-30', '18:05')).getTime()).toBe(new Date(2026, 5, 30, 18, 5).getTime())
})
