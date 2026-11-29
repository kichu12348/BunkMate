import { attendanceStatus, percentage } from "@bunkmate/core/attendance";
import { Link } from "@tanstack/react-router";
import { cx } from "../../../../components/functions/cx";
import { Icon, toneClass, ui } from "../../../../components/Ui";
import {
  statuses,
  statusKeys,
  type SubjectRow,
} from "../../functions/attendanceMeta";
import styles from "./OverallCard.module.css";

/** Aggregate attendance summary card with status breakdown counts and KTU shortcut. */
export function OverallCard({
  overall,
  subjectCount,
  updated,
  groups,
  loading,
  offline,
  onReload,
}: {
  overall: number;
  subjectCount: number;
  updated: string;
  groups: Record<"danger" | "warning" | "safe", SubjectRow[]>;
  loading: boolean;
  offline: boolean;
  onReload: () => void;
}) {
  const overallStatus = attendanceStatus(overall);

  return (
    <section className={styles.card} aria-label="Overall Attendance">
      <div className={cx(styles.title, ui.spread)}>
        <h2>Overall Attendance</h2>
        <Icon
          name={statuses[overallStatus].icon}
          size={24}
          className={styles.titleIcon}
        />
      </div>
      <div className={styles.body}>
        <div className={cx(styles.score, toneClass(overallStatus))}>
          <strong className={ui.statusText}>{percentage(overall)}</strong>
          <p>
            {subjectCount} {subjectCount === 1 ? "subject" : "subjects"}
          </p>
          <button
            type="button"
            className={styles.updated}
            aria-label="Refresh attendance"
            disabled={loading || offline}
            onClick={onReload}
          >
            Last updated: {updated}
          </button>
        </div>
        <div className={styles.statusCounts}>
          {statusKeys.map((key) => (
            <div className={toneClass(key)} key={key}>
              <strong className={ui.statusText}>{groups[key].length}</strong>
              <span>{statuses[key].label}</span>
            </div>
          ))}
        </div>
      </div>
      <Link className={styles.ktuLink} to="/ktu">
        <Icon name="school-outline" size={16} /> KTU Results{" "}
        <Icon name="chevron-forward" size={14} className={styles.ktuChevron} />
      </Link>
    </section>
  );
}
