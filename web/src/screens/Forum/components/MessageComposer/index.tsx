import type { FormEvent } from "react";
import {
  Icon,
  IconButton,
  Notice,
  TextButton,
} from "../../../../components/Ui";
import type { Gif } from "../../functions/messages";
import styles from "./MessageComposer.module.css";

/** Forum message input bar with optional GIF preview and send trigger. */
export function MessageComposer({
  draft,
  attachment,
  error,
  online,
  sending,
  onDraftChange,
  onOpenGifs,
  onRemoveAttachment,
  onSubmit,
}: {
  draft: string;
  attachment?: Gif;
  error: string;
  online: boolean;
  sending: boolean;
  onDraftChange: (value: string) => void;
  onOpenGifs: () => void;
  onRemoveAttachment: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <form className={styles.composer} onSubmit={onSubmit}>
      {error && <Notice error>{error}</Notice>}
      {attachment && (
        <div className={styles.attachment}>
          <img
            src={attachment.url}
            alt={attachment.title}
            referrerPolicy="no-referrer"
          />
          <TextButton disabled={sending} onClick={onRemoveAttachment}>
            Remove GIF
          </TextButton>
        </div>
      )}
      <div className={styles.inputRow}>
        <IconButton
          className={styles.gifButton}
          disabled={!online || sending}
          aria-label="Choose a GIF"
          onClick={onOpenGifs}
        >
          GIF
        </IconButton>
        <textarea
          rows={1}
          maxLength={2000}
          placeholder="Write a message"
          aria-label="Message"
          value={draft}
          readOnly={sending}
          onChange={(event) => onDraftChange(event.target.value)}
        />
        <IconButton
          type="submit"
          className={styles.sendButton}
          aria-label="Send message"
          disabled={!online || sending || (!draft.trim() && !attachment)}
        >
          <Icon name="send" size={18} />
        </IconButton>
      </div>
    </form>
  );
}
