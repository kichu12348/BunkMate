import type {
  AttendanceSnapshot,
  Lesson,
  Subject,
} from "@bunkmate/core/attendance-types";

export const shortDate = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
export const chipDate = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
});

export interface DayAbsenceReport {
  date: string;
  subjects: { subject: Subject; hours: number[] }[];
}

/** Groups absent periods by date and subject for the selected report dates. */
export function buildAbsenteeReport(
  snapshot: AttendanceSnapshot | undefined,
  schedule: Lesson[],
  dates: string[],
): DayAbsenceReport[] {
  if (!snapshot) return [];
  return dates
    .slice()
    .sort()
    .map((date) => ({
      date,
      subjects: snapshot.subjects.flatMap((subject) => {
        const hours = schedule
          .filter(
            (item) =>
              item.subjectId === subject.id &&
              item.date === date &&
              item.final === "absent",
          )
          .map((item) => item.hour)
          .sort((a, b) => a - b);
        return hours.length ? [{ subject, hours }] : [];
      }),
    }));
}
