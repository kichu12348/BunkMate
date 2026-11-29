import { timeAgo } from "@bunkmate/core/attendance";
import { Link } from "@tanstack/react-router";
import { cx } from "../../../../components/functions/cx";
import { Badge, Icon, toneClass } from "../../../../components/Ui";
import {
  activityStyle,
  truncateAssignmentName,
  type Assignment,
} from "../../functions/assignments";
import styles from "./AssignmentCard.module.css";

/** Card link for an assignment, quiz, exam, or project item. */
export function AssignmentCard({
  assignment,
  subjectId,
}: {
  assignment: Assignment;
  subjectId: string;
}) {
  const style = activityStyle[assignment.activity_type.toLowerCase()] ?? {
    icon: "clipboard",
    tone: "accent",
  };

  return (
    <Link
      className={styles.card}
      to="/assignment/$assignmentId"
      params={{ assignmentId: String(assignment.id) }}
      search={{ subject: subjectId, name: assignment.name }}
    >
      <div className={styles.titleRow}>
        <span className={cx(styles.typeIcon, toneClass(style.tone))}>
          <Icon name={style.icon} size={16} />
        </span>
        <h2 title={assignment.name}>
          {truncateAssignmentName(assignment.name)}
        </h2>
        <Badge tone={style.tone}>{assignment.activity_type}</Badge>
      </div>
      <p className={styles.meta}>
        <Icon name="time-outline" size={14} />
        Posted {timeAgo(assignment.created_at)}
      </p>
    </Link>
  );
}
