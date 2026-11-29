import { localDate } from "@bunkmate/core/attendance";

const weekdayFormatter = new Intl.DateTimeFormat("en-GB", { weekday: "long" });
const monthLongFormatter = new Intl.DateTimeFormat("en-GB", { month: "long" });

/** Formats an ISO date string (YYYY-MM-DD) as `Weekday, Dth Month YYYY`. */
export function longDate(date: string): string {
  const day = localDate(date);
  const number = day.getDate();
  const digit = number % 10;
  const suffix =
    (number >= 11 && number <= 13) || digit > 3
      ? "th"
      : ["th", "st", "nd", "rd"][digit];
  return `${weekdayFormatter.format(day)}, ${number}${suffix} ${monthLongFormatter.format(day)} ${day.getFullYear()}`;
}
