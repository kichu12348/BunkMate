import {
  classesCanMiss,
  classesToAttend,
  summarize,
} from "@bunkmate/core/attendance";
import type {
  AttendanceSnapshot,
  Lesson,
  Status,
  Subject,
} from "@bunkmate/core/attendance-types";
import type { IconName } from "../../../components/Ui";

export const statuses = {
  danger: {
    icon: "alert-circle",
    heading: "Critical Attention Required",
    label: "Critical",
  },
  warning: { icon: "warning", heading: "Needs Attention", label: "Warning" },
  safe: { icon: "checkmark-circle", heading: "Good Standing", label: "Safe" },
} satisfies Record<Status, { icon: IconName; heading: string; label: string }>;

export const statusKeys: Status[] = ["danger", "warning", "safe"];

export type SubjectSummary = ReturnType<typeof summarize>;
export interface SubjectRow {
  subject: Subject;
  stats: SubjectSummary;
}

/** Summarizes and sorts active subjects by ascending attendance percentage then name. */
export function buildSubjectRows(
  snapshot: AttendanceSnapshot | undefined,
  schedule: Lesson[],
): SubjectRow[] {
  if (!snapshot) return [];
  return snapshot.subjects
    .map((subject) => ({
      subject,
      stats: summarize(subject, schedule, snapshot.lessons),
    }))
    .filter(({ stats }) => stats.total > 0)
    .sort(
      (a, b) =>
        a.stats.percentage - b.stats.percentage ||
        a.subject.name.localeCompare(b.subject.name),
    );
}

/** Formats actionable attendance advice for a single subject summary. */
export function getSubjectAdvice(stats: SubjectSummary): string {
  const canMiss = classesCanMiss(stats.total, stats.attended);
  const toAttend = classesToAttend(stats.total, stats.attended);
  let advice = "Close to minimum requirement";
  if (stats.status === "danger") {
    advice = `Must attend ${toAttend}${toAttend === 1 ? " class" : " classes"} to reach 75%`;
  } else if (stats.status === "safe") {
    advice = canMiss
      ? `Can miss ${canMiss} more ${canMiss === 1 ? "class" : "classes"}`
      : "No classes to spare";
  }
  if (stats.conflicts) {
    advice += ` • ${stats.conflicts}${stats.conflicts === 1 ? " conflict" : " conflicts"}`;
  } else if (stats.manual) {
    advice += ` • ${stats.manual} self-marked`;
  }
  return advice;
}
