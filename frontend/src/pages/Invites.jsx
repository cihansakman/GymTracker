import { useState } from 'react'
import { EmptyCard, Button, ConfirmSheet, ErrorNote, Field, PageHeader, SkeletonCards } from '../components/ui'
import { api } from '../lib/api'
import { copyText } from '../lib/clipboard'
import { formatDay, localDate } from '../lib/dates'
import { useAction, useLoad } from '../lib/hooks'

export default function Invites() {
  const { data: invites, error, reload } = useLoad(() => api.get('/admin/invites'), [])
  const [email, setEmail] = useState('')
  const [revoking, setRevoking] = useState(null)

  const create = useAction(async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) throw new Error('Enter a valid email address.')
    await api.post('/admin/invites', { email: email.trim() })
    setEmail('')
    await reload()
  })
  const revoke = useAction(async () => {
    try {
      await api.del(`/admin/invites/${revoking.id}`)
    } catch (e) {
      if (e.status !== 404) throw e
    }
    setRevoking(null)
    await reload()
  })

  return (
    <>
      <PageHeader title="Invites" back="/profile" />
      <div className="gap-8 lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start">
      <form noValidate className="space-y-3 pb-6" onSubmit={(e) => { e.preventDefault(); create.run() }}>
        <Field label="Email of the new person" hint="The code works once, and only for this address." type="email" inputMode="email" autoComplete="off" autoCapitalize="none" autoCorrect="off" value={email} onChange={(e) => setEmail(e.target.value)} />
        <ErrorNote>{create.error}</ErrorNote>
        <Button type="submit" className="w-full" busy={create.busy}>Create invite code</Button>
      </form>
      <div>
      <ErrorNote onRetry={reload}>{error}</ErrorNote>
      {!invites && !error && <SkeletonCards label="Loading invites" heights={['h-32', 'h-32']} />}
      {invites?.length === 0 && <EmptyCard title="Train together"><p>Codes you create show up here, ready to copy and send. You can also see who has joined.</p></EmptyCard>}
      <ul className="space-y-3">
        {invites?.map((invite) => (
          <li key={invite.id} className="rounded-2xl border border-line bg-card p-3.5">
            <div className="flex items-start gap-2">
              <p className="min-w-0 flex-1 font-semibold break-words">{invite.email}</p>
              <span className={`shrink-0 rounded-md px-2 py-0.5 text-sm font-semibold ${invite.used_at ? 'bg-oat-deep' : 'bg-butter-pale'}`}>{invite.used_at ? 'Used' : 'Not used yet'}</span>
            </div>
            {invite.used_at ? (
              <p className="text-sm text-soft">Joined {formatDay(localDate(new Date(invite.used_at)))}</p>
            ) : (
              <>
                <p className="mt-1 font-mono text-[1.05rem] break-all select-all">{invite.code}</p>
                <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                  <CopyButton text={invite.code} />
                  <Button tone="plain" className="!text-base !text-rust" onClick={() => { revoke.setError(null); setRevoking(invite) }}>Revoke</Button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
      </div>
      </div>
      {revoking && (
        <ConfirmSheet title="Revoke this code?" confirmLabel="Revoke" busy={revoke.busy} error={revoke.error} onConfirm={revoke.run} onClose={() => setRevoking(null)}>
          {revoking.email} will not be able to sign up with it.
        </ConfirmSheet>
      )}
    </>
  )
}

function CopyButton({ text }) {
  const [state, setState] = useState('Copy code')
  const copy = async () => {
    setState((await copyText(text)) ? 'Copied' : 'Select it above')
    setTimeout(() => setState('Copy code'), 1800)
  }
  return <Button tone="plain" className="!text-base" onClick={copy}><span aria-live="polite">{state}</span></Button>
}
