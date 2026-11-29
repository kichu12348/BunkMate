import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { localDate, percentage } from '@bunkmate/core/attendance'
import { dutyLeaveImpact } from '@bunkmate/core/duty-leave'
import { message } from '../client/api'
import { useApp } from '../client/app-state'
import * as storage from '../client/storage'
import type { DutyLeave } from '../domain/models'
import { DatePicker, longDate } from './date-picker'
import { Icon, Notice, ScreenHeader, Sheet } from './ui'

const shortDate = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'long' })
const month = new Intl.DateTimeFormat('en-GB', { month: 'short' })

function useDocumentUrl(document?: Blob) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!document) { setUrl(undefined); return }
    const preview = URL.createObjectURL(document)
    setUrl(preview)
    return () => URL.revokeObjectURL(preview)
  }, [document])
  return url
}

function DutyLeaveCard({ leave, uncovered, disabled, update, edit, remove }: {
  leave: DutyLeave
  uncovered: boolean
  disabled: boolean
  update: () => void
  edit: () => void
  remove: () => void
}) {
  const [preview, setPreview] = useState(false)
  const date = localDate(leave.date)
  const documentUrl = useDocumentUrl(leave.document)
  const image = leave.document?.type.startsWith('image/')

  return <article className="duty-card">
    <div className="duty-card-header">
      <span className="duty-date-badge"><strong>{String(date.getDate()).padStart(2, '0')}</strong><span>{month.format(date)}</span></span>
      <div><h3>{leave.reason}</h3><p>{longDate(leave.date)}{leave.endDate ? ' – ' + shortDate.format(localDate(leave.endDate)) : ''}</p></div>
    </div>
    <div className="duty-tags">
      <span className="duty-tag"><Icon name="time-outline" size={14} />{leave.hours === 'full_day' ? 'Full Day' : 'Hours: ' + leave.hours.join(', ')}</span>
      {documentUrl && <button type="button" className="duty-tag duty-document" onClick={() => setPreview(true)}>
        {image ? <img src={documentUrl} alt="" /> : <Icon name="document-attach-outline" size={16} />} Attachment
      </button>}
    </div>
    {uncovered && <p className="duty-warning"><Icon name="warning-outline" size={14} />No absent periods covered by this leave.</p>}
    <div className="duty-actions">
      <button type="button" className="duty-approve" aria-pressed={leave.approved} disabled={disabled} onClick={update}>
        <Icon name={leave.approved ? 'checkmark-circle' : 'ellipse-outline'} size={16} />{leave.approved ? 'Approved' : 'Approve'}
      </button>
      <button type="button" disabled={disabled} onClick={edit}><Icon name="create-outline" size={16} />Edit</button>
      <button type="button" className="danger" disabled={disabled} onClick={remove}><Icon name="trash-outline" size={16} />Delete</button>
    </div>
    {preview && documentUrl && <Sheet title="Attachment" placement={image ? 'fullscreen' : 'center'} close={() => setPreview(false)}>
      {image ? <img className="duty-preview-image" src={documentUrl} alt={leave.documentName || 'Duty leave attachment'} />
        : <a className="action outline" href={documentUrl} download={leave.documentName || 'Duty leave attachment.pdf'}>Download attachment</a>}
    </Sheet>}
  </article>
}

function DutyLeaveForm({ initial, close, save }: {
  initial?: DutyLeave; close: () => void; save: (entry: DutyLeave) => Promise<void>
}) {
  const [date, setDate] = useState(initial?.date ?? '')
  const [reason, setReason] = useState(initial?.reason ?? '')
  const [fullDay, setFullDay] = useState(initial?.hours === undefined || initial.hours === 'full_day')
  const [hours, setHours] = useState<number[]>(Array.isArray(initial?.hours) ? initial.hours : [])
  const [document, setDocument] = useState(initial?.document)
  const [documentName, setDocumentName] = useState(initial?.documentName)
  const [calendar, setCalendar] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const preview = useDocumentUrl(document)
  const canSave = Boolean(date && reason.trim() && (fullDay || hours.length) && !saving)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSave) return
    setError('')
    setSaving(true)
    try {
      await save({
        id: initial?.id ?? crypto.randomUUID(),
        createdAt: initial?.createdAt ?? Date.now(),
        date, ...(initial?.date === date && initial.endDate ? { endDate: initial.endDate } : {}),
        reason: reason.trim(), approved: initial?.approved ?? false,
        hours: fullDay ? 'full_day' : [...hours].sort((a, b) => a - b),
        document, documentName,
      })
      close()
    } catch (problem) { setError(message(problem)) }
    finally { setSaving(false) }
  }

  return <Sheet title={initial ? 'Edit Duty Leave' : 'Add Duty Leave'} close={() => { if (!saving) close() }}>
    <form className="duty-form" onSubmit={submit}>
      <div><span className="duty-field-label">Date *</span>
        <button type="button" className="action outline duty-pick-date" onClick={() => setCalendar(true)} disabled={saving}>
          <Icon name="calendar-outline" size={20} />{date ? weekday.format(localDate(date)) + ', ' + shortDate.format(localDate(date)) : 'Select a date'}
        </button>
      </div>
      <fieldset>
        <legend className="duty-field-label">Duration *</legend>
        <div className="duty-duration">
          <button type="button" aria-pressed={fullDay} onClick={() => setFullDay(true)}>Full Day</button>
          <button type="button" aria-pressed={!fullDay} onClick={() => setFullDay(false)}>Specific Hours</button>
        </div>
        {!fullDay && <div className="duty-hours">
          {[1, 2, 3, 4, 5, 6].map((hour) => <button type="button" key={hour} aria-pressed={hours.includes(hour)}
            onClick={() => setHours((previous) => previous.includes(hour) ? previous.filter((item) => item !== hour) : [...previous, hour])}>Hour {hour}</button>)}
        </div>}
      </fieldset>
      <label className="duty-field-label">Reason *
        <textarea required rows={3} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)}
          placeholder="e.g. NSS Camp, Workshop, Sports Event..." />
      </label>
      <div><span className="duty-field-label">Image <small>(optional)</small></span>
        {document ? <div className="duty-file">
          {preview && document.type.startsWith('image/') ? <img src={preview} alt="" /> : <Icon name="document-attach-outline" />}
          <span>{documentName || 'Attachment'}</span>
          <button type="button" className="icon-button danger" aria-label="Remove attachment" disabled={saving}
            onClick={() => { setDocument(undefined); setDocumentName(undefined) }}><Icon name="close-circle" /></button>
        </div> : <label className="action outline duty-upload">
          <Icon name="images-outline" size={22} /> Choose Image
          <input type="file" aria-label="Choose Image" accept="image/*" className="sr-only" disabled={saving} onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (!file) return
            if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) { setError('Choose an image up to 10 MB.'); return }
            setError('')
            setDocument(file)
            setDocumentName(file.name)
          }} />
        </label>}
      </div>
      {!!error && <Notice error>{error}</Notice>}
      <button className="action duty-save" disabled={!canSave}><Icon name="checkmark-circle" />
        {saving ? 'Saving…' : initial ? 'Update Duty Leave' : 'Save Duty Leave'}
      </button>
    </form>
    {calendar && <DatePicker selected={date ? [date] : []} onSelect={(value) => { setDate(value); setCalendar(false) }} close={() => setCalendar(false)} />}
  </Sheet>
}

export function DutyLeaves() {
  const { profile } = useApp()
  return profile ? <DutyLeaveTracker key={profile.id} account={profile.id} /> : null
}

function DutyLeaveTracker({ account }: { account: string }) {
  const { snapshot, schedule } = useApp()
  const [leaves, setLeaves] = useState<DutyLeave[]>()
  const [editing, setEditing] = useState<DutyLeave | null>()
  const [deleting, setDeleting] = useState<DutyLeave>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const impact = useMemo(() => snapshot && leaves ? dutyLeaveImpact(snapshot, schedule, leaves) : undefined, [snapshot, schedule, leaves])

  useEffect(() => {
    let active = true
    storage.getDutyLeaves(account).then((value) => { if (active) setLeaves(value) })
      .catch((problem) => { if (active) setError(message(problem)) })
    return () => { active = false }
  }, [account])

  async function save(entry: DutyLeave) {
    await storage.saveDutyLeave(account, entry)
    setLeaves((previous) => [...(previous ?? []).filter((item) => item.id !== entry.id), entry])
  }

  async function update(entry: DutyLeave) {
    setBusy(true)
    setError('')
    try { await save({ ...entry, approved: !entry.approved }) }
    catch (problem) { setError(message(problem)) }
    finally { setBusy(false) }
  }

  async function remove() {
    if (!deleting) return
    setBusy(true)
    setError('')
    try {
      await storage.deleteDutyLeave(account, deleting.id)
      setLeaves((previous) => previous?.filter((entry) => entry.id !== deleting.id))
      setDeleting(undefined)
    } catch (problem) { setError(message(problem)) }
    finally { setBusy(false) }
  }

  return <main className="duty-page">
    <ScreenHeader title="Duty Leave" back backTo="/report" />
    <div className="duty-body">
      {!!error && !deleting && <Notice error>{error}</Notice>}
      {leaves && leaves.length > 0 && <>
        {impact && snapshot?.subjects.length ? <section className="duty-impact">
          <h2><Icon name="trending-up" size={16} />Expected Impact</h2>
          {impact.impacts.length ? <div className="duty-impact-list">{impact.impacts.map(({ subject, current, projected }) => <div key={subject.id} className="duty-impact-item">
            <h3>{subject.name}</h3><p>{percentage(current)} <Icon name="arrow-forward" size={12} /> <strong>{percentage(projected)}</strong></p>
          </div>)}</div> : <p className="duty-impact-empty">No absent periods covered by duty leave yet.</p>}
        </section> : null}
        <h2 className="date-section-title">Your Duty Leaves ({leaves.length})</h2>
        {leaves.slice().sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt).map((leave) => <DutyLeaveCard
          key={leave.id} leave={leave} disabled={busy} uncovered={Boolean(impact && !impact.covered.has(leave.id))}
          update={() => void update(leave)} edit={() => setEditing(leave)} remove={() => { setError(''); setDeleting(leave) }}
        />)}
      </>}
      {!leaves?.length && !error && (leaves ? <div className="duty-empty">
        <span><Icon name="document-text-outline" size={64} /></span><h2>No Duty Leaves</h2>
        <p>Tap the button below to log a duty leave.<br />Duty leaves can be claimed with a valid signed document.</p>
      </div> : <div className="spinner" role="status" aria-label="Loading duty leaves" />)}
    </div>
    <button type="button" className="duty-fab" aria-label="Add Duty Leave" disabled={!leaves} onClick={() => setEditing(null)}><Icon name="add" size={28} /></button>
    {editing !== undefined && <DutyLeaveForm initial={editing ?? undefined} save={save} close={() => setEditing(undefined)} />}
    {deleting && <Sheet title="Delete Duty Leave" placement="center" close={() => { if (!busy) setDeleting(undefined) }}>
      <div className="stack">
        <p>Remove duty leave for {shortDate.format(localDate(deleting.date))}?</p>
        {!!error && <Notice error>{error}</Notice>}
        <div className="spread">
          <button type="button" className="text-button" disabled={busy} onClick={() => setDeleting(undefined)}>Cancel</button>
          <button type="button" className="text-button danger" disabled={busy} onClick={() => void remove()}>Delete</button>
        </div>
      </div>
    </Sheet>}
  </main>
}

