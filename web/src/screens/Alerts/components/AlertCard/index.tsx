import { timeAgo } from "@bunkmate/core/attendance";
import { Icon, ui } from "../../../../components/Ui";
import { formatAlertName, type AlertItem } from "../../functions/alertsStorage";
import styles from "./AlertCard.module.css";

/** Notification card displaying alert type, relative timestamp, and preview body. */
export function AlertCard({
  item,
  unread,
}: {
  item: AlertItem;
  unread: boolean;
}) {
  return (
    <article className={styles.card}>
      <h2 className={unread ? styles.unread : undefined}>
        <Icon name="notifications-outline" className={styles.icon} />{" "}
        {formatAlertName(item.type)}
      </h2>
      <time className={ui.muted} dateTime={item.created_at}>
        {timeAgo(item.created_at)}
      </time>
      {typeof item.data === "string" && <p>{item.data}</p>}
    </article>
  );
}
