import type { ButtonHTMLAttributes } from "react";
import { cx } from "../../../functions/cx";
import { toneClass, type Tone } from "../ActionButton";
import styles from "./TextButton.module.css";

/** Returns shared text-button CSS module classes for links and buttons. */
export function textButtonClasses(options?: {
  tone?: Tone;
  className?: string;
}): string {
  return cx(styles.textButton, toneClass(options?.tone), options?.className);
}

export interface TextButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: Tone;
}

/** Low-emphasis inline text button with a 44px minimum touch target. */
export function TextButton({
  tone,
  className,
  type = "button",
  ...props
}: TextButtonProps) {
  return (
    <button
      type={type}
      className={textButtonClasses({ tone, className })}
      {...props}
    />
  );
}
