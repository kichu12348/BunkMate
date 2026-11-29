/** Normalizes a username, email, or 10-digit Indian mobile number for account lookup. */
export function normalizeLookupIdentifier(raw: string): string {
  const trimmed = raw.trim();
  if (/^\+?\d+$/.test(trimmed)) {
    if (trimmed.replace(/^\+/, "").length < 10) {
      throw new Error("Enter a valid phone number of at least 10 digits.");
    }
    return `91${trimmed.slice(-10)}`;
  }
  return trimmed;
}
