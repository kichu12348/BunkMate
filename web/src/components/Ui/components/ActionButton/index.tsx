import type { ButtonHTMLAttributes } from "react";
import { cx } from "../../../functions/cx";
import ui from "../../Ui.module.css";
import styles from "./ActionButton.module.css";

export type Tone = "accent" | "secondary" | "safe" | "warning" | "danger";

/** Maps semantic tone names to CSS custom-property tone classes. */
export function toneClass(tone?: Tone): string | undefined {
  return tone ? ui[tone] : undefined;
}

/** Builds class names for full-width action buttons and action links. */
export function actionClasses(options?: {
  variant?: "outline" | "primary" | "plain";
  tone?: Tone;
  className?: string;
}): string {
  const variant = options?.variant ?? "outline";
  return cx(
    styles.action,
    variant === "outline" && styles.outline,
    variant === "primary" && styles.primary,
    toneClass(options?.tone),
    options?.className,
  );
}

export interface ActionButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "outline" | "primary" | "plain";
  tone?: Tone;
}

/** Full-width action button supporting outline, solid primary, and semantic tone variants. */
export function ActionButton({
  variant = "outline",
  tone,
  className,
  ...props
}: ActionButtonProps) {
  return (
    <button
      className={actionClasses({ variant, tone, className })}
      {...props}
    />
  );
}
