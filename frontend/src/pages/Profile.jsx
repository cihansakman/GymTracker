import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PhaseIcon } from '../components/Animal'
import { ListIcon, CheckIcon, KeyIcon, MailIcon, NextIcon, PeopleIcon, StarIcon } from '../components/icons'
import { Button, Card, DateField, ErrorNote, Field, PageHeader, Sheet } from '../components/ui'
import { api } from '../lib/api'
import { readNumber } from '../lib/body'
import { localDate } from '../lib/dates'
import { useAction } from '../lib/hooks'
import { checkPassword } from '../lib/password'
import { PHASES } from '../lib/phases'
import { countText } from '../lib/stats'
import { THEMES, applyTheme } from '../lib/themes'
import { useAuth } from '../state/auth'

export default function Profile() {
  const { user, revision, signOut } = useAuth()
  const [password, setPassword] = useState(false)
  const [favorites, setFavorites] = useState(null)
  useEffect(() => {
    api.get('/exercises?favorites=true&limit=1').then((r) => setFavorites(r.total), () => {})
  }, [])

  return (
    <>
      <PageHeader title="Profile" />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-6">
        <TrainingForm key={revision} />
        <div className="space-y-4">
          <Card className="divide-y divide-line !py-1">
            <Row to="/routines" icon={<ListIcon />} title="Routines" text="Your usual workouts, ready to start" />
            <Row to="/favourites" icon={<StarIcon filled />} title="Favourite exercises" text={favorites === null ? 'First in the list when you train' : favorites ? `${countText(favorites, 'exercise')}, first in the list when you train` : 'Pick the ones you do often'} />
          </Card>
          <Appearance />
          {user.is_admin && (
            <Card title="Admin" className="!pb-1">
              <div className="divide-y divide-line">
                <Row to="/invites" icon={<MailIcon />} title="Invites" text="Create codes for new people" />
                <Row to="/users" icon={<PeopleIcon />} title="Users" text="Reset a password or remove someone" />
              </div>
            </Card>
          )}
          <AccountForm />
          <Button tone="plain" className="w-full" onClick={() => setPassword(true)}><KeyIcon className="size-5" />Change password</Button>
          <Button tone="plain" className="w-full" onClick={() => signOut()}>Sign out</Button>
        </div>
      </div>
      {password && <PasswordSheet onClose={() => setPassword(false)} />}
    </>
  )
}

const Row = ({ to, icon, title, text }) => (
  <Link to={to} className="flex min-h-16 items-center gap-3 py-2">
    <span className="text-ink">{icon}</span>
    <span className="flex-1">
      <span className="block font-semibold">{title}</span>
      <span className="block text-sm text-soft">{text}</span>
    </span>
    <NextIcon className="size-5 text-soft" />
  </Link>
)

const TARGET = { label: 'Target weight', unit: 'kg', min: 30, max: 300, decimals: 2 }
const HEIGHT = { label: 'Height', unit: 'cm', min: 100, max: 250, decimals: 1 }
const text = (v) => (v == null ? '' : String(v))

function TrainingForm() {
  const { user, updateUser } = useAuth()
  const initial = { phase: user.phase, started: user.phase_started_on || '', target: text(user.target_weight_kg), height: text(user.height_cm), goal: user.weekly_goal }
  const [form, setForm] = useState(initial)
  const [saved, setSaved] = useState(false)
  const dirty = Object.keys(initial).some((k) => form[k] !== initial[k])
  const patch = (values) => {
    setSaved(false)
    setForm((f) => ({ ...f, ...values }))
  }
  // A new phase starts today unless the user says otherwise; going back restores the saved date.
  const choose = (phase) => patch({ phase, started: phase === initial.phase ? initial.started : phase ? localDate() : '' })

  const save = useAction(async () => {
    const target = readNumber(TARGET, form.target)
    const height = readNumber(HEIGHT, form.height)
    if (target.error || height.error) throw new Error(target.error || height.error)
    if (form.phase && !form.started) throw new Error('Choose the day your phase started.')
    const fresh = await api.patch('/auth/me', {
      phase: form.phase, phase_started_on: form.phase ? form.started : null,
      target_weight_kg: target.value, height_cm: height.value, weekly_goal: form.goal,
    })
    updateUser(fresh)
    setForm({ phase: fresh.phase, started: fresh.phase_started_on || '', target: text(fresh.target_weight_kg), height: text(fresh.height_cm), goal: fresh.weekly_goal })
    setSaved(true)
  })

  return (
    <Card title="Current phase">
      <form noValidate onSubmit={(e) => { e.preventDefault(); save.run() }} className="space-y-5">
        <div role="group" aria-label="Phase" className="space-y-2.5">
          {Object.entries(PHASES).map(([id, p]) => {
            const on = form.phase === id
            return (
              <button key={id} type="button" aria-pressed={on} onClick={() => choose(on ? null : id)} className={`key flex w-full items-center gap-3 rounded-2xl border-2 p-2.5 text-left ${on ? 'border-main bg-main-pale [--edge:var(--color-main)]' : 'border-line bg-card'}`}>
                <PhaseIcon phase={id} className="size-14" />
                <span className="flex-1">
                  <span className="block font-display text-lg leading-tight font-semibold">{p.label}</span>
                  <span className="block text-[0.95rem] leading-snug text-soft">{p.line}</span>
                </span>
                {on && <CheckIcon className="text-main" />}
              </button>
            )
          })}
          {form.phase && <button type="button" onClick={() => choose(null)} className="min-h-11 font-semibold text-soft underline underline-offset-4">No phase right now</button>}
        </div>
        {form.phase && <DateField label="Started on" value={form.started} onChange={(e) => patch({ started: e.target.value })} />}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Target weight, kg" className="text-center" inputMode="decimal" autoComplete="off" value={form.target} onChange={(e) => patch({ target: e.target.value })} />
          <Field label="Height, cm" className="text-center" inputMode="decimal" autoComplete="off" value={form.height} onChange={(e) => patch({ height: e.target.value })} />
        </div>
        <div role="group" aria-label="Training days per week">
          <p className="mb-1.5 font-semibold">Training days per week</p>
          <div className="grid grid-cols-7 gap-1">
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <button key={n} type="button" aria-pressed={form.goal === n} onClick={() => patch({ goal: n })} className={`h-12 rounded-xl border-2 font-display text-lg font-semibold ${form.goal === n ? 'border-main bg-main-pale' : 'border-line bg-card'}`}>{n}</button>
            ))}
          </div>
        </div>
        <ErrorNote>{save.error && `Not saved. ${save.error}`}</ErrorNote>
        <Button type="submit" className="w-full" busy={save.busy} disabled={!dirty}>{save.error ? 'Try again' : saved && !dirty ? 'Saved' : 'Save changes'}</Button>
        <span role="status" className="sr-only">{saved ? 'Saved' : ''}</span>
      </form>
    </Card>
  )
}

/** Every tap shows and saves the theme at once; if saving fails the old one comes back. */
function Appearance() {
  const { user, updateUser } = useAuth()
  const [pending, setPending] = useState(null)
  const save = useAction(async (theme) => {
    setPending(theme)
    applyTheme(theme)
    try {
      updateUser(await api.patch('/auth/me', { theme }))
    } catch (e) {
      applyTheme(user.theme)
      throw e
    } finally {
      setPending(null)
    }
  })
  const current = pending ?? user.theme
  return (
    <Card title="Appearance">
      <div role="group" aria-label="Colour theme" className="grid grid-cols-3 gap-2">
        {Object.entries(THEMES).map(([id, { label, colors }]) => (
          <button key={id} type="button" aria-pressed={current === id} onClick={() => id !== current && save.run(id)} className={`rounded-2xl border-2 p-1.5 text-center text-[0.95rem] font-semibold ${current === id ? 'border-main' : 'border-line'}`}>
            <span aria-hidden className="mb-1.5 flex h-12 items-center justify-center gap-1.5 rounded-xl" style={{ background: colors['oat-deep'] }}>
              <span className="grid size-7 place-items-center rounded-lg text-white" style={{ background: colors.main }}>{current === id && <CheckIcon className="size-5" />}</span>
              <span className="size-7 rounded-lg" style={{ background: colors.day }} />
            </span>
            {label}
          </button>
        ))}
      </div>
      <div className="mt-3 empty:hidden"><ErrorNote>{save.error && `Not saved. ${save.error}`}</ErrorNote></div>
    </Card>
  )
}

function AccountForm() {
  const { user, updateUser } = useAuth()
  const [name, setName] = useState(user.name)
  const save = useAction(async () => {
    const fresh = await api.patch('/auth/me', { name: name.trim() })
    updateUser(fresh)
    setName(fresh.name)
  })
  const dirty = name.trim() && name.trim() !== user.name
  return (
    <Card title="Account">
      <form noValidate onSubmit={(e) => { e.preventDefault(); if (dirty) save.run() }} className="space-y-3">
        <Field label="Name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        <ErrorNote>{save.error && `Not saved. ${save.error}`}</ErrorNote>
        {dirty && <Button type="submit" className="w-full" busy={save.busy}>Save name</Button>}
        <p className="break-words text-soft">Signed in as {user.email}</p>
      </form>
    </Card>
  )
}

function PasswordSheet({ onClose }) {
  const { user, signIn } = useAuth()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [done, setDone] = useState(false)
  const save = useAction(async () => {
    if (!current) throw new Error('Enter your current password.')
    checkPassword(next)
    signIn(await api.put('/auth/password', { current_password: current, new_password: next }))
    setDone(true)
  })
  return (
    <Sheet title="Change password" onClose={onClose}>
      {done ? (
        <div className="space-y-4 pb-1">
          <p role="status">Your password is changed. Other devices have been signed out.</p>
          <Button className="w-full" onClick={onClose}>Done</Button>
        </div>
      ) : (
        <form noValidate onSubmit={(e) => { e.preventDefault(); save.run() }} className="space-y-4 pb-1">
          <input type="text" name="username" autoComplete="username" value={user.email} readOnly hidden />
          <Field label="Current password" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
          <Field label="New password" hint="At least 8 characters. Other devices will be signed out." type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
          <ErrorNote>{save.error}</ErrorNote>
          <Button type="submit" className="w-full" busy={save.busy}>Change password</Button>
        </form>
      )}
    </Sheet>
  )
}
