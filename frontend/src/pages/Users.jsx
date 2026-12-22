import { useState } from 'react'
import { Button, ErrorNote, Field, PageHeader, Sheet, SkeletonCards } from '../components/ui'
import { api } from '../lib/api'
import { localDate } from '../lib/dates'
import { useAction, useLoad } from '../lib/hooks'
import { checkPassword } from '../lib/password'
import { agoText, countText, shortDay } from '../lib/stats'
import { useAuth } from '../state/auth'

export default function Users() {
  const { user: me } = useAuth()
  const { data: users, error, reload } = useLoad(() => api.get('/admin/users'), [])
  const [sheet, setSheet] = useState(null) // { kind: reset | remove, user }
  const today = localDate()
  const close = () => setSheet(null)

  return (
    <>
      <PageHeader title="Users" back="/profile" />
      <ErrorNote onRetry={reload}>{error}</ErrorNote>
      {!users && !error && <SkeletonCards label="Loading users" heights={['h-32', 'h-32', 'h-32']} className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" />}
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {users?.map((u) => (
          <li key={u.id} className="flex flex-col rounded-2xl border border-line bg-card p-4">
            <div className="flex items-start gap-2">
              <p className="min-w-0 flex-1 font-display text-lg leading-tight font-bold break-words">{u.name}</p>
              {(u.is_admin || u.id === me.id) && <span className="shrink-0 rounded-md bg-pine-pale px-2 py-0.5 text-sm font-semibold text-pine-deep">{u.id === me.id ? 'You' : 'Admin'}</span>}
            </div>
            <p className="break-words text-soft">{u.email}</p>
            <p className="mt-2 text-[0.95rem]">
              {u.sessions ? `${countText(u.sessions, 'session')}, last ${agoText(u.last_session_date, today)}` : 'No sessions yet'}
              <span className="block text-soft">Joined {shortDay(localDate(new Date(u.created_at)), true)}</span>
            </p>
            {u.id !== me.id && (
              <div className="mt-auto grid grid-cols-2 gap-2.5 pt-3">
                <Button tone="plain" className={`!px-2 !text-base ${u.is_admin ? 'col-span-2' : ''}`} onClick={() => setSheet({ kind: 'reset', user: u })}>Reset password</Button>
                {!u.is_admin && <Button tone="plain" className="!px-2 !text-base !text-rust" onClick={() => setSheet({ kind: 'remove', user: u })}>Delete</Button>}
              </div>
            )}
          </li>
        ))}
      </ul>
      {sheet?.kind === 'reset' && <ResetSheet user={sheet.user} onClose={close} />}
      {sheet?.kind === 'remove' && <RemoveSheet user={sheet.user} onClose={close} onDone={() => { close(); reload() }} />}
    </>
  )
}

function ResetSheet({ user, onClose }) {
  const [password, setPassword] = useState('')
  const [done, setDone] = useState(false)
  const save = useAction(async () => {
    checkPassword(password)
    await api.put(`/admin/users/${user.id}/password`, { new_password: password })
    setDone(true)
  })
  return (
    <Sheet title={`New password for ${user.name}`} onClose={onClose}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); if (done) onClose(); else save.run() }} className="space-y-4 pb-1">
        {done ? <p role="status">Done. Pass the new password on to {user.name}, who can change it in the profile.</p> : (
          <Field label="New password" hint="You see it while typing, because you have to pass it on. Their devices will be signed out." autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={password} onChange={(e) => setPassword(e.target.value)} />
        )}
        <ErrorNote>{save.error}</ErrorNote>
        <Button type="submit" className="w-full" busy={save.busy}>{done ? 'Close' : 'Set password'}</Button>
      </form>
    </Sheet>
  )
}

function RemoveSheet({ user, onClose, onDone }) {
  const [typed, setTyped] = useState('')
  const remove = useAction(async () => {
    try {
      await api.del(`/admin/users/${user.id}`)
    } catch (e) {
      if (e.status !== 404) throw e
    }
    onDone()
  })
  const matches = typed.trim().toLowerCase() === user.email.toLowerCase()
  return (
    <Sheet title={`Delete ${user.name}?`} onClose={onClose}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); if (matches) remove.run() }} className="space-y-4 pb-1">
        <p>This removes the account with {user.sessions ? `all ${countText(user.sessions, 'session')}` : 'everything in it'}, measurements and own exercises. It cannot be undone.</p>
        <Field label={`Type ${user.email} to confirm`} type="email" inputMode="email" autoComplete="off" autoCapitalize="none" autoCorrect="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
        <ErrorNote>{remove.error && `Not deleted. ${remove.error}`}</ErrorNote>
        <div className="grid grid-cols-2 gap-3">
          <Button tone="plain" onClick={onClose}>Keep</Button>
          <Button type="submit" tone="danger" busy={remove.busy} disabled={!matches}>Delete</Button>
        </div>
      </form>
    </Sheet>
  )
}
