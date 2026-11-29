import { cx } from "../../../functions/cx";
import styles from "./Spinner.module.css";

/** Centered loading spinner indicator. */
export function Spinner({
  label,
  asStatus = false,
  className,
}: {
  label?: string;
  asStatus?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cx(styles.spinner, className)}
      role={asStatus ? "status" : undefined}
      aria-label={label}
    />
  );
}
