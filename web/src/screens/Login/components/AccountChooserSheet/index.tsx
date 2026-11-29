import { ActionButton, Sheet, ui } from "../../../../components/Ui";
import styles from "./AccountChooserSheet.module.css";

/** Picker sheet shown when a phone/email lookup matches multiple accounts. */
export function AccountChooserSheet({
  choices,
  onSelect,
  close,
}: {
  choices: string[];
  onSelect: (choice: string) => void;
  close: () => void;
}) {
  return (
    <Sheet title="Choose an account" close={close}>
      <div className={ui.stack}>
        {choices.map((choice) => (
          <ActionButton
            type="button"
            className={styles.action}
            key={choice}
            onClick={() => onSelect(choice)}
          >
            {choice}
          </ActionButton>
        ))}
      </div>
    </Sheet>
  );
}
