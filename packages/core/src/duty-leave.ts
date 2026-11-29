import { summarize } from "./attendance";
import type { AttendanceSnapshot, Lesson } from "./attendance-types";

export type DutyLeaveHours = number[] | "full_day";

export interface DutyLeavePeriod {
  id: string;
  date: string;
  endDate?: string;
  hours: DutyLeaveHours;
}

export function dutyLeaveImpact(
  snapshot: AttendanceSnapshot,
  schedule: Lesson[],
  leaves: DutyLeavePeriod[],
) {
  const covered = new Set<string>();
  const absentBySubject = new Map<string, number>();
  for (const lesson of schedule) {
    if (lesson.final !== "absent") continue;
    const matches = leaves.filter(
      (leave) =>
        lesson.date >= leave.date &&
        lesson.date <= (leave.endDate ?? leave.date) &&
        (leave.hours === "full_day" || leave.hours.includes(lesson.hour)),
    );
    if (!matches.length) continue;
    for (const leave of matches) covered.add(leave.id);
    absentBySubject.set(
      lesson.subjectId,
      (absentBySubject.get(lesson.subjectId) ?? 0) + 1,
    );
  }
  const impacts = snapshot.subjects.flatMap((subject) => {
    const matching = absentBySubject.get(subject.id);
    if (!matching) return [];
    const { total, attended, percentage } = summarize(
      subject,
      schedule,
      snapshot.lessons,
    );
    if (!total) return [];
    return [
      {
        subject,
        current: percentage,
        projected: (Math.min(total, attended + matching) * 100) / total,
      },
    ];
  });
  return { impacts, covered };
}
