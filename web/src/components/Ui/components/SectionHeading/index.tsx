import type { ReactNode } from "react";
import { cx } from "../../../functions/cx";
import styles from "./SectionHeading.module.css";

/** Dot-prefixed section subheading used in report and duty leave lists. */
export function SectionHeading({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <h2 className={cx(styles.heading, className)}>{children}</h2>;
}
