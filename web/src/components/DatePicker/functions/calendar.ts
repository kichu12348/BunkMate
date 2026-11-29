export const weekdays = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export const monthsFormatter = new Intl.DateTimeFormat("en", {
  month: "long",
  year: "numeric",
});
export const fullDateFormatter = new Intl.DateTimeFormat("en", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** Computes 1-based day cells (with out-of-month offsets) for a calendar month grid. */
export function buildMonthGrid(
  year: number,
  month: number,
): { daysInMonth: number; cells: number[] } {
  const start = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totalCells = Math.ceil((start.getDay() + daysInMonth) / 7) * 7;
  const cells = Array.from(
    { length: totalCells },
    (_, index) => index - start.getDay() + 1,
  );
  return { daysInMonth, cells };
}
