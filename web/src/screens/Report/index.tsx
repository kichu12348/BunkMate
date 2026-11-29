import { useMemo, useState } from "react";
import { useApp } from "../../client/app-state";
import { DatePicker } from "../../components/DatePicker";
import { longDate } from "../../components/functions/date";
import {
  Icon,
  LaunchBanner,
  Notice,
  SectionHeading,
  Spinner,
} from "../../components/Ui";
import { DateSelector } from "./components/DateSelector";
import { ReportCard } from "./components/ReportCard";
import { buildAbsenteeReport } from "./functions/absenteeReport";
import styles from "./Report.module.css";

/** Printable multi-date absentee report screen with Duty Leave entry point. */
export function Report() {
  const {
    snapshot,
    schedule,
    loading,
    reportError,
    reportDates: dates,
    setReportDates: setDates,
  } = useApp();
  const [calendar, setCalendar] = useState(false);
  const reports = useMemo(
    () => buildAbsenteeReport(snapshot, schedule, dates),
    [dates, schedule, snapshot],
  );

  function select(date: string) {
    setDates(
      dates.includes(date)
        ? dates.length > 1
          ? dates.filter((item) => item !== date)
          : dates
        : [...dates, date],
    );
  }

  return (
    <main>
      <header className={styles.header}>
        <h1>Absentee Report</h1>
      </header>
      <LaunchBanner
        to="/duty-leave"
        icon="document-attach-outline"
        title="Duty Leaves"
        subtitle="Manage your duty leave requests"
        className={styles.launchBanner}
      />
      <DateSelector
        dates={dates}
        onOpenCalendar={() => setCalendar(true)}
        onRemoveDate={(date) => setDates(dates.filter((item) => item !== date))}
      />
      <div className={styles.dates}>
        {reportError && !snapshot && <Notice error>{reportError}</Notice>}
        {loading && !snapshot && (
          <Spinner asStatus label="Loading attendance" />
        )}
        {!reports.length && !loading && (
          <div className={styles.empty}>
            <span className={styles.emptyIcon}>
              <Icon name="checkmark-circle-outline" size={64} />
            </span>
            <h2>All Clear!</h2>
            <p>No absences recorded for the selected dates.</p>
          </div>
        )}
        {reports.map(({ date, subjects }) => (
          <section className={styles.dateSection} key={date}>
            <SectionHeading>{longDate(date)}</SectionHeading>
            {subjects.length ? (
              subjects.map(({ subject, hours }) => (
                <ReportCard key={subject.id} subject={subject} hours={hours} />
              ))
            ) : (
              <div className={styles.dateEmpty}>
                <Icon
                  name="checkmark-circle-outline"
                  size={28}
                  className={styles.dateEmptyIcon}
                />
                No absences on this date
              </div>
            )}
          </section>
        ))}
      </div>
      {!!reports.length && (
        <button
          type="button"
          className={styles.pdfButton}
          aria-label="Print or save report as PDF"
          onClick={() => window.print()}
        >
          <Icon name="document-text-outline" size={24} />
        </button>
      )}
      {calendar && (
        <DatePicker
          selected={dates}
          onSelect={select}
          close={() => setCalendar(false)}
          limitToCurrentMonth
        />
      )}
    </main>
  );
}
