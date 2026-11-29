import { useState } from 'react'
import { formatDate, localDate } from '@bunkmate/core/attendance'
import { Icon, Sheet } from './ui'

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const months = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' })
const fullDate = new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'long' })
const monthLong = new Intl.DateTimeFormat('en-GB', { month: 'long' })

export function longDate(date: string) {
  const day = localDate(date)
  const number = day.getDate()
  const digit = number % 10
  const suffix = (number >= 11 && number <= 13) || digit > 3 ? 'th' : ['th', 'st', 'nd', 'rd'][digit]
  return weekday.format(day) + ', ' + number + suffix + ' ' + monthLong.format(day) + ' ' + day.getFullYear()
}

export function DatePicker({ selected, onSelect, close, limitToCurrentMonth = false }: {
  selected: string[]; onSelect: (date: string) => void; close: () => void; limitToCurrentMonth?: boolean
}) {
  const [month, setMonth] = useState(() => selected.length ? localDate(selected[selected.length - 1]) : new Date())
  const year = month.getFullYear()
  const number = month.getMonth()
  const start = new Date(year, number, 1)
  const days = new Date(year, number + 1, 0).getDate()
  const cells = Array.from({ length: Math.ceil((start.getDay() + days) / 7) * 7 }, (_, index) => index - start.getDay() + 1)
  const today = formatDate(new Date())

  return <Sheet title="Select dates" close={close} placement="center" hideHeader>
    <div className="date-picker-header spread">
      <button type="button" className="icon-button" aria-label="Previous month" onClick={() => setMonth(new Date(year, number - 1, 1))}><Icon name="chevron-back" size={24} /></button>
      <strong aria-live="polite">{months.format(month)}</strong>
      <button type="button" className="icon-button" aria-label="Next month" disabled={limitToCurrentMonth && formatDate(start).slice(0, 7) >= today.slice(0, 7)} onClick={() => setMonth(new Date(year, number + 1, 1))}><Icon name="chevron-forward" size={24} /></button>
    </div>
    <div className="date-picker-grid" aria-label={months.format(month)}>
      {weekdays.map((day) => <span className="weekday" aria-label={day} key={day}>{day[0]}</span>)}
      {cells.map((day) => {
        if (day < 1 || day > days) return <span aria-hidden="true" key={day} />
        const date = new Date(year, number, day)
        const key = formatDate(date)
        return <button type="button" key={key} className={'date-picker-cell' + (key === today ? ' today' : '')}
          aria-label={fullDate.format(date)} aria-pressed={selected.includes(key)} onClick={() => onSelect(key)}>{day}</button>
      })}
    </div>
  </Sheet>
}
