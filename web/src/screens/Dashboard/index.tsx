import { academicYears, semesters, timeAgo } from "@bunkmate/core/attendance";
import type { Status } from "@bunkmate/core/attendance-types";
import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { message } from "../../client/api";
import { useApp } from "../../client/app-state";
import { cx } from "../../components/functions/cx";
import {
  ActionButton,
  actionClasses,
  Chip,
  Icon,
  LaunchBanner,
  Notice,
  toneClass,
  ui,
} from "../../components/Ui";
import { DashboardHeader } from "./components/DashboardHeader";
import { DashboardSkeleton } from "./components/DashboardSkeleton";
import { OverallCard } from "./components/OverallCard";
import { PreferenceSheet } from "./components/PreferenceSheet";
import { SubjectCard } from "./components/SubjectCard";
import {
  buildSubjectRows,
  statuses,
  statusKeys,
} from "./functions/attendanceMeta";
import styles from "./Dashboard.module.css";

/** Primary attendance dashboard displaying overall standing and grouped subject cards. */
export function Dashboard() {
  const {
    profile,
    snapshot,
    schedule,
    offline,
    loading,
    reportError,
    reload,
    updatePreference,
  } = useApp();
  const [filter, setFilter] = useState<Status | "all">("all");
  const [select, setSelect] = useState<"year" | "semester">();
  const [filterError, setFilterError] = useState("");
  const [filterBusy, setFilterBusy] = useState(false);

  const rows = useMemo(
    () => buildSubjectRows(snapshot, schedule),
    [snapshot, schedule],
  );
  const total = rows.reduce((sum, row) => sum + row.stats.total, 0);
  const attended = rows.reduce((sum, row) => sum + row.stats.attended, 0);
  const overall = total ? (attended * 100) / total : 0;
  const groups = {
    danger: rows.filter(({ stats }) => stats.status === "danger"),
    warning: rows.filter(({ stats }) => stats.status === "warning"),
    safe: rows.filter(({ stats }) => stats.status === "safe"),
  };
  const options = select === "semester" ? semesters : academicYears();
  const currentValue =
    select === "semester" ? profile?.semester || "0" : profile?.year || "0";
  const updated = snapshot ? timeAgo(snapshot.updatedAt) : "";
  const schoolYear = profile?.year || "0";
  const semester =
    semesters.find((option) => option.value === profile?.semester)?.label ??
    "All Semesters";

  async function change(value: string) {
    if (!select) return;
    setFilterBusy(true);
    setFilterError("");
    try {
      await updatePreference(select, value);
      setSelect(undefined);
    } catch (problem) {
      setFilterError(message(problem));
    } finally {
      setFilterBusy(false);
    }
  }

  return (
    <main>
      <DashboardHeader
        name={profile?.name}
        schoolYear={schoolYear}
        semester={semester}
        offline={offline}
        onSelectYear={() => {
          setFilterError("");
          setSelect("year");
        }}
        onSelectSemester={() => {
          setFilterError("");
          setSelect("semester");
        }}
      />

      <div className={styles.body}>
        <LaunchBanner
          to="/seats"
          icon="grid-outline"
          title="Exam Seating"
          subtitle="Find your exam room and estimated seat"
          className={styles.seatingLaunch}
        />
        {offline && (
          <Notice>
            {snapshot
              ? "Offline. Showing your saved attendance."
              : "Reconnect to load attendance."}
          </Notice>
        )}
        {!offline && reportError && <Notice error>{reportError}</Notice>}
        {!snapshot && !offline && reportError && (
          <ActionButton type="button" onClick={() => void reload()}>
            Retry
          </ActionButton>
        )}
        {!snapshot && loading && <DashboardSkeleton />}
        {!snapshot && !loading && (
          <Link className={actionClasses({ variant: "outline" })} to="/ktu">
            <Icon name="school-outline" /> KTU Results
          </Link>
        )}
        {snapshot && (
          <>
            <OverallCard
              overall={overall}
              subjectCount={rows.length}
              updated={updated}
              groups={groups}
              loading={loading}
              offline={offline}
              onReload={() => void reload()}
            />

            <div
              className={styles.displayFilters}
              aria-label="Attendance status"
            >
              <Chip
                className={styles.displayChip}
                aria-pressed={filter === "all"}
                onClick={() => setFilter("all")}
              >
                All
              </Chip>
              {statusKeys.map((key) => (
                <Chip
                  key={key}
                  tone={key}
                  className={styles.displayChip}
                  aria-pressed={filter === key}
                  onClick={() => setFilter(key)}
                >
                  {groups[key].length} {statuses[key].label}
                </Chip>
              ))}
            </div>
            {rows.length === 0 && (
              <Notice>No attendance is available for these filters.</Notice>
            )}
            {filter !== "all" &&
              rows.length > 0 &&
              groups[filter].length === 0 && (
                <Notice>No subjects in this group.</Notice>
              )}
            {statusKeys
              .filter((key) => filter === "all" || key === filter)
              .map(
                (key) =>
                  groups[key].length > 0 && (
                    <section
                      className={cx(styles.section, toneClass(key))}
                      key={key}
                    >
                      <h2 className={ui.statusText}>
                        <Icon name={statuses[key].icon} size={18} />{" "}
                        {statuses[key].heading}
                      </h2>
                      {groups[key].map(({ subject, stats }) => (
                        <SubjectCard
                          key={subject.id}
                          subject={subject}
                          stats={stats}
                        />
                      ))}
                    </section>
                  ),
              )}
          </>
        )}
      </div>
      {select && (
        <PreferenceSheet
          kind={select}
          options={options}
          currentValue={currentValue}
          busy={filterBusy}
          error={filterError}
          onSelect={(value) => void change(value)}
          onClose={() => {
            if (!filterBusy) setSelect(undefined);
          }}
        />
      )}
    </main>
  );
}
