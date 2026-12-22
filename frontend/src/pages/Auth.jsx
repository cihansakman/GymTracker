import { useState } from 'react'
import { Link } from 'react-router-dom'
import Animal from '../components/Animal'
import { Button, ErrorNote, Field } from '../components/ui'
import { api } from '../lib/api'
import { MOODS } from '../lib/animals'
import { useAction } from '../lib/hooks'
import { useAuth } from '../state/auth'

function AuthPage({ title, children }) {
  return (
    <main className="page pt-safe pb-safe flex min-h-dvh flex-col justify-center">
      <div aria-hidden className="mb-6 flex justify-between">
        {MOODS.map((mood) => <Animal key={mood} mood={mood} className="size-[14.5%] !shrink aspect-square" />)}
      </div>
      <h1 className="mb-5 text-3xl">{title}</h1>
      {children}
    </main>
  )
}

const emailProps = { type: 'email', inputMode: 'email', autoComplete: 'username', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false }
const link = 'inline-flex min-h-11 items-center font-semibold text-pine underline underline-offset-4'

function useFields(initial) {
  const [values, setValues] = useState(initial)
  const bind = (name) => ({ name, value: values[name], onChange: (e) => setValues((v) => ({ ...v, [name]: e.target.value })) })
  return [values, bind]
}

export function Login() {
  const { signIn, notice } = useAuth()
  const [values, bind] = useFields({ email: '', password: '' })
  const login = useAction(async () => {
    if (!values.email.trim() || !values.password) throw new Error('Enter your email and password.')
    signIn(await api.post('/auth/login', { email: values.email.trim(), password: values.password }))
  })
  return (
    <AuthPage title="GymTracker">
      <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); login.run() }}>
        {notice && !login.error && <p role="status" className="rounded-xl bg-butter-pale px-3 py-2.5">{notice}</p>}
        <Field label="Email" {...emailProps} {...bind('email')} />
        <Field label="Password" type="password" autoComplete="current-password" {...bind('password')} />
        <ErrorNote>{login.error}</ErrorNote>
        <Button type="submit" className="w-full" busy={login.busy}>Sign in</Button>
      </form>
      <p className="mt-5 text-center text-soft">Got an invite code? <Link to="/signup" className={link}>Create your account</Link></p>
    </AuthPage>
  )
}

export function Signup() {
  const { signIn } = useAuth()
  const [values, bind] = useFields({ invite_code: '', name: '', email: '', password: '' })
  const signup = useAction(async () => {
    const body = { ...values, invite_code: values.invite_code.trim(), name: values.name.trim(), email: values.email.trim() }
    if (Object.values(body).some((v) => !v)) throw new Error('Fill in all four fields.')
    if (body.password.length < 8) throw new Error('The password needs at least 8 characters.')
    if (new TextEncoder().encode(body.password).length > 72) throw new Error('The password is too long. Use at most 72 characters.')
    signIn(await api.post('/auth/signup', body))
  })
  return (
    <AuthPage title="Create your account">
      <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); signup.run() }}>
        <Field label="Invite code" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} {...bind('invite_code')} />
        <Field label="Email" hint="Use the address your invite was made for." {...emailProps} {...bind('email')} />
        <Field label="Name" autoComplete="name" {...bind('name')} />
        <Field label="Password" hint="At least 8 characters." type="password" autoComplete="new-password" {...bind('password')} />
        <ErrorNote>{signup.error}</ErrorNote>
        <Button type="submit" className="w-full" busy={signup.busy}>Create account</Button>
      </form>
      <p className="mt-5 text-center text-soft">Already have one? <Link to="/login" className={link}>Sign in</Link></p>
    </AuthPage>
  )
}
