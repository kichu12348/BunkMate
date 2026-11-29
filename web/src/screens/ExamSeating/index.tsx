import { Suspense, lazy, useState, type FormEvent } from "react";
import { api, message } from "../../client/api";
import { useApp } from "../../client/app-state";
import { useResource } from "../../client/use-resource";
import {
  normalizeRegisterId,
  type ExamPublication,
  type SeatingLookup,
} from "../../domain/exam-seating";
import { cx } from "../../components/functions/cx";
import {
  ActionButton,
  Chip,
  Notice,
  ScreenHeader,
  Spinner,
  ui,
} from "../../components/Ui";
import { SeatLookupForm } from "./components/SeatLookupForm";
import { SeatResult } from "./components/SeatResult";
import {
  mergePublications,
  pickDefaultExamDate,
} from "./functions/publications";
import styles from "./ExamSeating.module.css";

const SeatingAdmin = lazy(() =>
  import("./components/SeatingAdmin").then((module) => ({
    default: module.SeatingAdmin,
  })),
);

/** Exam seating finder and admin notice importer screen. */
export function ExamSeating() {
  const { profile, offline } = useApp();
  return profile ? (
    <SeatingScreen
      account={profile.id}
      username={profile.username}
      offline={offline}
      key={profile.id}
    />
  ) : null;
}

function SeatingScreen({
  account,
  username,
  offline,
}: {
  account: string;
  username: string;
  offline: boolean;
}) {
  const { data, error, loading, retry } = useResource<{
    admin: boolean;
    publications: ExamPublication[];
  }>("exam-seating");
  const [tab, setTab] = useState<"find" | "upload">("find");
  const [date, setDate] = useState("");
  const [registration, setRegistration] = useState(
    normalizeRegisterId(username),
  );
  const [results, setResults] = useState<SeatingLookup[]>();
  const [lookupError, setLookupError] = useState("");
  const [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState<ExamPublication[]>([]);

  const published = mergePublications(recent, data?.publications);
  const dates = [...new Set(published.map((publication) => publication.date))];
  const selectedDate = pickDefaultExamDate(dates, date);

  async function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const id = normalizeRegisterId(registration);
    setResults(undefined);
    setLookupError("");
    if (!id) {
      setLookupError("Enter the registration ID as printed on the notice.");
      return;
    }
    setBusy(true);
    try {
      setResults(
        await api<SeatingLookup[]>(
          "exam-seating/lookup",
          { date: selectedDate, registration: id },
          undefined,
          account,
        ),
      );
    } catch (problem) {
      setLookupError(message(problem));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main>
      <ScreenHeader title="Exam Seating" back />
      <div className={cx(ui.screenBody, ui.stack)}>
        {offline && <Notice>Reconnect to check published exam seating.</Notice>}
        {loading && <Spinner asStatus label="Loading exam dates" />}
        {error && (
          <>
            <Notice error>{error}</Notice>
            <ActionButton type="button" onClick={retry}>
              Retry
            </ActionButton>
          </>
        )}
        {data?.admin && (
          <div className={styles.tabs} aria-label="Exam seating tools">
            <Chip aria-pressed={tab === "find"} onClick={() => setTab("find")}>
              Find my seat
            </Chip>
            <Chip
              aria-pressed={tab === "upload"}
              onClick={() => setTab("upload")}
            >
              Upload notice
            </Chip>
          </div>
        )}
        {data &&
          tab === "find" &&
          (dates.length ? (
            <>
              <SeatLookupForm
                dates={dates}
                selectedDate={selectedDate}
                registration={registration}
                busy={busy}
                offline={offline}
                onDateChange={(value) => {
                  setDate(value);
                  setResults(undefined);
                  setLookupError("");
                }}
                onRegistrationChange={(value) => {
                  setRegistration(value);
                  setResults(undefined);
                  setLookupError("");
                }}
                onSubmit={lookup}
              />
              {lookupError && <Notice error>{lookupError}</Notice>}
              {results?.length === 0 && (
                <Notice>
                  No allocation matched this registration ID on the selected
                  date.
                </Notice>
              )}
              {results?.map((result) => (
                <SeatResult
                  result={result}
                  key={`${result.date}:${result.session}`}
                />
              ))}
            </>
          ) : (
            <Notice>No exam seating notices have been published yet.</Notice>
          ))}
        {data?.admin && tab === "upload" && (
          <Suspense
            fallback={<Spinner asStatus label="Loading notice editor" />}
          >
            <SeatingAdmin
              account={account}
              offline={offline}
              publications={published}
              onPublished={(notice) =>
                setRecent((current) => [
                  notice,
                  ...current.filter(
                    (item) =>
                      item.date !== notice.date ||
                      item.session !== notice.session,
                  ),
                ])
              }
            />
          </Suspense>
        )}
      </div>
    </main>
  );
}
