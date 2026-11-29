import { useState } from "react";
import { localDate } from "@bunkmate/core/attendance";
import type { Lesson, Subject } from "@bunkmate/core/attendance-types";
import { cx } from "../../../../components/functions/cx";
import { Icon, IconButton, ui } from "../../../../components/Ui";
import {
  buildCalendarDays,
  dayNames,
  fullDateFormatter,
  monthFormatter,
} from "../../functions/subjectHelpers";
import { AttendanceDaySheet } from "../AttendanceDaySheet";
import styles from "./AttendanceCalendar.module.css";
import { buildCellGradient } from "./functions/buildCellGradient";

/** Monthly attendance pattern calendar with day detail modal trigger. */
export function AttendanceCalendar({
  subject,
  lessons,
  blockClassName,
}: {
  subject: Subject;
  lessons: Lesson[];
  blockClassName?: string;
}) {
  const [month, setMonth] = useState(() => {
    const latest = lessons.reduce(
      (value, lesson) => (lesson.date > value ? lesson.date : value),
      "",
    );
    const reference = latest ? localDate(latest) : new Date();
    return new Date(reference.getFullYear(), reference.getMonth(), 1);
  });
  const [day, setDay] = useState<string>();
  const now = new Date();
  const cells = buildCalendarDays(month, lessons);

  function changeMonth(step: number) {
    setMonth((date) => new Date(date.getFullYear(), date.getMonth() + step, 1));
  }

  return (
    <>
      <section className={blockClassName}>
        <h2>Attendance History</h2>
        <p className={ui.muted} style={{ marginBottom: "0.8rem" }}>
          Your attendance pattern for {monthFormatter.format(month)}
        </p>
        <div className={styles.calendar}>
          <div className={cx(ui.spread, styles.monthBar)}>
            <IconButton
              aria-label="Previous month"
              onClick={() => changeMonth(-1)}
            >
              <Icon name="chevron-back" />
            </IconButton>
            <strong>{monthFormatter.format(month)}</strong>
            <IconButton
              aria-label="Next month"
              disabled={
                month.getFullYear() === now.getFullYear() &&
                month.getMonth() === now.getMonth()
              }
              onClick={() => changeMonth(1)}
            >
              <Icon name="chevron-forward" />
            </IconButton>
          </div>
          <div className={styles.grid}>
            {dayNames.map((name, index) => (
              <span className={styles.weekday} key={index}>
                {name}
              </span>
            ))}
            {cells.map(({ date, key, within, count, gradientTones }) => (
              <button
                type="button"
                className={cx(styles.dayCell, !within && styles.adjacent)}
                style={{ background: buildCellGradient(gradientTones) }}
                key={key}
                disabled={!within || date.getDay() === 0 || date > now}
                aria-label={fullDateFormatter.format(date)}
                onClick={() => setDay(key)}
              >
                <strong>{date.getDate()}</strong>
                {count > 0 && <small>{count}</small>}
              </button>
            ))}
          </div>
        </div>
      </section>
      {day && (
        <AttendanceDaySheet
          key={day}
          date={day}
          subject={subject}
          lessons={lessons.filter((lesson) => lesson.date === day)}
          close={() => setDay(undefined)}
        />
      )}
    </>
  );
}
