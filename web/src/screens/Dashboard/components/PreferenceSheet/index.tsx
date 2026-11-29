import { ActionButton, Notice, Sheet } from "../../../../components/Ui";
import styles from "./PreferenceSheet.module.css";

/** Bottom sheet for picking an academic year or semester filter on the dashboard. */
export function PreferenceSheet({
  kind,
  options,
  busy,
  error,
  onSelect,
  onClose,
}: {
  kind: "year" | "semester";
  options: readonly { value: string; label: string }[];
  busy: boolean;
  error: string;
  onSelect: (value: string) => void;
  onClose: () => void;
}) {
  return (
    <Sheet
      title={kind === "year" ? "Academic Year" : "Semester"}
      close={onClose}
    >
      <div className={styles.options}>
        {options.map((option) => (
          <ActionButton
            type="button"
            key={option.value}
            disabled={busy}
            onClick={() => onSelect(option.value)}
          >
            {option.label}
          </ActionButton>
        ))}
      </div>
      {error && <Notice error>{error}</Notice>}
    </Sheet>
  );
}
