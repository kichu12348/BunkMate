/** Maps a tone name to the matching CSS custom property. */
const TONE_VAR: Record<"safe" | "danger" | "warning" | "none", string> = {
  safe: "var(--success)",
  danger: "var(--error)",
  warning: "var(--warning)",
  none: "var(--border)",
};

/**
 * Builds a CSS linear-gradient string from an array of per-session tone stops,
 * mirroring the LinearGradient used in the native AttendanceCell.
 */
export function buildCellGradient(
  gradientTones: Array<"safe" | "danger" | "warning" | "none">,
  opacity = 0.45,
): string {
  if (gradientTones.length === 0) {
    return `color-mix(in srgb, var(--border) ${opacity * 100}%, var(--surface))`;
  }
  if (gradientTones.length === 1) {
    return `color-mix(in srgb, ${TONE_VAR[gradientTones[0]]} ${opacity * 100}%, var(--surface))`;
  }
  // Sort: safe → warning → danger → none  (greens first, reds last)
  const ORDER: Record<"safe" | "danger" | "warning" | "none", number> = {
    safe: 0,
    warning: 1,
    danger: 2,
    none: 3,
  };
  const sorted = [...gradientTones].sort((a, b) => ORDER[a] - ORDER[b]);

  // One color stop per session centre point — browser interpolates between them
  const stops = sorted.map((tone, i) => {
    const color = `color-mix(in srgb, ${TONE_VAR[tone]} ${opacity * 100}%, var(--surface))`;
    const pct = sorted.length === 1 ? 50 : (i / (sorted.length - 1)) * 100;
    return `${color} ${pct.toFixed(1)}%`;
  });
  return `linear-gradient(to right, ${stops.join(", ")})`;
}
