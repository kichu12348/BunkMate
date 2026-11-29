import { ActionButton, Icon, Sheet } from "../../../../components/Ui";
import styles from "./SurveyDialogs.module.css";

/** Quick-fill review confirmation and post-submission completion dialogs for a survey. */
export function SurveyDialogs({
  dialog,
  busy,
  onSubmit,
  onDismissReview,
  onDone,
}: {
  dialog?: "review" | "complete";
  busy: boolean;
  onSubmit: () => void;
  onDismissReview: () => void;
  onDone: () => void;
}) {
  if (dialog === "review") {
    return (
      <Sheet title="All questions answered!" close={onDismissReview}>
        <ActionButton type="button" disabled={busy} onClick={onSubmit}>
          <Icon name="checkmark-circle-outline" />
          Submit Survey
        </ActionButton>
      </Sheet>
    );
  }

  if (dialog === "complete") {
    return (
      <Sheet title="Survey Submitted" close={onDone}>
        <div className={styles.body}>
          <p>Thank you for your feedback!</p>
          <ActionButton type="button" onClick={onDone}>
            Back to surveys
          </ActionButton>
        </div>
      </Sheet>
    );
  }

  return null;
}
