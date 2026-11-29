import type { Account } from "../../../../domain/models";
import {
  ActionButton,
  Notice,
  Sheet,
  TextButton,
  ui,
} from "../../../../components/Ui";
import styles from "./AccountActionSheets.module.css";

/** Confirmation dialog for switching to another saved account. */
export function SwitchAccountSheet({
  target,
  busy,
  error,
  onConfirm,
  onClose,
}: {
  target: Account;
  busy: boolean;
  error: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet title="Switch Account" placement="center" close={onClose}>
      <div className={styles.sheetBody}>
        <p>Switch to {target.name}?</p>
        {error && <Notice error>{error}</Notice>}
        <div className={ui.spread}>
          <TextButton disabled={busy} onClick={onClose}>
            Cancel
          </TextButton>
          <TextButton disabled={busy} onClick={onConfirm}>
            {busy ? "Switching…" : "Switch"}
          </TextButton>
        </div>
      </div>
    </Sheet>
  );
}

/** Confirmation sheet for removing a saved account from the browser. */
export function RemoveAccountSheet({
  account,
  busy,
  error,
  onConfirm,
  onClose,
}: {
  account: Account;
  busy: boolean;
  error: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet title="Remove account" close={onClose}>
      <div className={styles.sheetBody}>
        <p className={ui.muted}>Remove {account.name} from this browser?</p>
        {error && <Notice error>{error}</Notice>}
        <ActionButton
          type="button"
          tone="danger"
          disabled={busy}
          onClick={onConfirm}
        >
          Remove account
        </ActionButton>
      </div>
    </Sheet>
  );
}
