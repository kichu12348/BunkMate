import {
  ktuSemesters,
  type GradeCardResponse,
  type Semester,
} from "@bunkmate/core/campus";
import { cx } from "../../../../components/functions/cx";
import {
  ActionButton,
  Chip,
  Icon,
  Notice,
  ui,
} from "../../../../components/Ui";
import styles from "./SemesterGrades.module.css";

/** Semester selector and grade card breakdown when connected to the KTU portal. */
export function SemesterGrades({
  semester,
  grade,
  busy,
  offline,
  sectionTitleClassName,
  sectionIconClassName,
  onSelectSemester,
  onLoadGrades,
}: {
  semester: Semester;
  grade?: GradeCardResponse;
  busy: boolean;
  offline: boolean;
  sectionTitleClassName?: string;
  sectionIconClassName?: string;
  onSelectSemester: (value: Semester) => void;
  onLoadGrades: () => void;
}) {
  return (
    <>
      <section className={ui.stack}>
        <h2 className={sectionTitleClassName}>
          <Icon name="calendar-outline" className={sectionIconClassName} />
          Semester
        </h2>
        <div className={styles.picker} aria-label="Semester">
          {ktuSemesters.map((value) => (
            <Chip
              key={value}
              disabled={busy}
              className={styles.chip}
              aria-pressed={semester === value}
              onClick={() => onSelectSemester(value)}
            >
              S{value}
            </Chip>
          ))}
        </div>
        <ActionButton
          type="button"
          variant="primary"
          disabled={busy || offline}
          onClick={onLoadGrades}
        >
          <Icon name="cloud-download-outline" />
          {busy ? "Loading…" : `Get Result for Semester ${semester}`}
        </ActionButton>
      </section>
      {grade && (
        <section
          className={cx(ui.surface, ui.stack)}
          aria-label={`Semester ${semester} results`}
        >
          <h2>Semester {semester} results</h2>
          <dl className={styles.summary}>
            {(
              [
                ["SGPA", grade.sgpa],
                ["Credits earned", grade.earnedCredits],
                ["Total credits", grade.totalCredits],
              ] as const
            )
              .filter(([, value]) => Boolean(value))
              .map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
          </dl>
          {grade.courses.length === 0 && (
            <Notice>No course grades are available for this semester.</Notice>
          )}
          <ul className={styles.list}>
            {grade.courses.map((course, index) => (
              <li key={(course.code || course.course) + index}>
                <div>
                  <strong>{course.course}</strong>
                  <p className={ui.muted}>
                    {[
                      course.code,
                      course.credits && `${course.credits} credits`,
                      course.monthYear,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                {course.grade && (
                  <span
                    className={styles.letter}
                    aria-label={`Grade ${course.grade}`}
                  >
                    {course.grade}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
