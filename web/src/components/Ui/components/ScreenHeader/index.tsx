import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { cx } from "../../../functions/cx";
import { Icon } from "../Icon";
import { iconButtonClasses } from "../IconButton";
import styles from "./ScreenHeader.module.css";

export type BackTarget = "/" | "/settings" | "/report" | "/surveys";

function backLabelFor(backTo: BackTarget): string {
  if (backTo === "/") return "Back to Home";
  if (backTo === "/settings") return "Back to Settings";
  if (backTo === "/surveys") return "Back to Surveys";
  return "Back to Report";
}

/** Standard screen header with optional back navigation and right-side slot. */
export function ScreenHeader({
  title,
  subtitle,
  back = false,
  backTo = "/",
  compactBack = false,
  className,
  right,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  backTo?: BackTarget;
  compactBack?: boolean;
  className?: string;
  right?: ReactNode;
}) {
  return (
    <header className={cx(styles.header, className)}>
      {back && (
        <Link
          className={iconButtonClasses(
            compactBack ? styles.compactBack : undefined,
          )}
          to={backTo}
          aria-label={backLabelFor(backTo)}
        >
          <Icon name="chevron-back" size={24} />
        </Link>
      )}
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {right}
    </header>
  );
}
