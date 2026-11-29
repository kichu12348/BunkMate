import { cx } from "../../../functions/cx";
import { toneClass, type Tone } from "../ActionButton";
import { Icon, type IconName } from "../Icon";
import styles from "./DetailIcon.module.css";

/** Circular tinted icon container for stat and location cards. */
export function DetailIcon({
  icon,
  tone,
  size = 20,
  className,
}: {
  icon: IconName;
  tone?: Tone;
  size?: number;
  className?: string;
}) {
  return (
    <span className={cx(styles.detailIcon, toneClass(tone), className)}>
      <Icon name={icon} size={size} />
    </span>
  );
}
