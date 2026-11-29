import { useState } from "react";
import { localDate } from "@bunkmate/core/attendance";
import type { DutyLeave } from "../../../../domain/models";
import { cx } from "../../../../components/functions/cx";
import { longDate } from "../../../../components/functions/date";
import {
  actionClasses,
  Icon,
  Sheet,
  toneClass,
} from "../../../../components/Ui";
import { month, shortDate } from "../../functions/dateFormats";
import { useDocumentUrl } from "../../functions/useDocumentUrl";
import styles from "./DutyLeaveCard.module.css";

/** Card representing a logged duty leave entry with attachment preview and approval/edit/delete controls. */
export function DutyLeaveCard({
  leave,
  uncovered,
  disabled,
  update,
  edit,
  remove,
}: {
  leave: DutyLeave;
  uncovered: boolean;
  disabled: boolean;
  update: () => void;
  edit: () => void;
  remove: () => void;
}) {
  const [preview, setPreview] = useState(false);
  const date = localDate(leave.date);
  const documentUrl = useDocumentUrl(leave.document);
  const image = leave.document?.type.startsWith("image/");

  return (
    <article className={styles.card}>
      <div className={styles.header}>
        <span className={styles.dateBadge}>
          <strong>{String(date.getDate()).padStart(2, "0")}</strong>
          <span>{month.format(date)}</span>
        </span>
        <div>
          <h3>{leave.reason}</h3>
          <p>
            {longDate(leave.date)}
            {leave.endDate
              ? ` – ${shortDate.format(localDate(leave.endDate))}`
              : ""}
          </p>
        </div>
      </div>
      <div className={styles.tags}>
        <span className={styles.tag}>
          <Icon name="time-outline" size={14} />
          {leave.hours === "full_day"
            ? "Full Day"
            : `Hours: ${leave.hours.join(", ")}`}
        </span>
        {documentUrl && (
          <button
            type="button"
            className={cx(styles.tag, styles.document)}
            onClick={() => setPreview(true)}
          >
            {image ? (
              <img src={documentUrl} alt="" />
            ) : (
              <Icon name="document-attach-outline" size={16} />
            )}{" "}
            Attachment
          </button>
        )}
      </div>
      {uncovered && (
        <p className={styles.warning}>
          <Icon name="warning-outline" size={14} />
          No absent periods covered by this leave.
        </p>
      )}
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.approve}
          aria-pressed={leave.approved}
          disabled={disabled}
          onClick={update}
        >
          <Icon
            name={leave.approved ? "checkmark-circle" : "ellipse-outline"}
            size={16}
          />
          {leave.approved ? "Approved" : "Approve"}
        </button>
        <button type="button" disabled={disabled} onClick={edit}>
          <Icon name="create-outline" size={16} />
          Edit
        </button>
        <button
          type="button"
          className={toneClass("danger")}
          disabled={disabled}
          onClick={remove}
        >
          <Icon name="trash-outline" size={16} />
          Delete
        </button>
      </div>
      {preview && documentUrl && (
        <Sheet
          title="Attachment"
          placement={image ? "fullscreen" : "center"}
          close={() => setPreview(false)}
        >
          {image ? (
            <img
              className={styles.previewImage}
              src={documentUrl}
              alt={leave.documentName || "Duty leave attachment"}
            />
          ) : (
            <a
              className={actionClasses({ variant: "outline" })}
              href={documentUrl}
              download={leave.documentName || "Duty leave attachment.pdf"}
            >
              Download attachment
            </a>
          )}
        </Sheet>
      )}
    </article>
  );
}
