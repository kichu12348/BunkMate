import { localDate } from "@bunkmate/core/attendance";
import type { Lesson, Subject } from "@bunkmate/core/attendance-types";
import { cx } from "../../../../components/functions/cx";
import { Icon, Sheet, toneClass, ui } from "../../../../components/Ui";
import {
  fullDateFormatter,
  hours,
  markTitle,
} from "../../functions/subjectHelpers";
import styles from "./AttendanceDaySheet.module.css";

/** Centered modal displaying period-by-period attendance for a selected date. */
export function AttendanceDaySheet({
  date,
  subject: _subject,
  lessons,
  close,
}: {
  date: string;
  subject: Subject;
  lessons: Lesson[];
  close: () => void;
}) {
  const present = lessons.filter((lesson) => lesson.final === "present").length;
  const absent = lessons.filter((lesson) => lesson.final === "absent").length;

  return (
    <Sheet title="Attendance Details" placement="center" close={close}>
      <p className={ui.muted}>{fullDateFormatter.format(localDate(date))}</p>
      <div className={styles.dayCounts}>
        <span className={toneClass("safe")}>
          <Icon name="checkmark-circle-outline" /> {present} Present
        </span>
        <span className={toneClass("danger")}>
          <Icon name="close-circle-outline" /> {absent} Absent
        </span>
      </div>
      <div className={styles.hours}>
        {hours.map((item) => {
          const lesson = lessons.find((row) => row.hour === item);
          const tone = lesson?.conflict
            ? "warning"
            : lesson?.final === "present"
              ? "safe"
              : lesson?.final === "absent"
                ? "danger"
                : undefined;
          return (
            <div
              key={item}
              className={cx(styles.hourTile, toneClass(tone))}
              aria-label={`Hour ${item}, ${lesson?.conflict ? "Conflict" : markTitle(lesson?.final)}`}
            >
              <strong>Hour {item}</strong>
              <span>
                {lesson?.conflict ? "Conflict" : markTitle(lesson?.final)}
              </span>
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}
