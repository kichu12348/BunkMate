import type { ButtonHTMLAttributes } from "react";
import { cx } from "../../../functions/cx";
import { toneClass, type Tone } from "../ActionButton";
import styles from "./Chip.module.css";

export interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: Tone;
}

/** Interactive pill filter chip with pressed-state styling. */
export function Chip({
  tone,
  className,
  type = "button",
  ...props
}: ChipProps) {
  return (
    <button
      type={type}
      className={cx(styles.chip, toneClass(tone), className)}
      {...props}
    />
  );
}
