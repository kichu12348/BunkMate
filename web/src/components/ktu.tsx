import { useEffect, useState, type FormEvent } from 'react'
import { Link } from '@tanstack/react-router'
import { ktuSemesters, type GradeCardResponse, type Semester } from '@bunkmate/core/campus'
import { ApiError, api, message } from '../client/api'
import { useApp } from '../client/app-state'
import { Icon, Notice } from './ui'

export function KtuResults() {
  const { profile, offline } = useApp()
  return profile ? <KtuAccount key={profile.id} account={profile.id} offline={offline} /> : null
}

function KtuAccount({ account, offline }: { account: string; offline: boolean }) {
  const [connected, setConnected] = useState<boolean>()
  const [semester, setSemester] = useState<Semester>('1')
  const [grades, setGrades] = useState<Partial<Record<Semester, GradeCardResponse>>>({})
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const grade = grades[semester]

  useEffect(() => {
    const controller = new AbortController()
    api<{ connected: boolean }>('ktu/session', undefined, controller.signal, account)
      .then((result) => setConnected(result.connected))
      .catch((problem) => {
        if (controller.signal.aborted) return
        setConnected(false)
        setError(message(problem))
      })
    return () => controller.abort()
  }, [account])

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      await api('ktu/login', { username: input.get('username'), password: input.get('password') }, undefined, account)
      setShowPassword(false)
      setConnected(true)
    } catch (problem) { setError(message(problem)) }
    finally { setBusy(false) }
  }

  async function loadGrades() {
    setBusy(true)
    setError('')
    try {
      const result = await api<GradeCardResponse>('ktu/grades?semester=' + semester, undefined, undefined, account)
      setGrades((cards) => ({ ...cards, [semester]: result }))
    } catch (problem) {
      if (problem instanceof ApiError && problem.status === 409) {
        setConnected(false)
        setGrades({})
      }
      setError(message(problem))
    } finally { setBusy(false) }
  }

  async function disconnect() {
    setBusy(true)
    setError('')
    try {
      await api('ktu/logout', {}, undefined, account)
      setConnected(false)
      setGrades({})
    } catch (problem) { setError(message(problem)) }
    finally { setBusy(false) }
  }

  return <main>
    <header className="screen-header ktu-header">
      <Link to="/" className="icon-button" aria-label="Back to Home"><Icon name="chevron-back" size={24} /></Link>
      <h1>KTU Results</h1>
      {connected && <button type="button" className="icon-button ktu-disconnect" aria-label="Disconnect KTU" disabled={busy || offline} onClick={() => void disconnect()}>
        <Icon name="log-out-outline" size={22} />
      </button>}
    </header>
    <div className={'screen-body stack' + (connected === false ? ' ktu-login-screen' : '')}>
      {offline && <Notice>Reconnect to load KTU results.</Notice>}
      {error && <Notice error>{error}</Notice>}
      {connected === undefined && <div role="status"><div className="spinner" /><span className="sr-only">Checking KTU session</span></div>}
      {connected === false && <section>
        <h2 className="ktu-section-title"><Icon name="person-circle-outline" />Login to KTU</h2>
        <form className="surface stack ktu-login" onSubmit={connect}>
        <label>Username<input name="username" placeholder="Your KTU username" autoComplete="username" autoCapitalize="characters" spellCheck={false} required maxLength={100} /></label>
        <label>Password<span className="password-field">
          <input name="password" placeholder="Your KTU password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required maxLength={256} />
          <button type="button" className="icon-button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
            <Icon name={showPassword ? 'eye-off-outline' : 'eye-outline'} />
          </button>
        </span></label>
        <button className="action settings-refresh" disabled={busy || offline}>{busy ? 'Logging in…' : 'Login to Portal'}</button>
        </form>
        <p className="ktu-note"><Icon name="shield-checkmark-outline" size={16} />Your KTU connection expires after seven minutes.</p>
      </section>}
      {connected && <>
        <section className="stack">
          <h2 className="ktu-section-title"><Icon name="calendar-outline" />Semester</h2>
          <div className="semester-picker" aria-label="Semester">
            {ktuSemesters.map((value) => <button type="button" disabled={busy} className="chip" aria-pressed={semester === value} key={value} onClick={() => { setSemester(value); setError('') }}>S{value}</button>)}
          </div>
          <button type="button" className="action settings-refresh" disabled={busy || offline} onClick={() => void loadGrades()}>
            <Icon name="cloud-download-outline" />{busy ? 'Loading…' : 'Get Result for Semester ' + semester}
          </button>
        </section>
        {grade && <section className="surface stack" aria-label={'Semester ' + semester + ' results'}>
          <h2>Semester {semester} results</h2>
          <dl className="grade-summary">
            {([['SGPA', grade.sgpa], ['Credits earned', grade.earnedCredits], ['Total credits', grade.totalCredits]] as const)
              .filter(([, value]) => Boolean(value)).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
          {grade.courses.length === 0 && <Notice>No course grades are available for this semester.</Notice>}
          <ul className="grade-list">{grade.courses.map((course, index) => <li key={(course.code || course.course) + index}>
            <div><strong>{course.course}</strong><p className="muted">{[course.code, course.credits && course.credits + ' credits', course.monthYear].filter(Boolean).join(' · ')}</p></div>
            {course.grade && <span className="grade-letter" aria-label={'Grade ' + course.grade}>{course.grade}</span>}
          </li>)}</ul>
        </section>}
      </>}
    </div>
  </main>
}
