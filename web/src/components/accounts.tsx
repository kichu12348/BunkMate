import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { api, message } from '../client/api'
import { useApp } from '../client/app-state'
import { useResource } from '../client/use-resource'
import type { Profile } from '../domain/models'
import { Login } from './login'
import { Icon, Notice, ScreenHeader, Sheet } from './ui'

export function Accounts() {
  const { profile, offline, selectProfile } = useApp()
  const navigate = useNavigate()
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [remove, setRemove] = useState<Profile>()
  const [target, setTarget] = useState<Profile>()
  const { data, loading, error: loadError, retry } = useResource<Profile[]>('accounts')

  async function switchTo(account: Profile) {
    setBusy(true)
    setError('')
    try {
      const selected = await api<Profile>('accounts/switch', { account: account.id }, undefined, profile?.id)
      selectProfile(selected)
      await navigate({ to: '/', replace: true })
    } catch (problem) { setError(message(problem)) }
    finally { setBusy(false) }
  }

  async function removeAccount() {
    if (!remove) return
    setBusy(true)
    setError('')
    try {
      await api('accounts/remove', { account: remove.id }, undefined, profile?.id)
      setRemove(undefined)
      retry()
    } catch (problem) { setError(message(problem)) }
    finally { setBusy(false) }
  }

  if (adding) return <>
    <header className="screen-header"><button type="button" className="icon-button" aria-label="Back to accounts" onClick={() => setAdding(false)}><Icon name="chevron-back" size={24} /></button></header>
    <Login adding onSignedIn={() => { void navigate({ to: '/', replace: true }) }} />
  </>

  const accounts = data ?? (profile ? [profile] : [])
  return <main>
    <ScreenHeader title="Switch Accounts" back backTo="/settings" />
    <div className="accounts-content">
      {offline && <Notice>Reconnect to manage student accounts.</Notice>}
      {loadError && <Notice error>{loadError}</Notice>}
      {error && !remove && !target && <Notice error>{error}</Notice>}
      <section className="settings-section">
        <h2><Icon name="add-circle-outline" />Add Account</h2>
        <div className="settings-card">
          <button type="button" className="settings-item" disabled={busy || offline || accounts.length >= 5} onClick={() => setAdding(true)}>
            <span className="settings-item-icon"><Icon name="person-add-outline" size={22} /></span>
            <span className="settings-item-text"><strong>Add another account</strong><span>Sign in with a different account</span></span>
            <Icon name="chevron-forward" />
          </button>
        </div>
      </section>
      <p className="accounts-note"><Icon name="warning-outline" size={18} />Please Report Any Errors to the Developer through the Forum or through Github Issues.</p>
      <section className="settings-section">
        <h2><Icon name="people-outline" />Saved Accounts</h2>
        {loading && <p role="status" className="muted accounts-note">Loading accounts…</p>}
        <ul className="account-list">{accounts.map((account) => {
          const active = account.id === profile?.id
          const details = <><span className="account-avatar"><Icon name="person" /></span><span className="account-info">
            <strong>{account.name} {active && <small>Active</small>}</strong>
            <span>{active ? 'Currently signed in' : 'Tap to switch to this account'}</span>
          </span></>
          return <li className={active ? 'active-account' : undefined} key={account.id}>
            {active ? <div className="account-details">{details}<Icon name="checkmark-circle" size={22} /></div>
              : <><button type="button" className="account-details" disabled={busy || offline} onClick={() => { setError(''); setTarget(account) }}>{details}</button>
                <button type="button" className="icon-button" aria-label={'Remove ' + account.name} disabled={busy || offline} onClick={() => { setError(''); setRemove(account) }}><Icon name="trash-outline" /></button></>}
          </li>
        })}</ul>
      </section>
      {accounts.length >= 5 && <p className="muted">Remove an account before adding another.</p>}
    </div>
    {target && <Sheet title="Switch Account" placement="center" close={() => { if (!busy) setTarget(undefined) }}>
      <div className="stack">
        <p>Switch to {target.name}?</p>
        {error && <Notice error>{error}</Notice>}
        <div className="spread">
          <button type="button" className="text-button" disabled={busy} onClick={() => setTarget(undefined)}>Cancel</button>
          <button type="button" className="text-button" disabled={busy} onClick={() => void switchTo(target)}>{busy ? 'Switching…' : 'Switch'}</button>
        </div>
      </div>
    </Sheet>}
    {remove && <Sheet title="Remove account" close={() => { if (!busy) setRemove(undefined) }}>
      <div className="stack">
        <p className="muted">Remove {remove.name} from this browser?</p>
        {error && <Notice error>{error}</Notice>}
        <button type="button" className="action outline danger" disabled={busy} onClick={() => void removeAccount()}>Remove account</button>
      </div>
    </Sheet>}
  </main>
}
