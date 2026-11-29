import { useCallback, useEffect, useState } from "react";
import { api, message } from "../../client/api";
import { useApp } from "../../client/app-state";
import { cx } from "../../components/functions/cx";
import {
  Notice,
  Sheet,
  Spinner,
  StateView,
  TextButton,
  ui,
} from "../../components/Ui";
import { AlertCard } from "./components/AlertCard";
import {
  readAlertIds,
  saveReadAlertIds,
  type AlertItem,
} from "./functions/alertsStorage";
import styles from "./Alerts.module.css";

/** Notifications feed screen with local read-state tracking. */
export function Alerts() {
  const { profile, offline } = useApp();
  const [items, setItems] = useState<AlertItem[]>();
  const [error, setError] = useState("");
  const [read, setRead] = useState<string[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const account = profile?.id ?? "";
  const key = `bunkmate-alerts-${account}`;

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setError("");
      try {
        const result = await api<AlertItem[]>(
          "alerts",
          undefined,
          signal,
          account,
        );
        if (!signal?.aborted) setItems(result);
      } catch (problem) {
        if (!signal?.aborted) setError(message(problem));
      }
    },
    [account],
  );

  useEffect(() => {
    const abort = new AbortController();
    setItems(undefined);
    setRead(readAlertIds(key));
    if (!offline) void load(abort.signal);
    return () => abort.abort();
  }, [key, load, offline]);

  function markAll() {
    const ids = [
      ...new Set([...read, ...(items ?? []).map((item) => item.id)]),
    ];
    setRead(ids);
    saveReadAlertIds(key, ids);
    setConfirmed(true);
  }

  const unread = (items ?? []).filter(
    (item) => !item.read_at && !read.includes(item.id),
  ).length;

  return (
    <main>
      <header className={cx(styles.header, ui.spread)}>
        <h1>Notifications</h1>
        {unread > 0 && (
          <button type="button" className={styles.markButton} onClick={markAll}>
            Mark All Read
          </button>
        )}
      </header>
      {unread > 0 && (
        <p className={styles.unreadBanner}>
          {unread} unread notification{unread === 1 ? "" : "s"}
        </p>
      )}
      <div className={styles.list}>
        {offline && <Notice>Reconnect to load notifications.</Notice>}
        {error && (
          <StateView
            role="alert"
            icon="alert-circle-outline"
            iconSize={48}
            tone="danger"
            title="Error Loading Notifications"
            description={error}
            actionLabel={offline ? undefined : "Retry"}
            onAction={offline ? undefined : () => void load()}
          />
        )}
        {!items && !error && !offline && (
          <Spinner label="Loading notifications" />
        )}
        {items?.length === 0 && (
          <StateView
            icon="notifications-outline"
            iconSize={64}
            title="No Notifications"
            description="You're all caught up! Check back later for new notifications."
          />
        )}
        {items?.map((item) => (
          <AlertCard
            key={item.id}
            item={item}
            unread={!item.read_at && !read.includes(item.id)}
          />
        ))}
      </div>
      {confirmed && (
        <Sheet
          title="Notifications Updated"
          placement="center"
          close={() => setConfirmed(false)}
        >
          <p>All notifications have been marked as read.</p>
          <TextButton onClick={() => setConfirmed(false)}>OK</TextButton>
        </Sheet>
      )}
    </main>
  );
}
