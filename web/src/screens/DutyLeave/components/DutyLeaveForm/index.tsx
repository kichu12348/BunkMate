import { useState, type FormEvent } from "react";
import { localDate } from "@bunkmate/core/attendance";
import { message } from "../../../../client/api";
import type { DutyLeave } from "../../../../domain/models";
import { DatePicker } from "../../../../components/DatePicker";
import {
  ActionButton,
  actionClasses,
  Icon,
  IconButton,
  Notice,
  Sheet,
} from "../../../../components/Ui";
import { shortDate, weekday } from "../../functions/dateFormats";
import { useDocumentUrl } from "../../functions/useDocumentUrl";
import styles from "./DutyLeaveForm.module.css";

/** Bottom sheet form for creating or editing a duty leave entry and image proof. */
export function DutyLeaveForm({
  initial,
  close,
  save,
}: {
  initial?: DutyLeave;
  close: () => void;
  save: (entry: DutyLeave) => Promise<void>;
}) {
  const [date, setDate] = useState(initial?.date ?? "");
  const [reason, setReason] = useState(initial?.reason ?? "");
  const [fullDay, setFullDay] = useState(
    initial?.hours === undefined || initial.hours === "full_day",
  );
  const [hours, setHours] = useState<number[]>(
    Array.isArray(initial?.hours) ? initial.hours : [],
  );
  const [document, setDocument] = useState(initial?.document);
  const [documentName, setDocumentName] = useState(initial?.documentName);
  const [calendar, setCalendar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const preview = useDocumentUrl(document);
  const canSave = Boolean(
    date && reason.trim() && (fullDay || hours.length) && !saving,
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;
    setError("");
    setSaving(true);
    try {
      await save({
        id: initial?.id ?? crypto.randomUUID(),
        createdAt: initial?.createdAt ?? Date.now(),
        date,
        ...(initial?.date === date && initial.endDate
          ? { endDate: initial.endDate }
          : {}),
        reason: reason.trim(),
        approved: initial?.approved ?? false,
        hours: fullDay ? "full_day" : [...hours].sort((a, b) => a - b),
        document,
        documentName,
      });
      close();
    } catch (problem) {
      setError(message(problem));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet
      title={initial ? "Edit Duty Leave" : "Add Duty Leave"}
      close={() => {
        if (!saving) close();
      }}
    >
      <form className={styles.form} onSubmit={submit}>
        <div>
          <span className={styles.fieldLabel}>Date *</span>
          <ActionButton
            type="button"
            className={styles.pickDate}
            onClick={() => setCalendar(true)}
            disabled={saving}
          >
            <Icon name="calendar-outline" size={20} />
            {date
              ? `${weekday.format(localDate(date))}, ${shortDate.format(localDate(date))}`
              : "Select a date"}
          </ActionButton>
        </div>
        <fieldset>
          <legend className={styles.fieldLabel}>Duration *</legend>
          <div className={styles.duration}>
            <button
              type="button"
              aria-pressed={fullDay}
              onClick={() => setFullDay(true)}
            >
              Full Day
            </button>
            <button
              type="button"
              aria-pressed={!fullDay}
              onClick={() => setFullDay(false)}
            >
              Specific Hours
            </button>
          </div>
          {!fullDay && (
            <div className={styles.hours}>
              {[1, 2, 3, 4, 5, 6].map((hour) => (
                <button
                  type="button"
                  key={hour}
                  aria-pressed={hours.includes(hour)}
                  onClick={() =>
                    setHours((previous) =>
                      previous.includes(hour)
                        ? previous.filter((item) => item !== hour)
                        : [...previous, hour],
                    )
                  }
                >
                  Hour {hour}
                </button>
              ))}
            </div>
          )}
        </fieldset>
        <label className={styles.fieldLabel}>
          Reason *
          <textarea
            required
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="e.g. NSS Camp, Workshop, Sports Event..."
          />
        </label>
        <div>
          <span className={styles.fieldLabel}>
            Image <small>(optional)</small>
          </span>
          {document ? (
            <div className={styles.file}>
              {preview && document.type.startsWith("image/") ? (
                <img src={preview} alt="" />
              ) : (
                <Icon name="document-attach-outline" />
              )}
              <span className={styles.fileName}>
                {documentName || "Attachment"}
              </span>
              <IconButton
                className={styles.removeFile}
                aria-label="Remove attachment"
                disabled={saving}
                onClick={() => {
                  setDocument(undefined);
                  setDocumentName(undefined);
                }}
              >
                <Icon name="close-circle" />
              </IconButton>
            </div>
          ) : (
            <label
              className={actionClasses({
                variant: "outline",
                className: styles.upload,
              })}
            >
              <Icon name="images-outline" size={22} /> Choose Image
              <input
                type="file"
                aria-label="Choose Image"
                accept="image/*"
                className="sr-only"
                disabled={saving}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file) return;
                  if (
                    !file.type.startsWith("image/") ||
                    file.size > 10 * 1024 * 1024
                  ) {
                    setError("Choose an image up to 10 MB.");
                    return;
                  }
                  setError("");
                  setDocument(file);
                  setDocumentName(file.name);
                }}
              />
            </label>
          )}
        </div>
        {!!error && <Notice error>{error}</Notice>}
        <ActionButton
          variant="plain"
          className={styles.save}
          disabled={!canSave}
        >
          <Icon name="checkmark-circle" />
          {saving
            ? "Saving…"
            : initial
              ? "Update Duty Leave"
              : "Save Duty Leave"}
        </ActionButton>
      </form>
      {calendar && (
        <DatePicker
          selected={date ? [date] : []}
          onSelect={(value) => {
            setDate(value);
            setCalendar(false);
          }}
          close={() => setCalendar(false)}
        />
      )}
    </Sheet>
  );
}
