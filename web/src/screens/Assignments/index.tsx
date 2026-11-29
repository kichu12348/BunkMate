import { Link } from "@tanstack/react-router";
import { useApp } from "../../client/app-state";
import { useResource } from "../../client/use-resource";
import { cx } from "../../components/functions/cx";
import {
  ActionButton,
  Badge,
  Icon,
  iconButtonClasses,
  Notice,
  Spinner,
  StateView,
  ui,
} from "../../components/Ui";
import { AssignmentCard } from "./components/AssignmentCard";
import type { Assignment } from "./functions/assignments";
import styles from "./Assignments.module.css";

/** Subject-filtered list of assignments, quizzes, exams, and projects. */
export function Assignments({ subjectId }: { subjectId: string }) {
  const { snapshot } = useApp();
  const { data, error, retry } = useResource<Assignment[]>("assignments");
  const rows = data?.filter((assignment) =>
    assignment.course?.some((course) => String(course.id) === subjectId),
  );
  const subject = snapshot?.subjects.find((item) => item.id === subjectId);

  return (
    <main>
      <header className={styles.header}>
        <div className={ui.inline}>
          <Link
            className={iconButtonClasses(styles.backButton)}
            to="/subjects/$subjectId"
            params={{ subjectId }}
            aria-label="Back to subject"
          >
            <Icon name="chevron-back" size={24} />
          </Link>
          <h1>Assignments</h1>
        </div>
        {subject && (
          <p>
            Assignments for {subject.name} ({subject.code})
          </p>
        )}
        {rows && (
          <Badge tone="accent">
            {rows.length} {rows.length === 1 ? "Assignment" : "Assignments"}
          </Badge>
        )}
      </header>
      <div className={cx(ui.screenBody, ui.stack)}>
        {!rows &&
          (error ? (
            <>
              <Notice error>{error}</Notice>
              <ActionButton type="button" onClick={retry}>
                Retry
              </ActionButton>
            </>
          ) : (
            <Spinner label="Loading" />
          ))}
        {rows?.length === 0 && (
          <StateView
            icon="document-text-outline"
            iconSize={64}
            title="No Assignments"
            description="There are no assignments for this subject at the moment."
          />
        )}
        {rows?.map((row) => (
          <AssignmentCard key={row.id} assignment={row} subjectId={subjectId} />
        ))}
      </div>
    </main>
  );
}
