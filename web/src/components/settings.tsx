import { appConfig } from '@bunkmate/core/app-config'
import { academicYears, semesters } from '@bunkmate/core/attendance'
import { Link, useNavigate } from '@tanstack/react-router'
import { useState, type ReactNode } from 'react'
import { message } from '../client/api'
import { useApp } from '../client/app-state'
import { useWebTheme } from '../client/theme'
import { ProfilePhoto } from './profile-photo'
import { Icon, Notice, Sheet, type IconName } from './ui'

function Section({ title, icon, children }: { title: string; icon: IconName; children: ReactNode }) {
  return <section className="settings-section">
    <h2><Icon name={icon} size={20} />{title}</h2>
    {children}
  </section>
}

function Item({ title, subtitle, icon, right = true, brand = false }: { title: string; subtitle: string; icon: IconName; right?: boolean; brand?: boolean }) {
  return <>
    <span className="settings-item-icon"><Icon name={icon} size={22} /></span>
    <span className="settings-item-text"><strong className={brand ? 'settings-brand' : undefined}>{title}</strong><span>{subtitle}</span></span>
    {right && <span className="settings-item-end"><Icon name="chevron-forward" size={18} /></span>}
  </>
}

export function Settings() {
  const { profile, offline, logout, updatePreference, reload } = useApp()
  const navigate = useNavigate()
  const { mode, setPreference } = useWebTheme()
  const dark = mode === 'dark'
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [selecting, setSelecting] = useState<'year' | 'semester'>()
  const year = profile?.year || '0'
  const semester = profile?.semester || '0'
  const years = academicYears()
  const selectedYear = years.find((option) => option.value === year)?.label ?? year
  const selectedSemester = semesters.find((option) => option.value === semester)?.label ?? semester

  async function perform(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try { await action() } catch (problem) { setError(message(problem)) } finally { setBusy(false) }
  }

  async function change(value: string) {
    if (!selecting) return
    await perform(async () => {
      await updatePreference(selecting, value)
      setSelecting(undefined)
    })
  }

  const support = [
    { title: appConfig.NAME, subtitle: appConfig.DESCRIPTION, icon: 'happy-outline', href: 'https://bunkmate.kichu.dpdns.org/', brand: true },
    { title: 'Contribute on GitHub', subtitle: 'Star the repository & contribute', icon: 'logo-github', href: 'https://github.com/kichu12348/BunkMate' },
    { title: 'Follow me on Instagram', subtitle: 'blu blu blu', icon: 'logo-instagram', href: 'https://www.instagram.com/belulu.lulu' },
    { title: 'Buy Me a Coffee', subtitle: 'Support the development', icon: 'cafe-outline', href: 'https://buymeacoffee.com/rmahadevane' },
  ] as const

  return <main className="settings">
    <header className="settings-header"><h1>Settings</h1></header>
    <div className="settings-profile">
      <div className="profile-card">
        {profile && <ProfilePhoto key={profile.id} account={profile.id} />}
        <div className="settings-profile-info"><h2>{profile?.name}</h2>
          <p><Icon name="school" size={14} /> Student Account</p>
        </div>
      </div>
    </div>
    <Section title="Academic Settings" icon="book-outline">
      <div className="settings-card settings-academic">
        <div><p id="settings-year">Academic Year</p>
          <button type="button" className="settings-dropdown" aria-label={'Academic Year, ' + selectedYear} disabled={busy || offline} onClick={() => { setError(''); setSelecting('year') }}>
            {selectedYear}<Icon name="chevron-down" size={18} />
          </button>
        </div>
        <div><p id="settings-semester">Semester</p>
          <button type="button" className="settings-dropdown" aria-label={'Semester, ' + selectedSemester} disabled={busy || offline} onClick={() => { setError(''); setSelecting('semester') }}>
            {selectedSemester}<Icon name="chevron-down" size={18} />
          </button>
        </div>
        <button type="button" className="action settings-refresh" disabled={busy || offline} onClick={() => void perform(async () => { await reload() })}>
          <Icon name="refresh-outline" />{busy ? 'Refreshing…' : 'Refresh Attendance'}
        </button>
      </div>
    </Section>
    <Section title="Preferences" icon="color-palette-outline">
      <div className="settings-card">
        <button type="button" role="switch" aria-checked={dark} aria-label="Dark Mode" className="settings-item" onClick={() => setPreference(dark ? 'light' : 'dark')}>
          <Item title="Dark Mode" subtitle={dark ? 'Dark theme enabled' : 'Light theme enabled'} icon={dark ? 'moon' : 'sunny'} right={false} />
          <span className="settings-switch" aria-hidden="true"><span /></span>
        </button>
      </div>
    </Section>
    <Section title="About & Support" icon="information-circle-outline">
      <div className="settings-card">
        {support.map((item, index) => <div key={item.href}>
          <a className="settings-item" href={item.href}><Item {...item} /></a>
          {index === 0 && <div className="settings-item"><Item title="Version" subtitle={appConfig.VERSION} icon="information" right={false} /></div>}
        </div>)}
      </div>
    </Section>
    <Section title="Account" icon="shield-checkmark-outline">
      <div className="settings-card settings-account">
        <Link className="settings-item" to="/accounts"><Item title="Switch Account" subtitle="Switch to another account" icon="swap-horizontal-outline" /></Link>
        <button type="button" className="settings-item danger" disabled={busy || offline} onClick={() => { setError(''); setConfirm(true) }}>
          <Item title="Logout" subtitle="Sign out from your account" icon="log-out-outline" />
        </button>
      </div>
    </Section>
    {error && !confirm && !selecting && <div className="screen-body"><Notice error>{error}</Notice></div>}
    <footer className="settings-footer" aria-hidden="true"><Icon name="heart" size={20} /></footer>
    {selecting && <Sheet title={selecting === 'year' ? 'Academic Year' : 'Semester'} close={() => { if (!busy) setSelecting(undefined) }}>
      <div className="stack">{(selecting === 'year' ? years : semesters).map((option) => <button type="button" key={option.value} className="action outline"
        disabled={busy} aria-pressed={(selecting === 'year' ? year : semester) === option.value} onClick={() => void change(option.value)}>{option.label}</button>)}</div>
      {error && <Notice error>{error}</Notice>}
    </Sheet>}
    {confirm && <Sheet title="Confirm Logout" placement="center" close={() => { if (!busy) setConfirm(false) }}>
      <p className="muted">Log out of all saved accounts in this browser?</p>
      <div className="spread">
        <button type="button" className="text-button" disabled={busy} onClick={() => setConfirm(false)}>Cancel</button>
        <button type="button" className="text-button danger" disabled={busy} onClick={() => void perform(async () => { await logout(); await navigate({ to: '/', replace: true }) })}>Logout</button>
      </div>
      {error && <Notice error>{error}</Notice>}
    </Sheet>}
  </main>
}

