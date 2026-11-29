import type { IconName, Tone } from "../../../components/Ui";

export interface SurveySummary {
  id: number;
  name: string;
  summary?: string | null;
  start_at: string;
  end_at: string;
  time_required?: string | number | null;
  survey_type: string;
  pivot?: { end_at: string | null };
  course?: { name: string; code: string } | null;
  usersubgroup?: { name: string } | null;
}

export const filters = {
  all: "All",
  pending: "Pending",
  expired: "Expired",
} as const;
export type Filter = keyof typeof filters;
export type Status = "Completed" | "Expired" | "Upcoming" | "Active";

export const badgeConfig: Record<Status, { tone: Tone; icon: IconName }> = {
  Completed: { tone: "safe", icon: "checkmark-circle" },
  Expired: { tone: "danger", icon: "time-outline" },
  Upcoming: { tone: "warning", icon: "calendar-outline" },
  Active: { tone: "accent", icon: "play-circle" },
};

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "always" });

/** Formats an ISO timestamp relative to `now` using the largest calendar unit. */
export function relativeDate(
  date: string | null | undefined,
  now: number,
): string {
  const minutes = Math.round((Date.parse(date ?? "") - now) / 60_000);
  if (!Number.isFinite(minutes)) return "Date unavailable";
  const hours = Math.round(minutes / 60);
  const days = Math.round(hours / 24);
  if (Math.abs(days) >= 365)
    return relative.format(Math.round(days / 365), "year");
  if (Math.abs(days) >= 30)
    return relative.format(Math.round(days / 30), "month");
  if (Math.abs(hours) >= 24) return relative.format(days, "day");
  if (Math.abs(minutes) >= 60) return relative.format(hours, "hour");
  return relative.format(minutes, "minute");
}

/** Computes the lifecycle status of a survey relative to `now`. */
export function statusOf(survey: SurveySummary, now: number): Status {
  if (survey.pivot?.end_at) return "Completed";
  if (Date.parse(survey.end_at) <= now) return "Expired";
  if (Date.parse(survey.start_at) > now) return "Upcoming";
  return "Active";
}
