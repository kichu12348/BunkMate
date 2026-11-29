import { useEffect, useId, useRef, type ReactNode } from "react";
import { cx } from "../../../functions/cx";
import { Icon } from "../Icon";
import { IconButton } from "../IconButton";
import styles from "./Sheet.module.css";

/** Accessible modal dialog sheet supporting bottom, center, and fullscreen placements. */
export function Sheet({
  title,
  children,
  close,
  placement = "bottom",
  hideHeader = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  placement?: "bottom" | "center" | "fullscreen";
  hideHeader?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      document.body.style.overflow = overflow;
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={cx(styles.sheet, placement !== "bottom" && styles[placement])}
      aria-labelledby={heading}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <section className={styles.content}>
        {hideHeader ? (
          <h2 id={heading} className="sr-only">
            {title}
          </h2>
        ) : (
          <div className={styles.header}>
            <h2 id={heading}>{title}</h2>
            <IconButton onClick={close} aria-label="Close">
              <Icon name="close" size={24} />
            </IconButton>
          </div>
        )}
        {children}
      </section>
    </dialog>
  );
}
