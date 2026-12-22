import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BackIcon } from '../components/icons'
import Lineup from '../components/Lineup'
import { Button, ErrorNote, Field } from '../components/ui'
import { api } from '../lib/api'
import { APP_NAME } from '../lib/app'
import { checkPassword } from '../lib/password'
import { useAction } from '../lib/hooks'
import { useAuth } from '../state/auth'

/** Brand panel and form: stacked on a phone, side by side on a desktop. */
function AuthPage({ title, text, left, right, children }) {
  const { signOut } = useAuth()
  return (
    <div className="flex min-h-dvh flex-col lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(30rem,1fr)]">
      <header className="flex flex-col justify-between bg-butter pt-safe lg:min-h-dvh lg:pt-10">
        {/* Leaving also clears the notice, otherwise it would lead straight back here. */}
        <Link to="/" onClick={() => signOut()} className="flex min-h-11 items-center gap-1.5 self-start px-3 font-display text-2xl font-bold lg:px-10 lg:text-4xl">
          <BackIcon className="size-5 lg:hidden" />{APP_NAME}
        </Link>
        <p className="hidden max-w-[11ch] px-10 font-display text-7xl leading-[0.95] font-bold xl:text-8xl lg:block">Lift. Log. Beat it.</p>
        <Lineup left={left} right={right} className="mt-1 [--size:10.5rem] md:[--size:15rem] lg:mb-[12vh] lg:[--size:21rem]" />
      </header>
      <main className="pb-safe flex flex-1 flex-col px-5 pt-13 md:pt-20 lg:justify-center lg:px-12 lg:pt-6">
        <div className="mx-auto w-full max-w-[25rem]">
          <h1 className="text-[2.4rem] leading-none lg:text-5xl">{title}</h1>
          <p className="mt-2 mb-6 text-soft">{text}</p>
          {children}
        </div>
      </main>
    </div>
  )
}

function PasswordField({ label, hint, ...rest }) {
  const [shown, setShown] = useState(false)
  return (
    <div className="relative">
      <Field label={label} hint={hint} type={shown ? 'text' : 'password'} autoCapitalize="none" autoCorrect="off" spellCheck={false} className="pr-20" {...rest} />
      <button type="button" aria-label={shown ? 'Hide password' : 'Show password'} onClick={() => setShown(!shown)} className="absolute top-[2.1rem] right-1 min-h-11 min-w-16 rounded-lg px-2 text-[0.95rem] font-semibold underline underline-offset-4">{shown ? 'Hide' : 'Show'}</button>
    </div>
  )
}

const emailProps = { type: 'email', inputMode: 'email', autoComplete: 'username', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false }
const link = 'inline-flex min-h-11 items-center font-semibold text-ink underline underline-offset-4'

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
    <AuthPage title="Welcome back" text="Sign in and pick up where you left off." left={['calm']} right={['beast']}>
      <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); login.run() }}>
        {notice && !login.error && <p role="status" className="rounded-xl bg-butter-pale px-3 py-2.5">{notice}</p>}
        <Field label="Email" {...emailProps} {...bind('email')} />
        <PasswordField label="Password" autoComplete="current-password" {...bind('password')} />
        <ErrorNote>{login.error}</ErrorNote>
        <Button type="submit" className="!min-h-14 w-full" busy={login.busy}>Sign in</Button>
      </form>
      <p className="mt-4 text-center text-soft">Got an invite code? <Link to="/signup" className={link}>Create your account</Link></p>
    </AuthPage>
  )
}

export function Signup() {
  const { signIn } = useAuth()
  const [values, bind] = useFields({ invite_code: '', name: '', email: '', password: '' })
  const signup = useAction(async () => {
    const body = { ...values, invite_code: values.invite_code.trim(), name: values.name.trim(), email: values.email.trim() }
    if (Object.values(body).some((v) => !v)) throw new Error('Fill in all four fields.')
    checkPassword(body.password)
    signIn(await api.post('/auth/signup', body))
  })
  return (
    <AuthPage title="Create your account" text="You need the invite code you were sent." left={['energetic']} right={['sore']}>
      <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); signup.run() }}>
        <Field label="Invite code" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} {...bind('invite_code')} />
        <Field label="Email" hint="Use the address your invite was made for." {...emailProps} {...bind('email')} />
        <Field label="Name" autoComplete="name" {...bind('name')} />
        <PasswordField label="Password" hint="At least 8 characters." autoComplete="new-password" {...bind('password')} />
        <ErrorNote>{signup.error}</ErrorNote>
        <Button type="submit" className="!min-h-14 w-full" busy={signup.busy}>Create account</Button>
      </form>
      <p className="mt-4 text-center text-soft">Already have one? <Link to="/login" className={link}>Sign in</Link></p>
    </AuthPage>
  )
}
