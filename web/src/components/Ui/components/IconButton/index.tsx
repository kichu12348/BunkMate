import type { ButtonHTMLAttributes } from "react";
import { cx } from "../../../functions/cx";
import styles from "./IconButton.module.css";

/** Returns shared icon-button CSS module classes for links and buttons. */
export function iconButtonClasses(className?: string): string {
  return cx(styles.iconButton, className);
}

/** Accessible 44x44 minimum touch-target icon button. */
export function IconButton({
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type={type} className={iconButtonClasses(className)} {...props} />
  );
}
