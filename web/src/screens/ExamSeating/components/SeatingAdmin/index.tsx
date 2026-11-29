import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { api, message } from "../../../../client/api";
import {
  emptyRoom,
  examSessions,
  reviewRooms,
  validExamDate,
  type ExamPublication,
  type ExamSession,
} from "../../../../domain/exam-seating";
import {
  mergeNotices,
  type ScannedNotice,
} from "../../../../domain/notice-import";
import { cx } from "../../../../components/functions/cx";
import {
  ActionButton,
  Icon,
  Notice,
  TextButton,
  ui,
} from "../../../../components/Ui";
import { ExamSittingCard } from "./components/ExamSittingCard";
import { NoticeUploadCard } from "./components/NoticeUploadCard";
import { RoomReview } from "./components/RoomReview";
import {
  addEditor,
  readNotices,
  type RoomEditor,
} from "./functions/noticeImport";
import styles from "./SeatingAdmin.module.css";

/** Lazy-loaded admin notice scanner, room roster reviewer, and publisher tool. */
export function SeatingAdmin({
  account,
  offline,
  publications,
  onPublished,
}: {
  account: string;
  offline: boolean;
  publications: ExamPublication[];
  onPublished: (notice: ExamPublication) => void;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [rooms, setRooms] = useState<RoomEditor[]>([]);
  const [date, setDate] = useState("");
  const [session, setSession] = useState<ExamSession | "">("");
  const [startsAt, setStartsAt] = useState("");
  const [title, setTitle] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [scanConflict, setScanConflict] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [replace, setReplace] = useState("");
  const [progress, setProgress] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState("");
  const [published, setPublished] = useState<ExamPublication>();
  const importer = useRef<AbortController | null>(null);

  useEffect(() => () => importer.current?.abort(), [account]);

  const saved = publications.find(
    (notice) => notice.date === date && notice.session === session,
  );
  const roomReview = useMemo(
    () => reviewRooms(rooms.map((room) => room.room)),
    [rooms],
  );
  const invalid = roomReview.some((room) => room.errors.length > 0);
  const total = roomReview.reduce((count, room) => count + room.count, 0);
  const busy = Boolean(progress || publishing);

  function changeRooms(next: RoomEditor[]) {
    setRooms(next);
    setReviewed(false);
  }

  function clear() {
    setFiles([]);
    setWarnings([]);
    setScanConflict(false);
    changeRooms([]);
    setDate("");
    setSession("");
    setStartsAt("");
    setTitle("");
    setReplace("");
    setError("");
  }

  async function scan() {
    if (busy || offline) return;
    const controller = new AbortController();
    importer.current = controller;
    setError("");
    setProgress("Opening the notice importer…");
    let combined: ScannedNotice = {
      date: date || undefined,
      session: session || undefined,
      startsAt: startsAt || undefined,
      title,
      rooms: [],
      warnings,
      mixed: scanConflict,
    };
    try {
      await readNotices(
        files,
        account,
        controller.signal,
        setProgress,
        (result, file) => {
          combined = mergeNotices([combined, result]);
          setScanConflict(combined.mixed);
          setDate((current) => current || combined.date || "");
          setSession((current) => current || combined.session || "");
          setStartsAt((current) => current || combined.startsAt || "");
          setTitle((current) => current || combined.title || "");
          setWarnings(combined.warnings);
          setRooms((current) => [...current, ...result.rooms.map(addEditor)]);
          setReviewed(false);
          setFiles((current) => current.filter((item) => item !== file));
        },
      );
    } catch (problem) {
      if (!controller.signal.aborted) setError(message(problem));
    } finally {
      importer.current = null;
      setProgress("");
    }
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !reviewed ||
      invalid ||
      busy ||
      scanConflict ||
      (saved && replace !== saved.revision)
    )
      return;
    setError("");
    setPublishing(true);
    try {
      const notice = await api<ExamPublication>(
        "exam-seating/publish",
        {
          date,
          session,
          startsAt,
          title,
          reviewed,
          expectedRevision: saved?.revision ?? "",
          rooms: rooms.map((room) => room.room),
        },
        undefined,
        account,
      );
      clear();
      setPublished(notice);
      onPublished(notice);
    } catch (problem) {
      setError(message(problem));
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className={ui.stack}>
      <NoticeUploadCard
        files={files}
        busy={busy}
        offline={offline}
        progress={progress}
        publications={publications}
        onSelectFiles={setFiles}
        onScan={() => void scan()}
        onStop={() => importer.current?.abort()}
      />
      {published && (
        <Notice>
          Published {published.studentCount} allocations for {published.date} ·{" "}
          {examSessions[published.session]}.
        </Notice>
      )}
      {!!warnings.length && (
        <ul className={styles.errors}>
          {warnings.map((warning, index) => (
            <li key={index}>{warning}</li>
          ))}
        </ul>
      )}
      {scanConflict && (
        <Notice error>
          Clear the draft and import the pages for one exam date and session.
        </Notice>
      )}
      {error && <Notice error>{error}</Notice>}
      <form onSubmit={publish} aria-busy={busy}>
        <fieldset className={cx(ui.stack, styles.editorFields)} disabled={busy}>
          <ExamSittingCard
            date={date}
            session={session}
            startsAt={startsAt}
            title={title}
            onDateChange={(value) => {
              setDate(value);
              setReplace("");
              setReviewed(false);
            }}
            onSessionChange={(value) => {
              setSession(value);
              setReplace("");
              setReviewed(false);
            }}
            onStartsAtChange={(value) => {
              setStartsAt(value);
              setReviewed(false);
            }}
            onTitleChange={(value) => {
              setTitle(value);
              setReviewed(false);
            }}
          />
          <div className={ui.spread}>
            <h2>Review rooms</h2>
            <span className={ui.muted}>
              {rooms.length} rooms · {total} IDs
            </span>
          </div>
          {rooms.map(({ key, room }, index) => (
            <RoomReview
              row={room}
              count={roomReview[index].count}
              errors={roomReview[index].errors}
              index={index}
              key={key}
              update={(replacement) =>
                changeRooms(
                  rooms.map((item) =>
                    item.key === key ? { key, room: replacement } : item,
                  ),
                )
              }
              remove={() =>
                changeRooms(rooms.filter((item) => item.key !== key))
              }
            />
          ))}
          <div className={ui.spread}>
            <TextButton
              disabled={busy || rooms.length >= 64}
              onClick={() => changeRooms([...rooms, addEditor(emptyRoom())])}
            >
              <Icon name="add" />
              Add room manually
            </TextButton>
            {(rooms.length > 0 || warnings.length > 0) && (
              <TextButton tone="danger" disabled={busy} onClick={clear}>
                Clear draft
              </TextButton>
            )}
          </div>
          {!!rooms.length && (
            <section className={cx(ui.surface, ui.stack)}>
              {saved && (
                <label className={styles.check}>
                  <input
                    type="checkbox"
                    checked={replace === saved.revision}
                    onChange={(event) =>
                      setReplace(event.target.checked ? saved.revision : "")
                    }
                  />
                  Replace the published allocations for this date and session.
                </label>
              )}
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={reviewed}
                  onChange={(event) => setReviewed(event.target.checked)}
                />
                I checked the date, room labels, registration IDs, and seat
                layouts against the notice.
              </label>
              <ActionButton
                disabled={
                  offline ||
                  busy ||
                  !validExamDate(date) ||
                  !session ||
                  invalid ||
                  scanConflict ||
                  !reviewed ||
                  Boolean(saved && replace !== saved.revision)
                }
              >
                <Icon name="checkmark-circle-outline" />
                {publishing ? "Publishing…" : "Publish seating"}
              </ActionButton>
            </section>
          )}
        </fieldset>
      </form>
    </div>
  );
}
