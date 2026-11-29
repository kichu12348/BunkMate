import { Link } from "@tanstack/react-router";
import { cx } from "../../../functions/cx";
import { Icon, type IconName } from "../Icon";
import styles from "./LaunchBanner.module.css";

/** Highlighted navigation banner card linking to secondary feature screens. */
export function LaunchBanner({
  to,
  icon,
  title,
  subtitle,
  className,
}: {
  to: "/seats" | "/duty-leave";
  icon: IconName;
  title: string;
  subtitle: string;
  className?: string;
}) {
  return (
    <Link to={to} className={cx(styles.banner, className)}>
      <Icon name={icon} size={22} className={styles.leadingIcon} />
      <div className={styles.body}>
        <strong>{title}</strong>
        <p>{subtitle}</p>
      </div>
      <Icon name="chevron-forward" size={20} />
    </Link>
  );
}
