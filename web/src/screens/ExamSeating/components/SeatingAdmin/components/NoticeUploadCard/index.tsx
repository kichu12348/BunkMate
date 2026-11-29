import {
  seatingRule,
  type ExamPublication,
} from "../../../../../../domain/exam-seating";
import { cx } from "../../../../../../components/functions/cx";
import {
  ActionButton,
  Icon,
  Notice,
  TextButton,
  ui,
} from "../../../../../../components/Ui";
import styles from "./NoticeUploadCard.module.css";

/** OCR notice uploader panel for reading PDF/image seating notices. */
export function NoticeUploadCard({
  files,
  busy,
  offline,
  progress,
  publications,
  onSelectFiles,
  onScan,
  onStop,
}: {
  files: File[];
  busy: boolean;
  offline: boolean;
  progress: string;
  publications: ExamPublication[];
  onSelectFiles: (files: File[]) => void;
  onScan: () => void;
  onStop: () => void;
}) {
  return (
    <section className={cx(ui.surface, ui.stack, styles.card)}>
      <h2>Upload seating notice</h2>
      <p className={ui.muted}>
        Upload all pages for one date and session. Files are processed by our
        private PaddleOCR reader on Hugging Face. Check the draft against the
        notice before publishing.
      </p>
      {publications.some((notice) => notice.seatRule !== seatingRule) && (
        <Notice>
          Publish older notices again to apply the corrected department and
          bench order. Their room allocations remain available.
        </Notice>
      )}
      <label>
        Notice files
        <input
          type="file"
          accept=".jpg,.jpeg,.png,.webp,.pdf"
          multiple
          disabled={busy}
          onChange={(event) => {
            onSelectFiles(Array.from(event.target.files ?? []));
            event.target.value = "";
          }}
        />
      </label>
      {!!files.length && (
        <p className={ui.muted}>
          {files.length} {files.length === 1 ? "file" : "files"} selected.
        </p>
      )}
      <ActionButton
        type="button"
        disabled={!files.length || busy || offline}
        onClick={onScan}
      >
        <Icon name="scan-outline" />
        Read notice{files.length !== 1 ? "s" : ""}
      </ActionButton>
      {progress && (
        <p role="status" className={ui.muted}>
          {progress}
        </p>
      )}
      {progress && <TextButton onClick={onStop}>Stop reading</TextButton>}
    </section>
  );
}
