import { useEffect, useMemo, useState } from "react";
import { dutyLeaveImpact } from "@bunkmate/core/duty-leave";
import { message } from "../../client/api";
import { useApp } from "../../client/app-state";
import * as storage from "../../client/storage";
import type { DutyLeave } from "../../domain/models";
import {
  Icon,
  Notice,
  ScreenHeader,
  SectionHeading,
  Spinner,
} from "../../components/Ui";
import { DeleteLeaveSheet } from "./components/DeleteLeaveSheet";
import { DutyImpact } from "./components/DutyImpact";
import { DutyLeaveCard } from "./components/DutyLeaveCard";
import { DutyLeaveForm } from "./components/DutyLeaveForm";
import styles from "./DutyLeave.module.css";

/** Duty leave management route screen scoped to the active student account. */
export function DutyLeaves() {
  const { profile } = useApp();
  return profile ? (
    <DutyLeaveTracker key={profile.id} account={profile.id} />
  ) : null;
}

function DutyLeaveTracker({ account }: { account: string }) {
  const { snapshot, schedule } = useApp();
  const [leaves, setLeaves] = useState<DutyLeave[]>();
  const [editing, setEditing] = useState<DutyLeave | null>();
  const [deleting, setDeleting] = useState<DutyLeave>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const impact = useMemo(
    () =>
      snapshot && leaves
        ? dutyLeaveImpact(snapshot, schedule, leaves)
        : undefined,
    [snapshot, schedule, leaves],
  );

  useEffect(() => {
    let active = true;
    storage
      .getDutyLeaves(account)
      .then((value) => {
        if (active) setLeaves(value);
      })
      .catch((problem) => {
        if (active) setError(message(problem));
      });
    return () => {
      active = false;
    };
  }, [account]);

  async function save(entry: DutyLeave) {
    await storage.saveDutyLeave(account, entry);
    setLeaves((previous) => [
      ...(previous ?? []).filter((item) => item.id !== entry.id),
      entry,
    ]);
  }

  async function update(entry: DutyLeave) {
    setBusy(true);
    setError("");
    try {
      await save({ ...entry, approved: !entry.approved });
    } catch (problem) {
      setError(message(problem));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!deleting) return;
    setBusy(true);
    setError("");
    try {
      await storage.deleteDutyLeave(account, deleting.id);
      setLeaves((previous) =>
        previous?.filter((entry) => entry.id !== deleting.id),
      );
      setDeleting(undefined);
    } catch (problem) {
      setError(message(problem));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={styles.page}>
      <ScreenHeader
        title="Duty Leave"
        back
        backTo="/report"
        compactBack
        className={styles.header}
      />
      <div className={styles.body}>
        {!!error && !deleting && <Notice error>{error}</Notice>}
        {leaves && leaves.length > 0 && (
          <>
            {impact && snapshot?.subjects.length ? (
              <DutyImpact impacts={impact.impacts} />
            ) : null}
            <SectionHeading>Your Duty Leaves ({leaves.length})</SectionHeading>
            {leaves
              .slice()
              .sort(
                (a, b) =>
                  b.date.localeCompare(a.date) || b.createdAt - a.createdAt,
              )
              .map((leave) => (
                <DutyLeaveCard
                  key={leave.id}
                  leave={leave}
                  disabled={busy}
                  uncovered={Boolean(impact && !impact.covered.has(leave.id))}
                  update={() => void update(leave)}
                  edit={() => setEditing(leave)}
                  remove={() => {
                    setError("");
                    setDeleting(leave);
                  }}
                />
              ))}
          </>
        )}
        {!leaves?.length &&
          !error &&
          (leaves ? (
            <div className={styles.empty}>
              <span>
                <Icon name="document-text-outline" size={64} />
              </span>
              <h2>No Duty Leaves</h2>
              <p>
                Tap the button below to log a duty leave.
                <br />
                Duty leaves can be claimed with a valid signed document.
              </p>
            </div>
          ) : (
            <Spinner asStatus label="Loading duty leaves" />
          ))}
      </div>
      <button
        type="button"
        className={styles.fab}
        aria-label="Add Duty Leave"
        disabled={!leaves}
        onClick={() => setEditing(null)}
      >
        <Icon name="add" size={28} />
      </button>
      {editing !== undefined && (
        <DutyLeaveForm
          initial={editing ?? undefined}
          save={save}
          close={() => setEditing(undefined)}
        />
      )}
      {deleting && (
        <DeleteLeaveSheet
          leave={deleting}
          busy={busy}
          error={error}
          onConfirm={() => void remove()}
          onClose={() => {
            if (!busy) setDeleting(undefined);
          }}
        />
      )}
    </main>
  );
}
