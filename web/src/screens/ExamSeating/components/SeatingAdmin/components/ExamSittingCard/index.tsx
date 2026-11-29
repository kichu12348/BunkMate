import {
  examSessions,
  type ExamSession,
} from "../../../../../../domain/exam-seating";
import { cx } from "../../../../../../components/functions/cx";
import { ui } from "../../../../../../components/Ui";
import styles from "./ExamSittingCard.module.css";

/** Exam date, session, start time, and title metadata fieldset card. */
export function ExamSittingCard({
  date,
  session,
  startsAt,
  title,
  onDateChange,
  onSessionChange,
  onStartsAtChange,
  onTitleChange,
}: {
  date: string;
  session: ExamSession | "";
  startsAt: string;
  title: string;
  onDateChange: (value: string) => void;
  onSessionChange: (value: ExamSession | "") => void;
  onStartsAtChange: (value: string) => void;
  onTitleChange: (value: string) => void;
}) {
  return (
    <section className={cx(ui.surface, ui.stack)}>
      <h2>Exam sitting</h2>
      <div className={styles.fields}>
        <label>
          Exam date
          <input
            type="date"
            value={date}
            required
            onChange={(event) => onDateChange(event.target.value)}
          />
        </label>
        <label>
          Session
          <select
            aria-label="Session"
            value={session}
            required
            onChange={(event) =>
              onSessionChange(event.target.value as ExamSession | "")
            }
          >
            <option value="">Choose a session</option>
            {Object.entries(examSessions).map(([value, label]) => (
              <option value={value} key={value}>
                {label} ({value})
              </option>
            ))}
          </select>
        </label>
        <label>
          Start time
          <input
            type="time"
            value={startsAt}
            onChange={(event) => onStartsAtChange(event.target.value)}
          />
        </label>
        <label>
          Exam title
          <input
            value={title}
            maxLength={140}
            placeholder="Optional"
            onChange={(event) => onTitleChange(event.target.value)}
          />
        </label>
      </div>
    </section>
  );
}
