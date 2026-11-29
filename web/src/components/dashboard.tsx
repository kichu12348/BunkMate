import { Link } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { message } from '../client/api'
import { useApp } from '../client/app-state'
import { academicYears, attendanceStatus, classesCanMiss, classesToAttend, percentage, semesters, summarize, timeAgo } from '@bunkmate/core/attendance'
import type { Status, Subject } from '@bunkmate/core/attendance-types'
import { Icon, Notice, Sheet, type IconName } from './ui'
import { GetApp } from './get-app'

const statuses = {
  danger: { icon: 'alert-circle', heading: 'Critical Attention Required', label: 'Critical' },
  warning: { icon: 'warning', heading: 'Needs Attention', label: 'Warning' },
  safe: { icon: 'checkmark-circle', heading: 'Good Standing', label: 'Safe' },
} satisfies Record<Status, { icon: IconName; heading: string; label: string }>

const statusKeys: Status[] = ['danger', 'warning', 'safe']

function SubjectCard({ subject, stats }: { subject: Subject; stats: ReturnType<typeof summarize> }) {
  const canMiss = classesCanMiss(stats.total, stats.attended)
  const toAttend = classesToAttend(stats.total, stats.attended)
  let advice = 'Close to minimum requirement'
  if (stats.status === 'danger') advice = 'Must attend ' + toAttend + (toAttend === 1 ? ' class' : ' classes') + ' to reach 75%'
  if (stats.status === 'safe') advice = canMiss ? 'Can miss ' + canMiss + ' more ' + (canMiss === 1 ? 'class' : 'classes') : 'No classes to spare'
  if (stats.conflicts) advice += ' • ' + stats.conflicts + (stats.conflicts === 1 ? ' conflict' : ' conflicts')
  else if (stats.manual) advice += ' • ' + stats.manual + ' self-marked'

  return <Link className={'subject-card ' + stats.status} to="/subjects/$subjectId" params={{ subjectId: subject.id }}>
    <div className="subject-row"><div><h3>{subject.name}</h3><p>{subject.code}</p></div>
      <span className="status-badge"><Icon name={statuses[stats.status].icon} size={16} /></span>
    </div>
    <div className="card-stats">
      <div><span>Attendance</span><strong className="status-text">{percentage(stats.percentage)}</strong></div>
      <div><span>Classes</span><strong>{stats.attended}/{stats.total}</strong></div>
    </div>
    <div className="progress-row"><div className="progress-track" aria-hidden="true"><span style={{ width: Math.min(stats.percentage, 100) + '%' }} /></div><span>{percentage(stats.percentage)}</span></div>
    <p className="card-advice status-text">{advice}</p>
  </Link>
}

export function Dashboard() {
  const { profile, snapshot, schedule, offline, loading, reportError, reload, updatePreference } = useApp()
  const [filter, setFilter] = useState<Status | 'all'>('all')
  const [select, setSelect] = useState<'year' | 'semester'>()
  const [filterError, setFilterError] = useState('')
  const [filterBusy, setFilterBusy] = useState(false)
  const rows = useMemo(() => {
    if (!snapshot) return []
    return snapshot.subjects.map((subject) => ({
      subject,
      stats: summarize(subject, schedule, snapshot.lessons),
    })).filter(({ stats }) => stats.total > 0)
      .sort((a, b) => a.stats.percentage - b.stats.percentage || a.subject.name.localeCompare(b.subject.name))
  }, [snapshot, schedule])
  const total = rows.reduce((sum, row) => sum + row.stats.total, 0)
  const attended = rows.reduce((sum, row) => sum + row.stats.attended, 0)
  const overall = total ? attended * 100 / total : 0
  const groups = {
    danger: rows.filter(({ stats }) => stats.status === 'danger'),
    warning: rows.filter(({ stats }) => stats.status === 'warning'),
    safe: rows.filter(({ stats }) => stats.status === 'safe'),
  }
  const options = select === 'semester' ? semesters : academicYears()
  const updated = snapshot ? timeAgo(snapshot.updatedAt) : ''
  const schoolYear = profile?.year || '0'
  const semester = semesters.find((option) => option.value === profile?.semester)?.label ?? 'All Semesters'

  async function change(value: string) {
    if (!select) return
    setFilterBusy(true)
    setFilterError('')
    try { await updatePreference(select, value); setSelect(undefined) }
    catch (problem) { setFilterError(message(problem)) }
    finally { setFilterBusy(false) }
  }

  return <main>
    <header className="dashboard-header">
      <div className="spread">
        <div><h1>Hello, {profile?.name || 'Student'}!</h1><p>Track your attendance progress</p></div>
        <div className="inline">
          <Link to="/forum" className="icon-button" aria-label="Public Forum"><Icon name="chatbubbles" size={28} /></Link>
        </div>
      </div>
      <div className="inline dashboard-filters">
        <button type="button" className="chip" disabled={offline} onClick={() => { setFilterError(''); setSelect('year') }}><Icon name="calendar-outline" size={16} />{schoolYear === '0' ? 'All Years' : schoolYear}</button>
        <button type="button" className="chip" disabled={offline} onClick={() => { setFilterError(''); setSelect('semester') }}><Icon name="school-outline" size={16} />{semester}</button>
        <GetApp />
      </div>
    </header>

    <div className="dashboard-body">
      <Link className="duty-launch exam-seating-launch" to="/seats">
        <Icon name="grid-outline" size={22} />
        <div><strong>Exam Seating</strong><p>Find your exam room and estimated seat</p></div>
        <Icon name="chevron-forward" size={20} />
      </Link>
      {offline && <Notice>{snapshot ? 'Offline. Showing your saved attendance.' : 'Reconnect to load attendance.'}</Notice>}
      {!offline && reportError && <Notice error>{reportError}</Notice>}
      {!snapshot && !offline && reportError && <button type="button" className="action outline" onClick={() => void reload()}>Retry</button>}
      {!snapshot && loading && <section className="overall overall-loading" aria-busy="true"><div className="spinner" /><span className="sr-only">Loading attendance</span></section>}
      {!snapshot && !loading && <Link className="action outline" to="/ktu"><Icon name="school-outline" /> KTU Results</Link>}
      {snapshot && <>
        <section className="overall" aria-label="Overall Attendance">
          <div className="overall-title spread"><h2>Overall Attendance</h2><Icon name={statuses[attendanceStatus(overall)].icon} size={24} /></div>
          <div className="overall-body">
            <div className={'overall-score ' + attendanceStatus(overall)}><strong className="status-text">{percentage(overall)}</strong><p>{rows.length} {rows.length === 1 ? 'subject' : 'subjects'}</p><button type="button" className="updated" aria-label="Refresh attendance" disabled={loading || offline} onClick={() => void reload()}>Last updated: {updated}</button></div>
            <div className="status-counts">
              {statusKeys.map((key) => <div className={key} key={key}><strong className="status-text">{groups[key].length}</strong><span>{statuses[key].label}</span></div>)}
            </div>
          </div>
          <Link className="ktu-link" to="/ktu"><Icon name="school-outline" size={16} /> KTU Results <Icon name="chevron-forward" size={14} /></Link>
        </section>

        <div className="display-filters" aria-label="Attendance status">
          <button type="button" className="chip" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All</button>
          {statusKeys.map((key) => <button type="button" className={'chip ' + key} key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>{groups[key].length} {statuses[key].label}</button>)}
        </div>
        {rows.length === 0 && <Notice>No attendance is available for these filters.</Notice>}
        {filter !== 'all' && rows.length > 0 && groups[filter].length === 0 && <Notice>No subjects in this group.</Notice>}
        {statusKeys.filter((key) => filter === 'all' || key === filter).map((key) => groups[key].length > 0 && <section className={'subject-section ' + key} key={key}>
          <h2 className="status-text"><Icon name={statuses[key].icon} size={18} /> {statuses[key].heading}</h2>
          {groups[key].map(({ subject, stats }) => <SubjectCard key={subject.id} subject={subject} stats={stats} />)}
        </section>)}
      </>}
    </div>
    {select && <Sheet title={select === 'year' ? 'Academic Year' : 'Semester'} close={() => { if (!filterBusy) setSelect(undefined) }}>
      <div className="stack">{options.map((option) => <button type="button" key={option.value} className="action outline" disabled={filterBusy} onClick={() => void change(option.value)}>{option.label}</button>)}</div>
      {filterError && <Notice error>{filterError}</Notice>}
    </Sheet>}
  </main>
}

