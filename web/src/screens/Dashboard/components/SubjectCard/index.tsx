import { percentage } from "@bunkmate/core/attendance";
import type { Subject } from "@bunkmate/core/attendance-types";
import { Link } from "@tanstack/react-router";
import { cx } from "../../../../components/functions/cx";
import { Icon, ProgressBar, ui } from "../../../../components/Ui";
import {
  getSubjectAdvice,
  statuses,
  type SubjectSummary,
} from "../../functions/attendanceMeta";
import styles from "./SubjectCard.module.css";

/** Subject attendance summary card linking to subject details and calendar. */
export function SubjectCard({
  subject,
  stats,
}: {
  subject: Subject;
  stats: SubjectSummary;
}) {
  const advice = getSubjectAdvice(stats);

  return (
    <Link
      className={cx(styles.card, styles[stats.status])}
      to="/subjects/$subjectId"
      params={{ subjectId: subject.id }}
    >
      <div className={styles.row}>
        <div>
          <h3>{subject.name}</h3>
          <p>{subject.code}</p>
        </div>
        <span className={styles.statusBadge}>
          <Icon name={statuses[stats.status].icon} size={16} />
        </span>
      </div>
      <div className={styles.stats}>
        <div>
          <span>Attendance</span>
          <strong className={ui.statusText}>
            {percentage(stats.percentage)}
          </strong>
        </div>
        <div>
          <span>Classes</span>
          <strong>
            {stats.attended}/{stats.total}
          </strong>
        </div>
      </div>
      <div className={styles.progressRow}>
        <ProgressBar value={stats.percentage} ariaHidden />
        <span>{percentage(stats.percentage)}</span>
      </div>
      <p className={cx(styles.advice, ui.statusText)}>{advice}</p>
    </Link>
  );
}
