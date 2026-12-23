import { useEffect, useId, useRef } from 'react'
import { m } from 'framer-motion'
import { Link, useNavigate } from 'react-router-dom'
import { formatDate } from '../lib/dates'
import { useWaiting } from '../lib/waiting'
import { BackIcon, CloseIcon, NextIcon } from './icons'

const TONES = {
  primary: 'bg-main text-white [--edge:var(--color-main-deep)]',
  plain: 'bg-card text-ink border border-line',
  quiet: 'text-ink !shadow-none active:bg-oat-deep',
  danger: 'bg-rust-pale text-rust-deep border border-rust/50 [--edge:#dcae9f]',
}

export function Button({ tone = 'primary', busy = false, disabled, className = '', children, type = 'button', ...rest }) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`key flex min-h-12 items-center justify-center gap-2 rounded-2xl px-4 font-display text-lg font-semibold disabled:opacity-55 ${TONES[tone]} ${className}`}
      {...rest}
    >
      {busy && <Spinner className="size-5" />}
      {children}
    </button>
  )
}

export function IconButton({ label, className = '', children, ...rest }) {
  return (
    <button type="button" aria-label={label} className={`grid size-11 shrink-0 place-items-center rounded-xl active:bg-oat-deep disabled:opacity-35 ${className}`} {...rest}>
      {children}
    </button>
  )
}

export const Spinner = ({ className = 'size-6' }) => (
  <svg aria-hidden viewBox="0 0 24 24" className={`shrink-0 animate-spin ${className}`} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
    <path d="M12 3a9 9 0 1 0 9 9" />
  </svg>
)

/** For a page without an outline of its own: only the raven, see LoadingRaven. */
export function Loading({ label = 'Loading' }) {
  useWaiting()
  return <p className="sr-only">{label}</p>
}

export function ErrorNote({ children, onRetry }) {
  if (!children) return null
  return (
    <div role="alert" className="flex items-center gap-3 rounded-xl bg-rust-pale py-1 pr-1 pl-3 text-[0.95rem] text-rust-deep">
      <p className="flex-1 py-2">{children}</p>
      {onRetry && (
        <button type="button" onClick={() => onRetry()} className="min-h-11 shrink-0 rounded-lg px-3 font-semibold underline underline-offset-2">
          Try again
        </button>
      )}
    </div>
  )
}

export function Field({ label, hint, className = '', ...rest }) {
  return (
    <label className="block">
      <span className="mb-1.5 block font-semibold">{label}</span>
      <input
        className={`block h-13 w-full min-w-0 appearance-none rounded-xl border border-line bg-card px-4 text-[1.0625rem] placeholder:text-soft/60 focus:border-soft focus:outline-1 focus:outline-offset-0 focus:outline-soft ${className}`}
        {...rest}
      />
      {hint && <span className="mt-1.5 block text-sm text-soft">{hint}</span>}
    </label>
  )
}

/** A day written in full. The browser's own field lies on top, unseen, and opens its picker. */
export function DateField({ label, value, className = '', ...rest }) {
  const openPicker = (e) => {
    // A touch opens it anyway, a mouse would have to hit the small calendar icon.
    if (window.matchMedia('(pointer: fine)').matches) e.currentTarget.showPicker?.()
  }
  return (
    <label className="block">
      <span className="mb-1.5 block font-semibold">{label}</span>
      <span className={`relative flex h-13 items-center justify-center rounded-xl border border-line bg-card px-2 text-[1.0625rem] whitespace-nowrap has-focus:border-soft has-focus-visible:outline-3 has-focus-visible:outline-main ${className}`}>
        <span aria-hidden className={value ? '' : 'text-soft'}>{value ? formatDate(value) : 'Choose a day'}</span>
        <input type="date" value={value} onClick={openPicker} className="absolute inset-0 size-full min-w-0 cursor-pointer appearance-none text-[1.0625rem] opacity-0" {...rest} />
      </span>
    </label>
  )
}

export const Skeleton = ({ className = '', style }) => <div aria-hidden style={style} className={`skeleton ${className}`} />

/** Placeholder cards in the shape of what is loading. */
export function SkeletonCards({ label, heights = ['h-40'], className = 'space-y-4' }) {
  useWaiting()
  return (
    <div className={className}>
      <span className="sr-only">{label}</span>
      {heights.map((h, i) => <Skeleton key={i} className={`!rounded-2xl ${h}`} />)}
    </div>
  )
}

/** A titled block. `more` is an optional { to, label } link in the header. */
export function Card({ title, more, className = '', children }) {
  return (
    <section className={`panel p-4 ${className}`}>
      {title && (
        <header className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-[1.2rem] leading-tight">{title}</h2>
          {more && (
            <Link to={more.to} className="-my-2.5 -mr-2 flex min-h-11 shrink-0 items-center gap-0.5 rounded-lg pl-2 text-[0.95rem] font-semibold text-ink">
              {more.label}<NextIcon className="size-4" />
            </Link>
          )}
        </header>
      )}
      {children}
    </section>
  )
}

/** What a page is for, while it has nothing to show. `action` is an optional { to, label }. */
export function EmptyCard({ title, action, className = '', children }) {
  return (
    <section className={`max-w-xl rounded-2xl bg-card p-5 shadow-[0_1px_2px_rgb(45_34_48/0.1),0_6px_18px_rgb(45_34_48/0.06)] ${className}`}>
      <h2 className="text-[1.5rem] leading-tight">{title}</h2>
      <div className="mt-1.5 space-y-2 text-soft">{children}</div>
      {action && (
        <Link to={action.to} className="key mt-5 flex min-h-12 items-center justify-center rounded-2xl bg-main px-4 font-display text-lg font-semibold text-white [--edge:var(--color-main-deep)]">{action.label}</Link>
      )}
    </section>
  )
}

export function Choice({ label, options, value, onChange }) {
  const name = useId()
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-xl bg-oat-deep p-0.5">
      {options.map(([id, text]) => (
        <label key={id} className="relative flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-[10px] px-1 text-center text-[0.95rem] leading-tight font-semibold text-soft transition-colors has-checked:bg-card has-checked:text-ink has-focus-visible:outline-3 has-focus-visible:outline-main">
          <input type="radio" name={name} className="sr-only" checked={value === id} onChange={() => onChange(id)} />
          {text}
        </label>
      ))}
    </div>
  )
}

export function PageHeader({ title, back, onBack, children }) {
  const navigate = useNavigate()
  return (
    <header className="flex min-h-11 items-center gap-1 pb-4">
      {back && (
        <IconButton label="Back" className="-ml-3" onClick={onBack || (() => navigate(back))}>
          <BackIcon />
        </IconButton>
      )}
      <h1 className={`min-w-0 flex-1 leading-tight ${children ? 'text-[1.4rem]' : 'text-[1.75rem]'}`}>{title}</h1>
      {children}
    </header>
  )
}

/** Native modal dialog: focus is trapped and Escape works. A bottom sheet, or the whole screen with `full`. */
export function Sheet({ title, onClose, full = false, children }) {
  const dialog = useRef(null)
  const panel = useRef(null)

  useEffect(() => {
    const el = dialog.current
    el.showModal()
    panel.current.focus({ preventScroll: true })
    // Keep the sheet above the iOS keyboard, which covers fixed elements.
    const vv = window.visualViewport
    const fit = () => {
      const hidden = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
      el.style.setProperty('--keyboard', `${hidden}px`)
    }
    vv?.addEventListener('resize', fit)
    vv?.addEventListener('scroll', fit)
    return () => {
      vv?.removeEventListener('resize', fit)
      vv?.removeEventListener('scroll', fit)
      el.close()
    }
  }, [])

  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="fixed inset-0 m-0 flex h-full max-h-none w-full max-w-none items-end justify-center md:items-center bg-transparent pb-[var(--keyboard,0px)]"
    >
      <m.div
        ref={panel}
        tabIndex={-1}
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className={`flex w-full max-w-[30rem] flex-col bg-oat outline-none ${full ? 'h-full pt-[env(safe-area-inset-top)] md:h-[85%] md:rounded-3xl' : 'max-h-[88%] rounded-t-3xl md:rounded-3xl'}`}
      >
        <div className="flex items-center gap-2 py-2 pr-2 pl-4">
          <h2 className="min-w-0 flex-1 py-1 text-xl">{title}</h2>
          <IconButton label="Close" onClick={onClose}>
            <CloseIcon />
          </IconButton>
        </div>
        <div className="pb-safe min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 md:rounded-b-3xl">{children}</div>
      </m.div>
    </dialog>
  )
}

export function ConfirmSheet({ title, children, confirmLabel, cancelLabel = 'Keep it', tone = 'danger', busy, error, onConfirm, onClose }) {
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-soft">{children}</p>
        <ErrorNote>{error}</ErrorNote>
        <div className="grid grid-cols-2 gap-3 pb-1">
          <Button tone="plain" onClick={onClose}>{cancelLabel}</Button>
          <Button tone={tone} busy={busy} onClick={() => onConfirm()}>{error ? 'Try again' : confirmLabel}</Button>
        </div>
      </div>
    </Sheet>
  )
}
