import {
  ActionButton,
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
    >
      <div className={styles.options}>
        {options.map((option) => (
          <ActionButton
            type="button"
            key={option.value}
            disabled={busy}
            aria-pressed={currentValue === option.value}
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
      <p className={ui.muted}>Log out of all saved accounts in this browser?</p>
      <div className={ui.spread}>
        <TextButton disabled={busy} onClick={onClose}>
          Cancel
        </TextButton>
        <TextButton tone="danger" disabled={busy} onClick={onConfirm}>
          Logout
        </TextButton>
      </div>
      {error && <Notice error>{error}</Notice>}
    </Sheet>
  );
}
