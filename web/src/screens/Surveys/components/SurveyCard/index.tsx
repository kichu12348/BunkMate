import { Link } from "@tanstack/react-router";
import { cx } from "../../../../components/functions/cx";
import { Badge, Icon, toneClass, ui } from "../../../../components/Ui";
import {
  badgeConfig,
  relativeDate,
  statusOf,
  type SurveySummary,
} from "../../functions/surveyList";
import styles from "./SurveyCard.module.css";

/** Survey summary card with clickable route link for active surveys and preview trigger for upcoming ones. */
export function SurveyCard({
  survey,
  now,
  preview,
}: {
  survey: SurveySummary;
  now: number;
  preview: () => void;
}) {
  const status = statusOf(survey, now);
  const tone = badgeConfig[status];
  const courseExit = survey.survey_type === "course_exit";
  const feedback = survey.survey_type === "student_feedback";

  const body = (
    <>
      <div className={styles.titleRow}>
        <span
          className={cx(
            styles.typeIcon,
            toneClass(courseExit ? "secondary" : "accent"),
          )}
          title={
            courseExit
              ? "Course Exit Survey"
              : feedback
                ? "Student Feedback"
                : "Survey"
          }
        >
          <Icon
            name={
              courseExit
                ? "school-outline"
                : feedback
                  ? "chatbubble-outline"
                  : "document-text-outline"
            }
            size={16}
          />
        </span>
        <h2>{survey.name}</h2>
        <Badge tone={tone.tone} icon={tone.icon}>
          {status}
        </Badge>
      </div>
      {survey.summary && <p className={styles.summary}>{survey.summary}</p>}
      {survey.course && (
        <span className={styles.meta}>
          <Icon name="book-outline" size={14} />
          {survey.course.name} ({survey.course.code})
        </span>
      )}
      {survey.usersubgroup && (
        <span className={styles.meta}>
          <Icon name="people-outline" size={14} />
          {survey.usersubgroup.name}
        </span>
      )}
      <div className={cx(ui.spread, styles.footer)}>
        <div>
          <span>
            {status === "Completed" || status === "Expired" ? status : "Ends"}:
          </span>
          <strong>
            {relativeDate(
              status === "Completed" ? survey.pivot?.end_at : survey.end_at,
              now,
            )}
          </strong>
        </div>
        {survey.time_required ? (
          <span className={styles.meta}>
            <Icon name="timer-outline" size={14} />
            {survey.time_required}
          </span>
        ) : null}
      </div>
    </>
  );

  if (status === "Active") {
    return (
      <Link
        className={styles.card}
        to="/surveys/$surveyId"
        params={{ surveyId: String(survey.id) }}
      >
        {body}
      </Link>
    );
  }
  if (status === "Upcoming") {
    return (
      <article className={styles.card}>
        {body}
        <button
          type="button"
          className={styles.hit}
          aria-label={`${survey.name}, upcoming`}
          onClick={preview}
        />
      </article>
    );
  }
  return <article className={styles.card}>{body}</article>;
}
