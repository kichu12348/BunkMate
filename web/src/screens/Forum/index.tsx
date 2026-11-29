import { useState, type FormEvent } from "react";
import { forumIdentity } from "@bunkmate/core/campus";
import { useApp } from "../../client/app-state";
import type { Profile } from "../../domain/models";
import { Notice, ScreenHeader, TextButton, ui } from "../../components/Ui";
import { GifPicker } from "./components/GifPicker";
import { MessageComposer } from "./components/MessageComposer";
import { MessageList } from "./components/MessageList";
import { parseDraftMessage, type Gif } from "./functions/messages";
import { useForumSocket } from "./functions/useForumSocket";
import styles from "./Forum.module.css";

/** Public student forum chat route screen scoped to the active account. */
export function Forum() {
  const { profile, offline } = useApp();
  return profile ? (
    <ForumThread key={profile.id} profile={profile} offline={offline} />
  ) : null;
}

function ForumThread({
  profile,
  offline,
}: {
  profile: Profile;
  offline: boolean;
}) {
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState<Gif>();
  const [gifsOpen, setGifsOpen] = useState(false);

  const account = profile.id;
  const sender = forumIdentity(profile.name);
  const {
    items,
    next,
    loading,
    historyError,
    error,
    setError,
    connection,
    sending,
    scrollArea,
    forumRef,
    reconnect,
    loadOlder,
    transmit,
  } = useForumSocket({
    account,
    offline,
    onSent: () => {
      setDraft("");
      setAttachment(undefined);
    },
  });

  const online = !offline && connection === "online";

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const parsed = parseDraftMessage(draft, attachment);
    if (!parsed) return;
    if ("error" in parsed) {
      setError(parsed.error);
      return;
    }
    transmit(parsed);
  }

  return (
    <main className={styles.forum} ref={forumRef}>
      <ScreenHeader
        title="Public Forum"
        back
        className={styles.header}
        subtitle={
          online
            ? "Online"
            : offline
              ? "Offline"
              : connection === "connecting"
                ? "Connecting…"
                : "Disconnected"
        }
      />
      <div className={styles.thread} ref={scrollArea}>
        {!offline && (historyError || connection === "disconnected") && (
          <TextButton className={styles.threadButton} onClick={reconnect}>
            Reconnect
          </TextButton>
        )}
        {offline && <Notice>Reconnect to read and send forum messages.</Notice>}
        {historyError && <Notice error>{historyError}</Notice>}
        {next !== null && (
          <TextButton
            className={styles.threadButton}
            disabled={loading || offline}
            onClick={() => void loadOlder()}
          >
            Load earlier messages
          </TextButton>
        )}
        {loading && !offline && (
          <p role="status" className={ui.muted}>
            Loading messages…
          </p>
        )}
        {!items.length && !loading && !historyError && (
          <Notice>No messages yet.</Notice>
        )}
        <MessageList items={items} senderId={sender} />
      </div>
      <MessageComposer
        draft={draft}
        attachment={attachment}
        error={error}
        online={online}
        sending={sending}
        onDraftChange={setDraft}
        onOpenGifs={() => setGifsOpen(true)}
        onRemoveAttachment={() => setAttachment(undefined)}
        onSubmit={send}
      />
      {gifsOpen && (
        <GifPicker
          account={account}
          close={() => setGifsOpen(false)}
          select={(gif) => {
            setAttachment(gif);
            setGifsOpen(false);
          }}
        />
      )}
    </main>
  );
}
