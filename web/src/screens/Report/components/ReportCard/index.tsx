import type { Subject } from "@bunkmate/core/attendance-types";
import { Icon } from "../../../../components/Ui";
import styles from "./ReportCard.module.css";

/** Subject absentee card listing missed period hour numbers for a date. */
export function ReportCard({
  subject,
  hours,
}: {
  subject: Subject;
  hours: number[];
}) {
  return (
    <article className={styles.card}>
      <h3>{subject.name}</h3>
      <p>{subject.code}</p>
      <div className={styles.missed}>
        <Icon name="time-outline" size={16} />
        Missed period{hours.length > 1 ? "s" : ""}
      </div>
      <ul className={styles.hours}>
        {hours.map((hour) => (
          <li key={hour}>{hour}</li>
        ))}
      </ul>
    </article>
  );
}
