import { cx } from "../../../functions/cx";
import glyphs from "./ionicons.json";
import styles from "./Icon.module.css";

export type IconName = keyof typeof glyphs;

/** Renders a glyph from the bundled Ionicons font. */
export function Icon({
  name,
  size = 20,
  className,
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={cx(styles.icon, className)}
      aria-hidden="true"
      style={{ fontSize: size }}
    >
      {String.fromCodePoint(glyphs[name])}
    </span>
  );
}
