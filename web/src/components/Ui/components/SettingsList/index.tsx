import type { ReactNode } from "react";
import { cx } from "../../../functions/cx";
import { toneClass, type Tone } from "../ActionButton";
import { Icon, type IconName } from "../Icon";
import styles from "./SettingsList.module.css";

/** Returns shared list-row item CSS module classes for links, buttons, and static rows. */
export function settingsItemClasses(options?: {
  tone?: Tone;
  className?: string;
}): string {
  return cx(styles.item, toneClass(options?.tone), options?.className);
}

/** Section container with uppercase icon heading for grouped settings/account lists. */
export function SettingsSection({
  title,
  icon,
  children,
}: {
  title: string;
  icon: IconName;
  children: ReactNode;
}) {
  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>
        <Icon name={icon} size={20} className={styles.sectionIcon} />
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Rounded surface card container grouping rows with hairlines. */
export function SettingsCard({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={cx(styles.card, className)}>{children}</div>;
}

/** Inner icon, title/subtitle stack, and optional trailing chevron for list rows. */
export function SettingsItemContent({
  title,
  subtitle,
  icon,
  right = true,
  brand = false,
}: {
  title: string;
  subtitle: string;
  icon: IconName;
  right?: boolean;
  brand?: boolean;
}) {
  return (
    <>
      <span className={styles.itemIcon}>
        <Icon name={icon} size={22} />
      </span>
      <span className={styles.itemText}>
        <strong className={brand ? styles.brand : undefined}>{title}</strong>
        <span>{subtitle}</span>
      </span>
      {right && (
        <span className={styles.itemEnd}>
          <Icon name="chevron-forward" size={18} />
        </span>
      )}
    </>
  );
}
