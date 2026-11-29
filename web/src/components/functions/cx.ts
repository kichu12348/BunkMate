/** Joins conditional CSS class names into a single space-delimited string. */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}
