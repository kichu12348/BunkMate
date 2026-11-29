export const shortDate = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});
export const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "long" });
export const month = new Intl.DateTimeFormat("en-GB", { month: "short" });
