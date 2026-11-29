import type { CSSProperties } from "react";
import { cx } from "../../../functions/cx";
import { toneClass, type Tone } from "../ActionButton";
import styles from "./ProgressBar.module.css";

/** Linear percentage progress bar inheriting `--tone` or accepting an explicit tone and height. */
export function ProgressBar({
  value,
  tone,
  height,
  label,
  ariaHidden,
  className,
}: {
  value: number;
  tone?: Tone;
  height?: number;
  label?: string;
  ariaHidden?: boolean;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  const trackStyle = height
    ? ({ "--track-height": `${height}px` } as CSSProperties)
    : undefined;

  return (
    <div
      className={cx(styles.track, toneClass(tone), className)}
      style={trackStyle}
      role={ariaHidden ? undefined : "progressbar"}
      aria-hidden={ariaHidden}
      aria-label={label}
      aria-valuenow={ariaHidden ? undefined : clamped}
    >
      <span className={styles.fill} style={{ width: `${clamped}%` }} />
    </div>
  );
}
