import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { useApp } from '../client/app-state'
import { message } from '../client/api'
import { classesCanMiss, classesToAttend, formatDate, localDate, percentage, summarize } from '@bunkmate/core/attendance'
import type { Lesson, ManualMark, Mark, Subject } from '@bunkmate/core/attendance-types'
import { Icon, Notice, ScreenHeader, Sheet, type IconName } from './ui'

const hours = [1, 2, 3, 4, 5, 6]
const dayNames = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const monthFormatter = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' })
const fullDate = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })

function title(mark?: Mark | null) {
  return mark === 'present' ? 'Present' : mark === 'absent' ? 'Absent' : 'Unmarked'
}

function AttendanceDay({ date, subject, lessons, close }: { date: string; subject: Subject; lessons: Lesson[]; close: () => void }) {
  const { saveMark, removeMark } = useApp()
  const [hour, setHour] = useState<number>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const selected = lessons.find((lesson) => lesson.hour === hour)

  async function change(value?: Mark, choose?: 'mine' | 'teacher') {
    if (!hour) return
    setBusy(true)
    setError('')
    try {
      const slot = { subjectId: subject.id, date, hour }
      if (value) {
        const mark: ManualMark = { ...slot, value }
        if (choose && selected?.teacher) mark.resolution = { choice: choose, teacherValue: selected.teacher }
        await saveMark(mark)
      } else await removeMark(slot)
    } catch (problem) {
      setError(message(problem))
    } finally {
      setBusy(false)
    }
  }

  const present = lessons.filter((lesson) => lesson.final === 'present').length
  const absent = lessons.filter((lesson) => lesson.final === 'absent').length
  return <Sheet title={hour ? 'Attendance · Hour ' + hour : 'Attendance Details'} close={() => { if (!busy) close() }}>
    <p className="muted">{fullDate.format(localDate(date))}</p>
    {hour === undefined ? <>
      <div className="day-counts">
        <span className="safe"><Icon name="checkmark-circle-outline" /> {present} Present</span>
        <span className="danger"><Icon name="close-circle-outline" /> {absent} Absent</span>
      </div>
      <div className="hours">{hours.map((item) => {
        const lesson = lessons.find((row) => row.hour === item)
        const style = lesson?.conflict ? 'warning' : lesson?.final === 'present' ? 'safe' : lesson?.final === 'absent' ? 'danger' : ''
        return <button type="button" className={style} key={item} aria-label={'Hour ' + item + ', ' + (lesson?.conflict ? 'Conflict' : title(lesson?.final))} onClick={() => { setHour(item); setError('') }}><strong>{item}</strong><span>{lesson?.conflict ? 'Conflict' : title(lesson?.final)}</span></button>
      })}</div>
    </> : <>
      <p className="muted">Professor {title(selected?.teacher)} · My record {title(selected?.marked)}</p>
      <div className="stack form-actions">
        {selected?.conflict && selected.marked && <>
          <button type="button" className="action outline" disabled={busy} onClick={() => void change(selected.marked ?? undefined, 'teacher')}>Use professor’s record</button>
          <button type="button" className="action outline" disabled={busy} onClick={() => void change(selected.marked ?? undefined, 'mine')}>Keep my record</button>
        </>}
        <button type="button" className="action outline safe" disabled={busy} onClick={() => void change('present')}>Mark Present</button>
        <button type="button" className="action outline danger" disabled={busy} onClick={() => void change('absent')}>Mark Absent</button>
        {selected?.marked && <button type="button" className="text-button danger" disabled={busy} onClick={() => void change()}>Delete my record</button>}
        <button type="button" className="text-button" disabled={busy} onClick={() => { setHour(undefined); setError('') }}>Back to hours</button>
      </div>
    </>}
    {error && <Notice error>{error}</Notice>}
  </Sheet>
}

function Calendar({ subject, lessons }: { subject: Subject; lessons: Lesson[] }) {
  const [month, setMonth] = useState(() => {
    const latest = lessons.reduce((value, lesson) => lesson.date > value ? lesson.date : value, '')
    const reference = latest ? localDate(latest) : new Date()
    return new Date(reference.getFullYear(), reference.getMonth(), 1)
  })
  const [day, setDay] = useState<string>()
  const now = new Date()
  const firstOffset = (month.getDay() + 6) % 7
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const cellCount = Math.ceil((days + firstOffset) / 7) * 7
  function changeMonth(step: number) {
    setMonth((date) => new Date(date.getFullYear(), date.getMonth() + step, 1))
  }
  return <>
    <section className="subject-block">
      <h2>Attendance History</h2>
      <p className="muted">Your attendance pattern for {monthFormatter.format(month)}</p>
      <div className="spread calendar-month">
        <button type="button" className="icon-button" aria-label="Previous month" onClick={() => changeMonth(-1)}><Icon name="chevron-back" /></button>
        <strong>{monthFormatter.format(month)}</strong>
        <button type="button" className="icon-button" aria-label="Next month" disabled={month.getFullYear() === now.getFullYear() && month.getMonth() === now.getMonth()} onClick={() => changeMonth(1)}><Icon name="chevron-forward" /></button>
      </div>
      <div className="calendar">
        {dayNames.map((name, index) => <span className="weekday" key={index}>{name}</span>)}
        {Array.from({ length: cellCount }, (_, index) => {
          const date = new Date(month.getFullYear(), month.getMonth(), index - firstOffset + 1)
          const key = formatDate(date)
          const entries = lessons.filter((lesson) => lesson.date === key)
          const within = date.getMonth() === month.getMonth()
          const state = entries.some((lesson) => lesson.conflict)
            ? 'warning' : entries.some((lesson) => lesson.final === 'absent') ? 'danger' : entries.some((lesson) => lesson.final === 'present') ? 'safe' : ''
          return <button type="button" className={'day-cell ' + state + (within ? '' : ' adjacent')}
            key={key} disabled={!within || date.getDay() === 0 || date > now}
            aria-label={fullDate.format(date)} onClick={() => setDay(key)}>
            <strong>{date.getDate()}</strong>{entries.length > 0 && <small>{entries.length}</small>}
          </button>
        })}
      </div>
    </section>
    {day && <AttendanceDay key={day} date={day} subject={subject} lessons={lessons.filter((lesson) => lesson.date === day)} close={() => setDay(undefined)} />}
  </>
}

export function SubjectScreen({ subjectId }: { subjectId: string }) {
  const { snapshot, schedule, loading, reportError, reload, offline } = useApp()
  const subject = snapshot?.subjects.find((course) => course.id === subjectId)
  if (!subject || !snapshot) return <main>
    <ScreenHeader title="Subject Details" back />
    <div className="screen-body">
      {(!snapshot && loading) ? <div className="spinner" aria-label="Loading attendance" /> : <Notice error={Boolean(reportError)}>{reportError || 'This subject is unavailable with the current filters.'}</Notice>}
      {reportError && !offline && <button type="button" className="action outline" onClick={() => void reload()}>Retry</button>}
    </div>
  </main>

  const lessons = schedule.filter((lesson) => lesson.subjectId === subject.id)
  const stats = summarize(subject, lessons, snapshot.lessons)
  const canMiss = classesCanMiss(stats.total, stats.attended)
  const toAttend = classesToAttend(stats.total, stats.attended)
  const cards: { label: string; value: string | number; icon: IconName; style: string }[] = [
    { label: 'Total Classes', value: stats.total, icon: 'calendar-outline', style: 'accent' },
    { label: 'Present', value: stats.attended, icon: 'checkmark-circle-outline', style: 'safe' },
    { label: 'Absent', value: stats.total - stats.attended, icon: 'close-circle-outline', style: 'danger' },
    { label: 'Percentage', value: percentage(stats.percentage), icon: 'stats-chart-outline', style: stats.status },
  ]
  if (canMiss > 0) cards.push({ label: canMiss === 1 ? 'Bunkable Class' : 'Bunkable Classes', value: canMiss, icon: 'bed-outline', style: 'accent' })
  if (toAttend > 0) cards.push({ label: 'Classes to Attend', value: toAttend, icon: 'alert-circle-outline', style: 'danger' })
  return <main>
    <ScreenHeader title={subject.name} subtitle={subject.code} back />
    <div className="screen-body">
      {offline && <Notice>Offline. Manual entries are saved on this device.</Notice>}
      <section className="subject-block">
        <h2>Attendance Overview</h2>
        <div className="detail-stats">{cards.map((card) => <div className={'detail-card ' + card.style} key={card.label}>
          <span className="detail-icon"><Icon name={card.icon} /></span><strong>{card.value}</strong><span>{card.label}</span>
        </div>)}</div>
      </section>
      <Link className="action outline assignments-link" to="/assignments/$subjectId" params={{ subjectId }}><Icon name="document-text-outline" />View Assignments<Icon name="chevron-forward" /></Link>
      <Calendar key={subjectId} subject={subject} lessons={lessons} />
    </div>
  </main>
}
