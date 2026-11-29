import {
  classesCanMiss,
  classesToAttend,
  formatDate,
  percentage,
} from "@bunkmate/core/attendance";
import type { Lesson, Mark } from "@bunkmate/core/attendance-types";
import type { IconName, Tone } from "../../../components/Ui";

export const hours = [1, 2, 3, 4, 5, 6] as const;
export const dayNames = [
  "Sun",
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
] as const;
export const monthFormatter = new Intl.DateTimeFormat("en", {
  month: "long",
  year: "numeric",
});
export const fullDateFormatter = new Intl.DateTimeFormat("en", {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
});

export function markTitle(mark?: Mark | null): string {
  return mark === "present" ? "Present" : mark === "absent" ? "Absent" : "";
}

export interface OverviewCardItem {
  label: string;
  value: string | number;
  icon: IconName;
  tone: Tone;
}

/** Builds overview metric cards including bunkable or required class counts. */
export function buildOverviewCards(stats: {
  total: number;
  attended: number;
  percentage: number;
  status: "safe" | "warning" | "danger";
}): OverviewCardItem[] {
  const canMiss = classesCanMiss(stats.total, stats.attended);
  const toAttend = classesToAttend(stats.total, stats.attended);
  const cards: OverviewCardItem[] = [
    {
      label: "Total Classes",
      value: stats.total,
      icon: "calendar-outline",
      tone: "accent",
    },
    {
      label: "Present",
      value: stats.attended,
      icon: "checkmark-circle-outline",
      tone: "safe",
    },
    {
      label: "Absent",
      value: stats.total - stats.attended,
      icon: "close-circle-outline",
      tone: "danger",
    },
    {
      label: "Percentage",
      value: percentage(stats.percentage),
      icon: "stats-chart-outline",
      tone: stats.status,
    },
  ];
  if (canMiss > 0) {
    cards.push({
      label: canMiss === 1 ? "Bunkable Class" : "Bunkable Classes",
      value: canMiss,
      icon: "bed-outline",
      tone: "accent",
    });
  }
  if (toAttend > 0) {
    cards.push({
      label: "Classes to Attend",
      value: toAttend,
      icon: "alert-circle-outline",
      tone: "danger",
    });
  }
  return cards;
}

export interface CalendarCell {
  date: Date;
  key: string;
  within: boolean;
  count: number;
  tone?: "warning" | "danger" | "safe";
  /** Per-session tone stops for the linear gradient, ordered by hour. */
  gradientTones: Array<"warning" | "danger" | "safe" | "none">;
}

/** Generates Monday-first calendar cells with conflict/absent/present states for a month. */
export function buildCalendarDays(
  month: Date,
  lessons: Lesson[],
): CalendarCell[] {
  const firstOffset = month.getDay(); // 0 = Sunday, matches native Sun-first layout
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cellCount = Math.ceil((days + firstOffset) / 7) * 7;

  return Array.from({ length: cellCount }, (_, index) => {
    const date = new Date(
      month.getFullYear(),
      month.getMonth(),
      index - firstOffset + 1,
    );
    const key = formatDate(date);
    const entries = lessons.filter((lesson) => lesson.date === key);
    const within = date.getMonth() === month.getMonth();
    const tone = entries.some((lesson) => lesson.conflict)
      ? "warning"
      : entries.some((lesson) => lesson.final === "absent")
        ? "danger"
        : entries.some((lesson) => lesson.final === "present")
          ? "safe"
          : undefined;
    const gradientTones: Array<"warning" | "danger" | "safe" | "none"> =
      entries.length === 0
        ? []
        : entries.map((lesson) =>
            lesson.conflict
              ? "warning"
              : lesson.final === "absent"
                ? "danger"
                : lesson.final === "present"
                  ? "safe"
                  : "none",
          );
    return { date, key, within, count: entries.length, tone, gradientTones };
  });
}
