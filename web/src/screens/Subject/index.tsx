import { summarize } from "@bunkmate/core/attendance";
import { Link } from "@tanstack/react-router";
import { useApp } from "../../client/app-state";
import {
  ActionButton,
  actionClasses,
  Icon,
  Notice,
  ScreenHeader,
  Spinner,
  ui,
} from "../../components/Ui";
import { AttendanceCalendar } from "./components/AttendanceCalendar";
import { SubjectOverview } from "./components/SubjectOverview";
import { buildOverviewCards } from "./functions/subjectHelpers";
import styles from "./Subject.module.css";

/** Subject attendance overview, assignments shortcut, and interactive calendar screen. */
export function SubjectScreen({ subjectId }: { subjectId: string }) {
  const { snapshot, schedule, loading, reportError, reload, offline } =
    useApp();
  const subject = snapshot?.subjects.find((course) => course.id === subjectId);

  if (!subject || !snapshot) {
    return (
      <main>
        <ScreenHeader title="Subject Details" back />
        <div className={ui.screenBody}>
          {!snapshot && loading ? (
            <Spinner label="Loading attendance" />
          ) : (
            <Notice error={Boolean(reportError)}>
              {reportError ||
                "This subject is unavailable with the current filters."}
            </Notice>
          )}
          {reportError && !offline && (
            <ActionButton type="button" onClick={() => void reload()}>
              Retry
            </ActionButton>
          )}
        </div>
      </main>
    );
  }

  const lessons = schedule.filter((lesson) => lesson.subjectId === subject.id);
  const stats = summarize(subject, lessons, snapshot.lessons);
  const cards = buildOverviewCards(stats);

  return (
    <main>
      <ScreenHeader title={subject.name} subtitle={subject.code} back />
      <div className={ui.screenBody}>
        {offline && (
          <Notice>Offline. Manual entries are saved on this device.</Notice>
        )}
        <section className={styles.block}>
          <h2>Attendance Overview</h2>
          <SubjectOverview cards={cards} />
        </section>
        <Link
          className={actionClasses({
            variant: "outline",
            className: styles.assignmentsLink,
          })}
          to="/assignments/$subjectId"
          params={{ subjectId }}
        >
          <Icon name="document-text-outline" />
          View Assignments
          <Icon name="chevron-forward" className={styles.assignmentsChevron} />
        </Link>
        <AttendanceCalendar
          key={subjectId}
          subject={subject}
          lessons={lessons}
          blockClassName={styles.block}
        />
      </div>
    </main>
  );
}
