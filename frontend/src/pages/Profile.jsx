import { Link } from 'react-router-dom'
import { NextIcon } from '../components/icons'
import { Button, PageHeader } from '../components/ui'
import { useAuth } from '../state/auth'

export default function Profile() {
  const { user, signOut } = useAuth()
  return (
    <>
      <PageHeader title="Profile" />
      <div className="space-y-4">
        <section className="rounded-2xl border border-line bg-card p-4">
          <p className="font-display text-xl font-bold break-words">{user.name}</p>
          <p className="break-words text-soft">{user.email}</p>
        </section>
        {user.is_admin && (
          <Link to="/invites" className="key flex min-h-15 items-center gap-3 rounded-2xl border border-line bg-card px-4">
            <span className="flex-1">
              <span className="block font-display text-lg leading-tight font-semibold">Invites</span>
              <span className="text-sm text-soft">Create codes for new people</span>
            </span>
            <NextIcon className="size-5 text-soft" />
          </Link>
        )}
        <Button tone="plain" className="w-full" onClick={() => signOut()}>Sign out</Button>
      </div>
    </>
  )
}
