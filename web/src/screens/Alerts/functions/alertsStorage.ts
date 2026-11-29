export interface AlertItem {
  id: string;
  type: string;
  created_at: string;
  data?: unknown;
  read_at: string | null;
}

/** Reads cached read-notification IDs from localStorage for the active account. */
export function readAlertIds(storageKey: string): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Persists read-notification IDs to localStorage without throwing on storage quota limits. */
export function saveReadAlertIds(storageKey: string, ids: string[]): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(ids));
  } catch {
    // Ignore storage quota errors in private browsing modes.
  }
}

/** Extracts the readable trailing class name from a Laravel notification type string. */
export function formatAlertName(type: string): string | undefined {
  return type.split("\\").at(-1);
}
