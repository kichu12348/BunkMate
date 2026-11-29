import { Icon, Notice, Sheet } from "../../../../components/Ui";
import styles from "./PreferenceSheet.module.css";

/** Centered modal for picking an academic year or semester filter on the dashboard. */
export function PreferenceSheet({
  kind,
  options,
  currentValue,
  busy,
  error,
  onSelect,
  onClose,
}: {
  kind: "year" | "semester";
  options: readonly { value: string; label: string }[];
  currentValue: string;
  busy: boolean;
  error: string;
  onSelect: (value: string) => void;
  onClose: () => void;
}) {
  return (
    <Sheet
      title={kind === "year" ? "Academic Year" : "Semester"}
      close={onClose}
      placement="center"
    >
      <ul className={styles.options} role="listbox">
        {options.map((option) => {
          const selected = currentValue === option.value;
          return (
            <li key={option.value} role="option" aria-selected={selected}>
              <button
                type="button"
                className={`${styles.option}${selected ? ` ${styles.optionSelected}` : ""}`}
                disabled={busy}
                onClick={() => onSelect(option.value)}
              >
                <span
                  className={`${styles.optionText}${selected ? ` ${styles.optionTextSelected}` : ""}`}
                >
                  {option.label}
                </span>
                {selected && (
                  <span className={styles.checkmark}>
                    <Icon name="checkmark-circle" size={22} />
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {error && <Notice error>{error}</Notice>}
    </Sheet>
  );
}
