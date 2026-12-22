import { useCallback, useEffect, useRef, useState } from 'react'
import { formatClock } from '../lib/dates'
import { useNow } from '../lib/hooks'
import { REST_LENGTHS, adjustRest, readLength, readRest, restLeft, restShare, startRest } from '../lib/rest'
import { chip } from './ExerciseBrowser'
import { CloseIcon } from './icons'
import { Choice, IconButton, Sheet } from './ui'

const REST = 'gymtracker.rest'
const LENGTH = 'gymtracker.restLength'
const SOUND = 'gymtracker.restSound'

// Browsers only allow sound after a tap, so the context is opened while saving a set.
let audio
function openSound() {
  try {
    audio ??= new AudioContext()
    return audio.resume()
  } catch {
    return Promise.resolve() // no sound here
  }
}
function beep() {
  if (audio?.state !== 'running') return
  for (const at of [0, 0.25]) {
    const tone = audio.createOscillator()
    const gain = audio.createGain()
    tone.frequency.value = 880
    gain.gain.setValueAtTime(0.15, audio.currentTime + at)
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + at + 0.18)
    tone.connect(gain).connect(audio.destination)
    tone.start(audio.currentTime + at)
    tone.stop(audio.currentTime + at + 0.2)
  }
}

export const lengthText = (seconds) => (seconds ? formatClock(seconds) : 'Off')

export function useRest(sessionId) {
  const [rest, setRest] = useState(() => readRest(localStorage.getItem(REST), sessionId, Date.now()))
  const [length, setLengthState] = useState(() => readLength(localStorage.getItem(LENGTH)))
  const [sound, setSoundState] = useState(() => localStorage.getItem(SOUND) === 'on')

  const put = useCallback((next) => {
    setRest(next)
    if (next) localStorage.setItem(REST, JSON.stringify(next))
    else localStorage.removeItem(REST)
  }, [])

  return {
    rest, length, sound,
    /** Call from the tap itself, before anything is awaited. */
    prepare: () => sound && openSound(),
    start: () => put(length ? startRest(sessionId, length, Date.now()) : null),
    adjust: (seconds) => put(adjustRest(rest, seconds, Date.now())),
    stop: useCallback(() => put(null), [put]),
    setLength: (seconds) => {
      setLengthState(seconds)
      localStorage.setItem(LENGTH, String(seconds))
      const now = Date.now()
      if (!seconds) put(null)
      else if (rest && restLeft(rest, now)) put({ ...rest, endsAt: Math.max(now, rest.startedAt + seconds * 1000) })
    },
    setSound: (on) => {
      setSoundState(on)
      localStorage.setItem(SOUND, on ? 'on' : 'off')
      if (on) openSound().then(beep)
    },
  }
}

/** The countdown. While it runs it takes the place of `idle`; `beside` stays next to it. */
export function RestBar({ timer, idle, beside }) {
  const { rest, sound } = timer
  if (!rest) return idle
  return <Countdown rest={rest} sound={sound} timer={timer} idle={idle} beside={beside} />
}

function Countdown({ rest, sound, timer, idle, beside }) {
  const now = Math.max(useNow(250), rest.startedAt)
  const left = restLeft(rest, now)
  const before = useRef(left)
  useEffect(() => {
    // Only when it runs out in front of the user, not when the page wakes up long after.
    if (before.current > 0 && left === 0 && now - rest.endsAt < 5000) {
      if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([180, 90, 180])
      if (sound) beep()
    }
    before.current = left
  }, [left, now, rest, sound])

  if (!left) {
    return (
      <div className="space-y-2.5">
        <div role="status" className="flex items-center rounded-2xl bg-butter pl-4">
          <span className="flex-1 font-display text-lg font-bold">Rest is over. Next set!</span>
          <IconButton label="Dismiss" onClick={timer.stop}><CloseIcon className="size-5" /></IconButton>
        </div>
        {idle}
      </div>
    )
  }
  const small = 'min-h-12 rounded-xl px-1 font-display font-semibold active:bg-ink/10'
  return (
    <div className="flex items-center gap-2">
      <div className="relative flex min-w-0 flex-1 items-center overflow-hidden rounded-2xl border border-line bg-card">
        <span aria-hidden className="absolute inset-y-0 left-0 w-full origin-left bg-butter" style={{ transform: `scaleX(${restShare(rest, now)})` }} />
        <button type="button" aria-label="15 seconds less" onClick={() => timer.adjust(-15)} className={`relative w-13 ${small}`}>−15</button>
        <span role="timer" aria-label="Rest" className="relative flex-1 text-center leading-none">
          <span className="block font-display text-2xl leading-none font-bold tabular-nums">{formatClock(left)}</span>
          <span className="text-xs font-semibold">rest</span>
        </span>
        <button type="button" aria-label="15 seconds more" onClick={() => timer.adjust(15)} className={`relative w-13 ${small}`}>+15</button>
        <button type="button" aria-label="Skip rest" onClick={timer.stop} className={`relative w-15 border-l border-line ${small}`}>Skip</button>
      </div>
      {beside}
    </div>
  )
}

export function RestSettings({ timer, onClose }) {
  return (
    <Sheet title="Rest timer" onClose={onClose}>
      <div className="space-y-5 pb-2">
        <div role="group" aria-label="Rest after a set" className="grid grid-cols-4 gap-2">
          {[...REST_LENGTHS, 0].map((s) => (
            <button key={s} type="button" aria-pressed={timer.length === s} onClick={() => timer.setLength(s)} className={`${chip(timer.length === s)} justify-center tabular-nums`}>{lengthText(s)}</button>
          ))}
        </div>
        <div>
          <p className="mb-1.5 font-semibold">Beep at the end</p>
          <Choice label="Beep at the end" value={timer.sound} onChange={timer.setSound} options={[[false, 'Off'], [true, 'On']]} />
        </div>
        <p className="text-[0.95rem] text-soft">It starts after each saved set. The time stays right while your phone is locked, but the page can only beep while it is open on the screen.</p>
      </div>
    </Sheet>
  )
}
