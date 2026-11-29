import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { createClientOnlyFn } from '@tanstack/react-start'
import { api, message } from '../client/api'
import {
  emptyRoom, examSessions, floorLabel, reviewRooms, roomFloor, seatingRule, splitRegisterList, validExamDate,
  type DraftRoom, type ExamPublication, type ExamSession, type SeatLayout, type SubjectRoster,
} from '../domain/exam-seating'
import { Icon, Notice } from './ui'
import { mergeNotices, type ScannedNotice } from '../domain/notice-import'

interface RoomEditor { key: string; room: DraftRoom }
const addEditor = (room: DraftRoom): RoomEditor => ({ key: crypto.randomUUID(), room: {
  ...room, layout: { ...room.layout, order: 'columns', rosterOrder: 'departments' },
} })
const inputNumber = (value: string) => value === '' ? null : Number(value)
const readNotices = createClientOnlyFn(async (files: File[], account: string, signal: AbortSignal,
  progress: (message: string) => void, onNotice: (notice: ScannedNotice, file: File) => void) => {
  const { readPaddleNotices } = await import('../client/paddle-ocr')
  return readPaddleNotices(files, account, signal, progress, onNotice)
})

function RoomReview({ row, index, count, errors, update, remove }: {
  row: DraftRoom; index: number; count: number; errors: string[]; update: (room: DraftRoom) => void; remove: () => void
}) {
  const change = (values: Partial<DraftRoom>) => update({ ...row, ...values })
  const layout = (values: Partial<SeatLayout>) => change({ layout: { ...row.layout, ...values } })
  const group = (index: number, values: Partial<SubjectRoster>) => change({
    groups: row.groups.map((item, position) => position === index ? { ...item, ...values } : item),
  })
  return <details className="surface seating-room" open={errors.length > 0 || undefined}>
    <summary><strong>{row.room || 'Room ' + (index + 1) + ' needs a label'}</strong>
      <span className={errors.length ? 'status-text danger' : 'muted'}>{count} IDs{errors.length ? ' · needs review' : ''}</span>
    </summary>
    <div className="stack">
      <div className="seating-fields">
        <label>Room<input value={row.room} onChange={(event) => change({ room: event.target.value })} maxLength={64} /></label>
        <label>Block<input value={row.block} placeholder="Optional" onChange={(event) => change({ block: event.target.value })} maxLength={48} /></label>
        <label>Printed room total<input type="number" min={1} max={1600} value={row.printedTotal ?? ''} placeholder="Required"
          onChange={(event) => change({ printedTotal: inputNumber(event.target.value) })} /></label>
        <label>Floor<select value={row.floorOverride ?? ''} onChange={(event) => change({ floorOverride: inputNumber(event.target.value) })}>
          <option value="">Automatic · {floorLabel(roomFloor(row.room))}</option>
          {[0, 1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{floorLabel(value)}</option>)}
        </select></label>
      </div>
      <fieldset className="seating-rosters">
        <legend>Subject rosters</legend>
        {row.groups.map((roster, position) => <div className="stack seating-roster" key={position}>
          <div className="seating-fields">
            <label>Subject code<input value={roster.subject} maxLength={24} onChange={(event) => group(position, { subject: event.target.value.toUpperCase() })} /></label>
            <label>Printed subject count<input type="number" min={0} max={1600} value={roster.printedCount ?? ''} placeholder="If printed"
              onChange={(event) => group(position, { printedCount: inputNumber(event.target.value) })} /></label>
          </div>
          <label>Registration IDs<textarea rows={4} value={roster.registrationList} autoCapitalize="characters" spellCheck={false} maxLength={32_000}
            onChange={(event) => group(position, { registrationList: event.target.value.toUpperCase() })} /></label>
          <div className="spread"><span className="muted">{splitRegisterList(roster.registrationList).ids.length} readable IDs</span>
            {row.groups.length > 1 && <button type="button" className="text-button danger" onClick={() => change({ groups: row.groups.filter((_, item) => item !== position) })}>Remove subject</button>}
          </div>
        </div>)}
        <button type="button" className="text-button" disabled={row.groups.length >= 20} onClick={() => change({ groups: [...row.groups, emptyRoom().groups[0]] })}>
          <Icon name="add" />Add subject
        </button>
      </fieldset>
      <details className="seating-layout">
        <summary>Bench layout · {row.layout.estimate ? row.layout.columns + ' columns × ' + row.layout.rows + ' rows' : 'Room only'}</summary>
        <label className="seating-check"><input type="checkbox" checked={row.layout.estimate} onChange={(event) => layout({ estimate: event.target.checked })} />Estimate a seat in this room</label>
        {row.layout.estimate && <div className="seating-fields">
          <label>Rows<input type="number" min={1} max={30} value={row.layout.rows || ''} onChange={(event) => layout({ rows: Number(event.target.value) })} /></label>
          <label>Columns<input type="number" min={1} max={12} value={row.layout.columns || ''} onChange={(event) => layout({ columns: Number(event.target.value) })} /></label>
          <label>Seats per bench<select value={row.layout.perBench} onChange={(event) => layout({ perBench: event.target.value === '3' ? 3 : 2 })}><option value="2">2</option><option value="3">3</option></select></label>
        </div>}
        {row.layout.estimate && <p className="muted">Registration order runs from the front to the back of each column, then starts at the front of the next column. AM, CS, EC and EE are departments; each bench has at most one student from each department.</p>}
      </details>
      {!!errors.length && <ul className="seating-errors">{errors.map((error) => <li key={error}>{error}</li>)}</ul>}
      <button type="button" className="text-button danger" onClick={remove}>Remove room</button>
    </div>
  </details>
}

export function SeatingAdmin({ account, offline, publications, onPublished }: {
  account: string; offline: boolean; publications: ExamPublication[]; onPublished: (notice: ExamPublication) => void
}) {
  const [files, setFiles] = useState<File[]>([])
  const [rooms, setRooms] = useState<RoomEditor[]>([])
  const [date, setDate] = useState('')
  const [session, setSession] = useState<ExamSession | ''>('')
  const [startsAt, setStartsAt] = useState('')
  const [title, setTitle] = useState('')
  const [warnings, setWarnings] = useState<string[]>([])
  const [scanConflict, setScanConflict] = useState(false)
  const [reviewed, setReviewed] = useState(false)
  const [replace, setReplace] = useState('')
  const [progress, setProgress] = useState('')
  const [publishing, setPublishing] = useState(false)
  const [error, setError] = useState('')
  const [published, setPublished] = useState<ExamPublication>()
  const importer = useRef<AbortController | null>(null)
  useEffect(() => () => importer.current?.abort(), [account])
  const saved = publications.find((notice) => notice.date === date && notice.session === session)
  const roomReview = useMemo(() => reviewRooms(rooms.map((room) => room.room)), [rooms])
  const invalid = roomReview.some((room) => room.errors.length > 0)
  const total = roomReview.reduce((count, room) => count + room.count, 0)
  const busy = Boolean(progress || publishing)

  function changeRooms(next: RoomEditor[]) {
    setRooms(next)
    setReviewed(false)
  }

  function clear() {
    setFiles([])
    setWarnings([])
    setScanConflict(false)
    changeRooms([])
    setDate('')
    setSession('')
    setStartsAt('')
    setTitle('')
    setReplace('')
    setError('')
  }

  async function scan() {
    if (busy || offline) return
    const controller = new AbortController()
    importer.current = controller
    setError('')
    setProgress('Opening the notice importer…')
    let combined: ScannedNotice = {
      date: date || undefined, session: session || undefined, startsAt: startsAt || undefined, title,
      rooms: [], warnings, mixed: scanConflict,
    }
    try {
      await readNotices(files, account, controller.signal, setProgress, (result, file) => {
        combined = mergeNotices([combined, result])
        setScanConflict(combined.mixed)
        setDate((current) => current || combined.date || '')
        setSession((current) => current || combined.session || '')
        setStartsAt((current) => current || combined.startsAt || '')
        setTitle((current) => current || combined.title || '')
        setWarnings(combined.warnings)
        setRooms((current) => [...current, ...result.rooms.map(addEditor)])
        setReviewed(false)
        setFiles((current) => current.filter((item) => item !== file))
      })
    } catch (problem) { if (!controller.signal.aborted) setError(message(problem)) }
    finally { importer.current = null; setProgress('') }
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!reviewed || invalid || busy || scanConflict || (saved && replace !== saved.revision)) return
    setError('')
    setPublishing(true)
    try {
      const notice = await api<ExamPublication>('exam-seating/publish', {
        date, session, startsAt, title, reviewed, expectedRevision: saved?.revision ?? '', rooms: rooms.map((room) => room.room),
      }, undefined, account)
      clear()
      setPublished(notice)
      onPublished(notice)
    } catch (problem) { setError(message(problem)) }
    finally { setPublishing(false) }
  }

  return <div className="stack seating-admin">
    <section className="surface stack">
      <h2>Upload seating notice</h2>
      <p className="muted">Upload all pages for one date and session. Files are processed by our private PaddleOCR reader on Hugging Face. Check the draft against the notice before publishing.</p>
      {publications.some((notice) => notice.seatRule !== seatingRule) && <Notice>Publish older notices again to apply the corrected department and bench order. Their room allocations remain available.</Notice>}
      <label>Notice files<input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" multiple disabled={busy}
        onChange={(event) => { setFiles(Array.from(event.target.files ?? [])); event.target.value = '' }} /></label>
      {!!files.length && <p className="muted">{files.length} {files.length === 1 ? 'file' : 'files'} selected.</p>}
      <button type="button" className="action outline" disabled={!files.length || busy || offline} onClick={() => void scan()}>
        <Icon name="scan-outline" />Read notice{files.length !== 1 ? 's' : ''}
      </button>
      {progress && <p role="status" className="muted">{progress}</p>}
      {progress && <button type="button" className="text-button" onClick={() => importer.current?.abort()}>Stop reading</button>}
    </section>
    {published && <Notice>Published {published.studentCount} allocations for {published.date} · {examSessions[published.session]}.</Notice>}
    {!!warnings.length && <ul className="seating-errors">{warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>}
    {scanConflict && <Notice error>Clear the draft and import the pages for one exam date and session.</Notice>}
    {error && <Notice error>{error}</Notice>}
    <form onSubmit={publish} aria-busy={busy}>
      <fieldset className="stack seating-editor-fields" disabled={busy}>
      <section className="surface stack">
        <h2>Exam sitting</h2>
        <div className="seating-fields">
          <label>Exam date<input type="date" value={date} required onChange={(event) => { setDate(event.target.value); setReplace(''); setReviewed(false) }} /></label>
          <label>Session<select aria-label="Session" value={session} required onChange={(event) => { setSession(event.target.value as ExamSession | ''); setReplace(''); setReviewed(false) }}>
            <option value="">Choose a session</option>
            {Object.entries(examSessions).map(([value, label]) => <option value={value} key={value}>{label} ({value})</option>)}
          </select></label>
          <label>Start time<input type="time" value={startsAt} onChange={(event) => { setStartsAt(event.target.value); setReviewed(false) }} /></label>
          <label>Exam title<input value={title} maxLength={140} placeholder="Optional" onChange={(event) => { setTitle(event.target.value); setReviewed(false) }} /></label>
        </div>
      </section>
      <div className="spread"><h2>Review rooms</h2><span className="muted">{rooms.length} rooms · {total} IDs</span></div>
      {rooms.map(({ key, room }, index) => <RoomReview row={room} count={roomReview[index].count} errors={roomReview[index].errors}
        index={index} key={key} update={(replacement) => changeRooms(rooms.map((item) => item.key === key ? { key, room: replacement } : item))}
        remove={() => changeRooms(rooms.filter((item) => item.key !== key))} />)}
      <div className="spread">
        <button type="button" className="text-button" disabled={busy || rooms.length >= 64} onClick={() => changeRooms([...rooms, addEditor(emptyRoom())])}><Icon name="add" />Add room manually</button>
        {(rooms.length > 0 || warnings.length > 0) && <button type="button" className="text-button danger" disabled={busy} onClick={clear}>Clear draft</button>}
      </div>
      {!!rooms.length && <section className="surface stack">
        {saved && <label className="seating-check"><input type="checkbox" checked={replace === saved.revision}
          onChange={(event) => setReplace(event.target.checked ? saved.revision : '')} />Replace the published allocations for this date and session.</label>}
        <label className="seating-check"><input type="checkbox" checked={reviewed} onChange={(event) => setReviewed(event.target.checked)} />I checked the date, room labels, registration IDs, and seat layouts against the notice.</label>
        <button className="action outline" disabled={offline || busy || !validExamDate(date) || !session || invalid || scanConflict || !reviewed || Boolean(saved && replace !== saved.revision)}>
          <Icon name="checkmark-circle-outline" />{publishing ? 'Publishing…' : 'Publish seating'}
        </button>
      </section>}
      </fieldset>
    </form>
  </div>
}
