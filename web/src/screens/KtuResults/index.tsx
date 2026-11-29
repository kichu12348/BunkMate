import { useEffect, useState, type FormEvent } from "react";
import type { GradeCardResponse, Semester } from "@bunkmate/core/campus";
import { Link } from "@tanstack/react-router";
import { ApiError, api, message } from "../../client/api";
import { useApp } from "../../client/app-state";
import { cx } from "../../components/functions/cx";
import {
  Icon,
  IconButton,
  iconButtonClasses,
  Notice,
  Spinner,
  ui,
} from "../../components/Ui";
import { KtuLoginForm } from "./components/KtuLoginForm";
import { SemesterGrades } from "./components/SemesterGrades";
import styles from "./KtuResults.module.css";

/** KTU portal connection and semester grade card viewer scoped to the active profile. */
export function KtuResults() {
  const { profile, offline } = useApp();
  return profile ? (
    <KtuAccount key={profile.id} account={profile.id} offline={offline} />
  ) : null;
}

function KtuAccount({
  account,
  offline,
}: {
  account: string;
  offline: boolean;
}) {
  const [connected, setConnected] = useState<boolean>();
  const [semester, setSemester] = useState<Semester>("1");
  const [grades, setGrades] = useState<
    Partial<Record<Semester, GradeCardResponse>>
  >({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const grade = grades[semester];

  useEffect(() => {
    const controller = new AbortController();
    api<{ connected: boolean }>(
      "ktu/session",
      undefined,
      controller.signal,
      account,
    )
      .then((result) => setConnected(result.connected))
      .catch((problem) => {
        if (controller.signal.aborted) return;
        setConnected(false);
        setError(message(problem));
      });
    return () => controller.abort();
  }, [account]);

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await api(
        "ktu/login",
        { username: input.get("username"), password: input.get("password") },
        undefined,
        account,
      );
      setConnected(true);
    } catch (problem) {
      setError(message(problem));
    } finally {
      setBusy(false);
    }
  }

  async function loadGrades() {
    setBusy(true);
    setError("");
    try {
      const result = await api<GradeCardResponse>(
        `ktu/grades?semester=${semester}`,
        undefined,
        undefined,
        account,
      );
      setGrades((cards) => ({ ...cards, [semester]: result }));
    } catch (problem) {
      if (problem instanceof ApiError && problem.status === 409) {
        setConnected(false);
        setGrades({});
      }
      setError(message(problem));
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    setError("");
    try {
      await api("ktu/logout", {}, undefined, account);
      setConnected(false);
      setGrades({});
    } catch (problem) {
      setError(message(problem));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main>
      <header className={styles.header}>
        <Link to="/" className={iconButtonClasses()} aria-label="Back to Home">
          <Icon name="chevron-back" size={24} />
        </Link>
        <h1>KTU Results</h1>
        {connected && (
          <IconButton
            className={styles.disconnect}
            aria-label="Disconnect KTU"
            disabled={busy || offline}
            onClick={() => void disconnect()}
          >
            <Icon name="log-out-outline" size={22} />
          </IconButton>
        )}
      </header>
      <div
        className={cx(
          ui.screenBody,
          ui.stack,
          connected === false && styles.loginScreen,
        )}
      >
        {offline && <Notice>Reconnect to load KTU results.</Notice>}
        {error && <Notice error>{error}</Notice>}
        {connected === undefined && (
          <div role="status">
            <Spinner />
            <span className="sr-only">Checking KTU session</span>
          </div>
        )}
        {connected === false && (
          <KtuLoginForm
            busy={busy}
            offline={offline}
            sectionTitleClassName={styles.sectionTitle}
            sectionIconClassName={styles.sectionIcon}
            onSubmit={connect}
          />
        )}
        {connected && (
          <SemesterGrades
            semester={semester}
            grade={grade}
            busy={busy}
            offline={offline}
            sectionTitleClassName={styles.sectionTitle}
            sectionIconClassName={styles.sectionIcon}
            onSelectSemester={(value) => {
              setSemester(value);
              setError("");
            }}
            onLoadGrades={() => void loadGrades()}
          />
        )}
      </div>
    </main>
  );
}
