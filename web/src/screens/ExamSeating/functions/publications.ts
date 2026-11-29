import type { ExamPublication } from "../../../domain/exam-seating";

export const dateLabel = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** Combines recently published notices with server results, preferring newer local publications. */
export function mergePublications(
  recent: ExamPublication[],
  fetched: ExamPublication[] = [],
): ExamPublication[] {
  return [
    ...recent,
    ...fetched.filter(
      (notice) =>
        !recent.some(
          (item) =>
            item.date === notice.date && item.session === notice.session,
        ),
    ),
  ].sort((a, b) => b.date.localeCompare(a.date));
}

/** Picks the active date, defaulting to the nearest upcoming exam date in Asia/Kolkata time. */
export function pickDefaultExamDate(
  dates: string[],
  selectedDate: string,
): string {
  if (dates.includes(selectedDate)) return selectedDate;
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return dates.filter((value) => value >= today).at(-1) ?? dates[0] ?? "";
}
