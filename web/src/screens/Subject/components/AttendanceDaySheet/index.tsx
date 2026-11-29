import { useState } from "react";
import { localDate } from "@bunkmate/core/attendance";
import type {
  Lesson,
  ManualMark,
  Mark,
  Subject,
} from "@bunkmate/core/attendance-types";
import { message } from "../../../../client/api";
import { useApp } from "../../../../client/app-state";
import { cx } from "../../../../components/functions/cx";
import {
  ActionButton,
  Icon,
  Notice,
  Sheet,
  TextButton,
  toneClass,
  ui,
} from "../../../../components/Ui";
import {
  fullDateFormatter,
  hours,
  markTitle,
} from "../../functions/subjectHelpers";
import styles from "./AttendanceDaySheet.module.css";

/** Bottom sheet displaying period-by-period attendance for a selected date with manual edit actions. */
export function AttendanceDaySheet({
  date,
  subject,
  lessons,
  close,
}: {
  date: string;
  subject: Subject;
  lessons: Lesson[];
  close: () => void;
}) {
  const { saveMark, removeMark } = useApp();
  const [hour, setHour] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selected = lessons.find((lesson) => lesson.hour === hour);

  async function change(value?: Mark, choose?: "mine" | "teacher") {
    if (!hour) return;
    setBusy(true);
    setError("");
    try {
      const slot = { subjectId: subject.id, date, hour };
      if (value) {
        const mark: ManualMark = { ...slot, value };
        if (choose && selected?.teacher)
          mark.resolution = { choice: choose, teacherValue: selected.teacher };
        await saveMark(mark);
      } else {
        await removeMark(slot);
      }
    } catch (problem) {
      setError(message(problem));
    } finally {
      setBusy(false);
    }
  }

  const present = lessons.filter((lesson) => lesson.final === "present").length;
  const absent = lessons.filter((lesson) => lesson.final === "absent").length;

  return (
    <Sheet
      title={hour ? `Attendance · Hour ${hour}` : "Attendance Details"}
      close={() => {
        if (!busy) close();
      }}
    >
      <p className={ui.muted}>{fullDateFormatter.format(localDate(date))}</p>
      {hour === undefined ? (
        <>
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
                <button
                  type="button"
                  className={toneClass(tone)}
                  key={item}
                  aria-label={`Hour ${item}, ${lesson?.conflict ? "Conflict" : markTitle(lesson?.final)}`}
                  onClick={() => {
                    setHour(item);
                    setError("");
                  }}
                >
                  <strong>{item}</strong>
                  <span>
                    {lesson?.conflict ? "Conflict" : markTitle(lesson?.final)}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <>
          <p className={ui.muted}>
            Professor {markTitle(selected?.teacher)} · My record{" "}
            {markTitle(selected?.marked)}
          </p>
          <div className={cx(ui.stack, styles.formActions)}>
            {selected?.conflict && selected.marked && (
              <>
                <ActionButton
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void change(selected.marked ?? undefined, "teacher")
                  }
                >
                  Use professor’s record
                </ActionButton>
                <ActionButton
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void change(selected.marked ?? undefined, "mine")
                  }
                >
                  Keep my record
                </ActionButton>
              </>
            )}
            <ActionButton
              type="button"
              tone="safe"
              disabled={busy}
              onClick={() => void change("present")}
            >
              Mark Present
            </ActionButton>
            <ActionButton
              type="button"
              tone="danger"
              disabled={busy}
              onClick={() => void change("absent")}
            >
              Mark Absent
            </ActionButton>
            {selected?.marked && (
              <TextButton
                tone="danger"
                disabled={busy}
                onClick={() => void change()}
              >
                Delete my record
              </TextButton>
            )}
            <TextButton
              disabled={busy}
              onClick={() => {
                setHour(undefined);
                setError("");
              }}
            >
              Back to hours
            </TextButton>
          </div>
        </>
      )}
      {error && <Notice error>{error}</Notice>}
    </Sheet>
  );
}
