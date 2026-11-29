import { Link } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { localDate } from '@bunkmate/core/attendance'
import { useApp } from '../client/app-state'
import { DatePicker, longDate } from './date-picker'
import { Icon, Notice } from './ui'

const shortDate = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })
const chipDate = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short' })

export function Report() {
  const { snapshot, schedule, loading, reportError, reportDates: dates, setReportDates: setDates } = useApp()
  const [calendar, setCalendar] = useState(false)
  const reports = useMemo(() => {
    if (!snapshot) return []
    return dates.slice().sort().map((date) => ({
      date,
      subjects: snapshot.subjects.flatMap((subject) => {
        const hours = schedule.filter((item) => item.subjectId === subject.id && item.date === date && item.final === 'absent')
          .map((item) => item.hour).sort((a, b) => a - b)
        return hours.length ? [{ subject, hours }] : []
      }),
    }))
  }, [dates, schedule, snapshot])

  function select(date: string) {
    setDates(dates.includes(date) ? dates.length > 1 ? dates.filter((item) => item !== date) : dates : [...dates, date])
  }

  return <main className="report-page">
    <header className="report-header"><h1>Absentee Report</h1></header>
    <Link to="/duty-leave" className="duty-launch no-print">
      <Icon name="document-attach-outline" size={22} />
      <div><strong>Duty Leaves</strong><p>Manage your duty leave requests</p></div>
      <Icon name="chevron-forward" size={20} />
    </Link>
    <div className="report-date-selector no-print">
      <p>Showing report for:</p>
      <button type="button" className="action outline" onClick={() => setCalendar(true)}>
        <Icon name="calendar-outline" /><span>{dates.length === 1 ? shortDate.format(localDate(dates[0])) : dates.length + ' dates selected'}</span>
        <Icon name="chevron-down" size={16} />
      </button>
      <div className="report-date-chips">{dates.slice().sort().map((date) => <span key={date} className="report-date-chip">
        {chipDate.format(localDate(date))}
        <button type="button" aria-label={'Remove ' + chipDate.format(localDate(date))} onClick={() => setDates(dates.filter((item) => item !== date))}>
          <Icon name="close-circle" size={16} />
        </button>
      </span>)}</div>
    </div>
    <div className="report-dates">
      {reportError && !snapshot && <Notice error>{reportError}</Notice>}
      {loading && !snapshot && <div className="spinner" role="status" aria-label="Loading attendance" />}
      {!reports.length && !loading && <div className="report-empty">
        <span><Icon name="checkmark-circle-outline" size={64} /></span><h2>All Clear!</h2>
        <p>No absences recorded for the selected dates.</p>
      </div>}
      {reports.map(({ date, subjects }) => <section className="report-date" key={date}>
        <h2 className="date-section-title">{longDate(date)}</h2>
        {subjects.length ? subjects.map(({ subject, hours }) => <article className="report-card" key={subject.id}>
          <h3>{subject.name}</h3><p>{subject.code}</p>
          <div className="report-missed"><Icon name="time-outline" size={16} />Missed period{hours.length > 1 ? 's' : ''}</div>
          <ul className="report-hours">{hours.map((hour) => <li key={hour}>{hour}</li>)}</ul>
        </article>) : <div className="report-date-empty"><Icon name="checkmark-circle-outline" size={28} />No absences on this date</div>}
      </section>)}
    </div>
    {!!reports.length && <button type="button" className="report-pdf no-print" aria-label="Print or save report as PDF" onClick={() => window.print()}>
      <Icon name="document-text-outline" size={24} />
    </button>}
    {calendar && <DatePicker selected={dates} onSelect={select} close={() => setCalendar(false)} limitToCurrentMonth />}
  </main>
}

