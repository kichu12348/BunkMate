import type { ReactNode } from "react";
import { cx } from "../../../functions/cx";
import { Icon } from "../Icon";
import styles from "./Notice.module.css";

/** Status or error banner for inline feedback. */
export function Notice({
  children,
  error = false,
  className,
}: {
  children: ReactNode;
  error?: boolean;
  className?: string;
}) {
  return (
    <p
      className={cx(styles.notice, error && styles.error, className)}
      role={error ? "alert" : "status"}
    >
      <Icon
        name={error ? "alert-circle-outline" : "information-circle-outline"}
        size={16}
        className={error ? styles.errorIcon : undefined}
      />{" "}
      {children}
    </p>
  );
}
