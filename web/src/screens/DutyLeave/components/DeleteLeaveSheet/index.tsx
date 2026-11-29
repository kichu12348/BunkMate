import { localDate } from "@bunkmate/core/attendance";
import type { DutyLeave } from "../../../../domain/models";
import { Notice, Sheet, TextButton, ui } from "../../../../components/Ui";
import { shortDate } from "../../functions/dateFormats";
import styles from "./DeleteLeaveSheet.module.css";

/** Centered confirmation dialog for deleting a duty leave entry. */
export function DeleteLeaveSheet({
  leave,
  busy,
  error,
  onConfirm,
  onClose,
}: {
  leave: DutyLeave;
  busy: boolean;
  error: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet title="Delete Duty Leave" placement="center" close={onClose}>
      <div className={styles.body}>
        <p>Remove duty leave for {shortDate.format(localDate(leave.date))}?</p>
        {!!error && <Notice error>{error}</Notice>}
        <div className={ui.spread}>
          <TextButton disabled={busy} onClick={onClose}>
            Cancel
          </TextButton>
          <TextButton tone="danger" disabled={busy} onClick={onConfirm}>
            Delete
          </TextButton>
        </div>
      </div>
    </Sheet>
  );
}
