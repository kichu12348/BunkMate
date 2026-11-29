import type { ReactNode } from "react";
import { cx } from "../../../functions/cx";
import { toneClass, type Tone } from "../ActionButton";
import { Icon, type IconName } from "../Icon";
import styles from "./Badge.module.css";

/** Compact tinted status/count badge. */
export function Badge({
  children,
  tone = "accent",
  icon,
  iconSize = 14,
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  icon?: IconName;
  iconSize?: number;
  className?: string;
}) {
  return (
    <span className={cx(styles.badge, toneClass(tone), className)}>
      {icon && <Icon name={icon} size={iconSize} />}
      {children}
    </span>
  );
}
