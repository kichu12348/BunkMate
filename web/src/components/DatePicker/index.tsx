import { useState } from "react";
import { formatDate, localDate } from "@bunkmate/core/attendance";
import { cx } from "../functions/cx";
import { Icon, IconButton, Sheet, ui } from "../Ui";
import {
  buildMonthGrid,
  fullDateFormatter,
  monthsFormatter,
  weekdays,
} from "./functions/calendar";
import styles from "./DatePicker.module.css";

/** Centered modal calendar grid supporting single or multi-date selection. */
export function DatePicker({
  selected,
  onSelect,
  close,
  limitToCurrentMonth = false,
}: {
  selected: string[];
  onSelect: (date: string) => void;
  close: () => void;
  limitToCurrentMonth?: boolean;
}) {
  const [month, setMonth] = useState(() =>
    selected.length ? localDate(selected[selected.length - 1]) : new Date(),
  );
  const year = month.getFullYear();
  const number = month.getMonth();
  const start = new Date(year, number, 1);
  const { daysInMonth, cells } = buildMonthGrid(year, number);
  const today = formatDate(new Date());

  return (
    <Sheet title="Select dates" close={close} placement="center" hideHeader>
      <div className={cx(styles.header, ui.spread)}>
        <IconButton
          aria-label="Previous month"
          onClick={() => setMonth(new Date(year, number - 1, 1))}
        >
          <Icon name="chevron-back" size={24} />
        </IconButton>
        <strong aria-live="polite">{monthsFormatter.format(month)}</strong>
        <IconButton
          aria-label="Next month"
          disabled={
            limitToCurrentMonth &&
            formatDate(start).slice(0, 7) >= today.slice(0, 7)
          }
          onClick={() => setMonth(new Date(year, number + 1, 1))}
        >
          <Icon name="chevron-forward" size={24} />
        </IconButton>
      </div>
      <div className={styles.grid} aria-label={monthsFormatter.format(month)}>
        {weekdays.map((day) => (
          <span className={styles.weekday} aria-label={day} key={day}>
            {day[0]}
          </span>
        ))}
        {cells.map((day) => {
          if (day < 1 || day > daysInMonth)
            return <span aria-hidden="true" key={day} />;
          const date = new Date(year, number, day);
          const key = formatDate(date);
          return (
            <button
              type="button"
              key={key}
              className={cx(styles.cell, key === today && styles.today)}
              aria-label={fullDateFormatter.format(date)}
              aria-pressed={selected.includes(key)}
              onClick={() => onSelect(key)}
            >
              {day}
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}
