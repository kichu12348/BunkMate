import type { Message } from "@bunkmate/core/api-types";
import { cx } from "../../../../components/functions/cx";
import { ui } from "../../../../components/Ui";
import { messageTimeFormatter } from "../../functions/messages";
import styles from "./MessageList.module.css";

/** Scrollable list of forum chat bubbles distinguishing the current user's messages. */
export function MessageList({
  items,
  senderId,
}: {
  items: Message[];
  senderId: string;
}) {
  return (
    <ol className={styles.list} aria-label="Messages">
      {items.map((item) => (
        <li
          className={cx(
            styles.message,
            item.sender_id === senderId && styles.ownMessage,
          )}
          key={item.id}
        >
          <div className={ui.spread}>
            <strong>{item.sender_name}</strong>
            <time dateTime={item.timestamp}>
              {messageTimeFormatter.format(new Date(item.timestamp))}
            </time>
          </div>
          {item.content && <p>{item.content}</p>}
          {item.image_url && (
            <img
              src={item.image_url}
              loading="lazy"
              referrerPolicy="no-referrer"
              alt="Shared in the forum"
            />
          )}
        </li>
      ))}
    </ol>
  );
}
