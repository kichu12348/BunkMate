import { Link } from "@tanstack/react-router";
import { useResource } from "../../client/use-resource";
import { cx } from "../../components/functions/cx";
import {
  ActionButton,
  Icon,
  iconButtonClasses,
  Notice,
  Spinner,
  ui,
} from "../../components/Ui";
import { PerformanceCard } from "./components/PerformanceCard";
import { QuestionCard } from "./components/QuestionCard";
import {
  computeAssignmentTotals,
  type AssignmentDetail,
} from "./functions/scoring";
import styles from "./AssignmentDetails.module.css";

/** Detailed assignment performance breakdown and question-by-question answers view. */
export function AssignmentDetails({
  assignmentId,
  name,
  subject,
}: {
  assignmentId: string;
  name?: string;
  subject?: string;
}) {
  const { data, error, retry } = useResource<AssignmentDetail>(
    `assignments/${assignmentId}`,
  );
  const summary = data ? computeAssignmentTotals(data) : undefined;
  const questions = data?.questions ?? [];

  return (
    <main>
      <header className={styles.header}>
        {subject ? (
          <Link
            className={iconButtonClasses()}
            to="/assignments/$subjectId"
            params={{ subjectId: subject }}
            aria-label="Back to assignments"
          >
            <Icon name="chevron-back" size={24} />
          </Link>
        ) : (
          <Link
            to="/"
            className={iconButtonClasses()}
            aria-label="Back to Home"
          >
            <Icon name="chevron-back" size={24} />
          </Link>
        )}
        <h1>{name || "Assignment Details"}</h1>
      </header>
      <div className={cx(ui.screenBody, ui.stack)}>
        {!data &&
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
        {summary && (
          <PerformanceCard
            score={summary.score}
            maximum={summary.maximum}
            percentage={summary.percentage}
          />
        )}
        {data && questions.length === 0 && (
          <Notice>No questions available.</Notice>
        )}
        {questions.map((question) => (
          <QuestionCard
            key={question.id}
            question={question}
            answer={summary?.answers.get(question.id)}
          />
        ))}
      </div>
    </main>
  );
}
