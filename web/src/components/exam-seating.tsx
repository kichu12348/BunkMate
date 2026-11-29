import { Suspense, lazy, useState, type FormEvent } from 'react'
import { api, message } from '../client/api'
import { useApp } from '../client/app-state'
import { useResource } from '../client/use-resource'
import { examSessions, floorLabel, normalizeRegisterId, type ExamPublication, type SeatingLookup } from '../domain/exam-seating'
import { Icon, Notice, ScreenHeader } from './ui'

const SeatingAdmin = lazy(() => import('./seating-admin').then((module) => ({ default: module.SeatingAdmin })))
const dateLabel = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

function SeatResult({ result }: { result: SeatingLookup }) {
  const seat = result.seat
  return <section className="surface stack seat-result">
    <div className="seat-result-heading">
      <span className="detail-icon accent"><Icon name="location-outline" /></span>
      <div><h2>{/^\d/.test(result.room) ? 'Room ' + result.room : result.room}</h2>
        <p className="muted">{[result.block, floorLabel(result.floor)].filter(Boolean).join(' · ')}</p>
      </div>
    </div>
    <p>{examSessions[result.session]}{result.startsAt ? ' · ' + result.startsAt : ''} · {result.subject}</p>
    {result.title && <p className="muted">{result.title}</p>}
    {seat ? <>
      <div className="seat-estimate">
        <h3>Estimated seat</h3>
        <p><strong>Row {seat.row}</strong> · <strong>Column {seat.column}</strong> · <strong>Bench position {seat.benchPosition} of {seat.perBench}</strong></p>
      </div>
      <div className="seat-map" aria-hidden="true">
        <span>Front of room</span>
        <div className="seat-map-grid" style={{ gridTemplateColumns: 'repeat(' + seat.columns + ', minmax(0, 1fr))' }}>
          {Array.from({ length: seat.rows * seat.columns }, (_, index) => {
            const marked = Math.floor(index / seat.columns) + 1 === seat.row && index % seat.columns + 1 === seat.column
            return <span className={marked ? 'seat-bench selected-seat' : 'seat-bench'} key={index}>
              {marked ? seat.benchPosition : <span />}
            </span>
          })}
        </div>
      </div>
      <p className="muted">Registration order runs front to back in each column. Rows count from the front and columns from the left as you face the front. Students sharing a bench are from different departments. Follow the invigilator’s assigned seat.</p>
    </> : <p className="muted">Check your seat with the invigilator.</p>}
  </section>
}

export function ExamSeating() {
  const { profile, offline } = useApp()
  return profile ? <SeatingScreen account={profile.id} username={profile.username} offline={offline} key={profile.id} /> : null
}

function SeatingScreen({ account, username, offline }: { account: string; username: string; offline: boolean }) {
  const { data, error, loading, retry } = useResource<{ admin: boolean; publications: ExamPublication[] }>('exam-seating')
  const [tab, setTab] = useState<'find' | 'upload'>('find')
  const [date, setDate] = useState('')
  const [registration, setRegistration] = useState(normalizeRegisterId(username))
  const [results, setResults] = useState<SeatingLookup[]>()
  const [lookupError, setLookupError] = useState('')
  const [busy, setBusy] = useState(false)
  const [recent, setRecent] = useState<ExamPublication[]>([])
  const published = [...recent, ...(data?.publications ?? []).filter((notice) => !recent.some((item) => item.date === notice.date && item.session === notice.session))]
    .sort((a, b) => b.date.localeCompare(a.date))
  const dates = [...new Set(published.map((publication) => publication.date))]
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const selectedDate = dates.includes(date) ? date : dates.filter((value) => value >= today).at(-1) ?? dates[0] ?? ''

  async function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const id = normalizeRegisterId(registration)
    setResults(undefined)
    setLookupError('')
    if (!id) { setLookupError('Enter the registration ID as printed on the notice.'); return }
    setBusy(true)
    try { setResults(await api<SeatingLookup[]>('exam-seating/lookup', { date: selectedDate, registration: id }, undefined, account)) }
    catch (problem) { setLookupError(message(problem)) }
    finally { setBusy(false) }
  }

  return <main>
    <ScreenHeader title="Exam Seating" back />
    <div className="screen-body stack">
      {offline && <Notice>Reconnect to check published exam seating.</Notice>}
      {loading && <div role="status" aria-label="Loading exam dates" className="spinner" />}
      {error && <><Notice error>{error}</Notice><button type="button" className="action outline" onClick={retry}>Retry</button></>}
      {data?.admin && <div className="seating-tabs" aria-label="Exam seating tools">
        <button type="button" className="chip" aria-pressed={tab === 'find'} onClick={() => setTab('find')}>Find my seat</button>
        <button type="button" className="chip" aria-pressed={tab === 'upload'} onClick={() => setTab('upload')}>Upload notice</button>
      </div>}
      {data && tab === 'find' && (dates.length ? <>
        <form className="surface stack" onSubmit={lookup}>
          <label>Exam date<select value={selectedDate} disabled={busy} onChange={(event) => { setDate(event.target.value); setResults(undefined); setLookupError('') }}>
            {dates.map((value) => <option value={value} key={value}>{dateLabel.format(new Date(value + 'T00:00:00Z'))}</option>)}
          </select></label>
          <label>Registration ID<input value={registration} placeholder="Enter your registration ID" maxLength={32}
            disabled={busy} autoComplete="off" autoCapitalize="characters" spellCheck={false} required
            onChange={(event) => { setRegistration(event.target.value.toUpperCase()); setResults(undefined); setLookupError('') }} /></label>
          <button className="action outline" disabled={offline || busy || !registration.trim()}><Icon name="search-outline" />{busy ? 'Finding your seat…' : 'Find my seat'}</button>
        </form>
        {lookupError && <Notice error>{lookupError}</Notice>}
        {results?.length === 0 && <Notice>No allocation matched this registration ID on the selected date.</Notice>}
        {results?.map((result) => <SeatResult result={result} key={result.date + ':' + result.session} />)}
      </> : <Notice>No exam seating notices have been published yet.</Notice>)}
      {data?.admin && tab === 'upload' && <Suspense fallback={<div role="status" aria-label="Loading notice editor" className="spinner" />}>
        <SeatingAdmin account={account} offline={offline} publications={published} onPublished={(notice) =>
          setRecent((current) => [notice, ...current.filter((item) => item.date !== notice.date || item.session !== notice.session)])} />
      </Suspense>}
    </div>
  </main>
}
