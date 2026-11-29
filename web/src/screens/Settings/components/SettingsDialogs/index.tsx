import {
  Icon,
  Notice,
  Sheet,
  TextButton,
  ui,
} from "../../../../components/Ui";
import styles from "./SettingsDialogs.module.css";

/** Picker sheet for updating the active academic year or semester preference. */
export function PreferenceSelectionSheet({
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
                    <Icon name="checkmark" size={20} />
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

/** Logout confirmation dialog sheet. */
export function LogoutConfirmSheet({
  busy,
  error,
  onConfirm,
  onClose,
}: {
  busy: boolean;
  error: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet title="Confirm Logout" placement="center" close={onClose}>
      <p className={ui.muted}>Are you sure you want to logout?</p>
      <div className={ui.spread}>
        <TextButton disabled={busy} onClick={onClose}>
          Cancel
        </TextButton>
        <TextButton tone="danger" disabled={busy} onClick={onConfirm}>
          {busy ? "Logging out…" : "Logout"}
        </TextButton>
      </div>
      {error && <Notice error>{error}</Notice>}
    </Sheet>
  );
}
