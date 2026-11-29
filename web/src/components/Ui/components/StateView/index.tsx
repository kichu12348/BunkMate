import type { ReactNode } from "react";
import { cx } from "../../../functions/cx";
import ui from "../../Ui.module.css";
import { ActionButton, toneClass, type Tone } from "../ActionButton";
import { Icon, type IconName } from "../Icon";
import { Spinner } from "../Spinner";
import styles from "./StateView.module.css";

/** Centered loading, empty, or error state container with optional retry action. */
export function StateView({
  icon,
  iconSize = 56,
  tone,
  title,
  description,
  loading = false,
  role,
  actionLabel,
  onAction,
  className,
  children,
}: {
  icon?: IconName;
  iconSize?: number;
  tone?: Tone;
  title?: string;
  description?: string;
  loading?: boolean;
  role?: "alert" | "status";
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <section className={cx(styles.state, className)} role={role}>
      {loading && <Spinner className={styles.spinner} />}
      {icon && (
        <span className={tone ? cx(ui.statusText, toneClass(tone)) : ui.muted}>
          <Icon name={icon} size={iconSize} />
        </span>
      )}
      {title && <h2>{title}</h2>}
      {description && <p className={ui.muted}>{description}</p>}
      {actionLabel && onAction && (
        <ActionButton
          type="button"
          className={styles.action}
          onClick={onAction}
        >
          {actionLabel}
        </ActionButton>
      )}
      {children}
    </section>
  );
}
