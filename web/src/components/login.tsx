import { useState, type FormEvent } from 'react'
import { api, message } from '../client/api'
import { useApp } from '../client/app-state'
import type { Profile } from '../domain/models'
import { Icon, Notice, Sheet } from './ui'
import { GetApp } from './get-app'

interface ResetOptions { options: { emails?: string[]; mobiles?: string[] } }

function PasswordReset({ username, close, done }: { username: string; close: () => void; done: () => void }) {
  const [options, setOptions] = useState<ResetOptions['options']>()
  const [sent, setSent] = useState(false)
  const [started, setStarted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function act(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try { await action() } catch (problem) { setError(message(problem)) } finally { setBusy(false) }
  }

  async function reset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const password = String(data.get('new-password'))
    if (password !== data.get('confirm-password')) {
      setError('The passwords do not match.')
      return
    }
    await act(async () => {
      await api('reset/verify', { username, otp: data.get('otp'), password })
      done()
    })
  }

  return <Sheet title={sent ? 'Reset Password' : 'Choose a reset option'} close={close}>
    {!started && <button className="action outline" type="button" disabled={busy} onClick={() => void act(async () => {
      setOptions((await api<ResetOptions>('reset/options', { username })).options)
      setStarted(true)
    })}>Load reset options</button>}
    {started && !sent && <div className="stack">
      {(options?.emails?.length ?? 0) > 0 && <button className="action outline" disabled={busy} onClick={() => void act(async () => { await api('reset/request', { username, option: 'mail' }); setSent(true) })}>Send OTP by email</button>}
      {(options?.mobiles?.length ?? 0) > 0 && <button className="action outline" disabled={busy} onClick={() => void act(async () => { await api('reset/request', { username, option: 'sms' }); setSent(true) })}>Send OTP by SMS</button>}
      {!options?.emails?.length && !options?.mobiles?.length && <Notice>There are no reset options for this account.</Notice>}
    </div>}
    {sent && <form className="stack" onSubmit={reset}>
      <label>OTP<input name="otp" autoComplete="one-time-code" inputMode="numeric" required /></label>
      <label>New password<input name="new-password" type="password" autoComplete="new-password" required /></label>
      <label>Confirm password<input name="confirm-password" type="password" autoComplete="new-password" required /></label>
      <button className="action outline" disabled={busy}>Reset Password</button>
    </form>}
    {error && <Notice error>{error}</Notice>}
  </Sheet>
}

export function Login({ onSignedIn, adding = false }: { onSignedIn?: (profile: Profile) => void; adding?: boolean } = {}) {
  const { selectProfile, offline, profile: activeProfile } = useApp()
  const [username, setUsername] = useState('')
  const [choices, setChoices] = useState<string[]>([])
  const [verified, setVerified] = useState('')
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reset, setReset] = useState(false)
  const [resetMessage, setResetMessage] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      if (verified) {
        const password = String(data.get('password') ?? '')
        const profile = await api<Profile>('login', { username: verified, password, ...(adding ? { addAccount: true } : {}) }, undefined, adding ? activeProfile?.id : undefined)
        selectProfile(profile)
        onSignedIn?.(profile)
      } else {
        let value = username.trim()
        if (/^\+?\d+$/.test(value)) {
          if (value.replace(/^\+/, '').length < 10) throw new Error('Enter a valid phone number of at least 10 digits.')
          value = '91' + value.slice(-10)
        }
        const { users } = await api<{ users?: string[] }>('lookup', { username: value })
        if (!users?.length) throw new Error('Username not found.')
        if (users.length === 1) setVerified(users[0])
        else setChoices(users)
      }
    } catch (problem) {
      setError(message(problem))
    } finally {
      setBusy(false)
    }
  }

  return <main className="login">
    <header className="login-header"><h1>{adding ? 'Add account' : 'BunkMate'}</h1><p>{adding ? 'Sign in to another student account' : 'Track your attendance and stay above 75%'}</p></header>
    <form className={'login-form' + (verified ? ' login-verified' : '')} onSubmit={submit}>
      <label className="input-row"><Icon name="person-outline" /><input aria-label="Username/Email/Phone" placeholder="Username/Email/Phone" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required value={verified || username} readOnly={Boolean(verified)} onChange={(event) => { setUsername(event.target.value); setError('') }} />
        {verified && <button type="button" aria-label="Edit username" className="icon-button" onClick={() => { setVerified(''); setVisible(false); setError('') }}><Icon name="pencil-outline" size={18} /></button>}
      </label>
      {verified && <label className="input-row"><Icon name="lock-closed-outline" /><input aria-label="Password" name="password" placeholder="Password" type={visible ? 'text' : 'password'} autoComplete="current-password" required />
        <button type="button" className="icon-button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}><Icon name={visible ? 'eye-off-outline' : 'eye-outline'} /></button>
      </label>}
      <button className={'action outline ' + (verified ? '' : 'secondary')} disabled={busy || offline}>{busy ? 'Please wait…' : verified ? 'Login' : 'Continue'}</button>
      {verified && <button type="button" className="forgot text-button" onClick={() => setReset(true)}>Forgot Password ?</button>}
      {error && <Notice error>{error}</Notice>}
      {resetMessage && <Notice>Password updated. Sign in with your new password.</Notice>}
      {offline && <Notice>Reconnect to sign in.</Notice>}
    </form>
    {!adding && <>
      <footer>Developed for students to track attendance and maintain ≥75% per subject</footer>
      <div className="login-install"><GetApp /></div>
    </>}
    {choices.length > 0 && <Sheet title="Choose an account" close={() => setChoices([])}><div className="stack">{choices.map((choice) => <button type="button" className="action outline" key={choice} onClick={() => { setVerified(choice); setChoices([]) }}>{choice}</button>)}</div></Sheet>}
    {reset && <PasswordReset username={verified} close={() => setReset(false)} done={() => { setReset(false); setResetMessage(true) }} />}
  </main>
}
