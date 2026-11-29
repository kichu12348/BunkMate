import { useEffect, useState, type FormEvent } from "react";
import type { SurveyStartData } from "@bunkmate/core/api-types";
import { Link, useNavigate } from "@tanstack/react-router";
import { api, message } from "../../client/api";
import { useApp } from "../../client/app-state";
import { cx } from "../../components/functions/cx";
import {
  ActionButton,
  Icon,
  iconButtonClasses,
  Notice,
  StateView,
  ui,
} from "../../components/Ui";
import { SurveyDialogs } from "./components/SurveyDialogs";
import { SurveyQuestionCard } from "./components/SurveyQuestionCard";
import {
  applyQuickFill,
  collectSurveyResponses,
  emptyAnswer,
  isAnswered,
  type Answer,
} from "./functions/surveyForm";
import styles from "./Survey.module.css";

/** Active survey attempt route screen keyed by account and survey ID. */
export function Survey({ surveyId }: { surveyId: string }) {
  const { profile } = useApp();
  return profile ? (
    <SurveyForm
      key={`${profile.id}:${surveyId}`}
      surveyId={surveyId}
      account={profile.id}
    />
  ) : null;
}

function SurveyForm({
  surveyId,
  account,
}: {
  surveyId: string;
  account: string;
}) {
  const navigate = useNavigate();
  const [survey, setSurvey] = useState<SurveyStartData>();
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [answers, setAnswers] = useState<Record<number, Answer>>({});
  const [bulk, setBulk] = useState("");
  const [submitDialog, setSubmitDialog] = useState<"review" | "complete">();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    api<SurveyStartData>(
      `surveys/${surveyId}/start`,
      {},
      controller.signal,
      account,
    )
      .then((data) => {
        if (!controller.signal.aborted) setSurvey(data);
      })
      .catch((problem) => {
        if (!controller.signal.aborted) setLoadError(message(problem));
      });
    return () => controller.abort();
  }, [account, surveyId, attempt]);

  const info = survey?.studFBSurvey;
  const questions = survey?.questionsChoices ?? [];
  const count = questions.filter((question) =>
    isAnswered(answers[question.id]),
  ).length;
  const progress = questions.length
    ? Math.round((count * 100) / questions.length)
    : 0;
  const options = [
    ...new Set(
      questions.flatMap((question) =>
        question.choices.map((choice) => choice.name),
      ),
    ),
  ].sort();

  function update(questionId: number, change: Partial<Answer>) {
    setAnswers((current) => ({
      ...current,
      [questionId]: { ...(current[questionId] ?? emptyAnswer), ...change },
    }));
    setError("");
  }

  function quickFill(name: string) {
    setBulk(name);
    if (!name) return;
    const next = applyQuickFill(questions, answers, name);
    setAnswers(next);
    setError("");
    if (questions.every((question) => isAnswered(next[question.id])))
      setSubmitDialog("review");
  }

  async function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (!survey || busy) return;
    setSubmitDialog(undefined);
    setError("");
    const missing = questions.find(
      (question) =>
        question.answer_required && !isAnswered(answers[question.id]),
    );
    if (missing) {
      setError(
        `Please answer question ${missing.question_no}: ${missing.name}`,
      );
      document
        .getElementById(`survey-question-${missing.id}`)
        ?.scrollIntoView({ block: "center" });
      return;
    }
    const responses = collectSurveyResponses(questions, answers);
    setBusy(true);
    try {
      await api(
        `surveys/${surveyId}/submit`,
        { studfbsurveyanswers: responses },
        undefined,
        account,
      );
      setSubmitDialog("complete");
    } catch (problem) {
      setError(message(problem));
    } finally {
      setBusy(false);
    }
  }

  const back = () => {
    void navigate({ to: "/surveys", replace: true });
  };

  return (
    <main>
      <div className={styles.top}>
        <header className={styles.header}>
          <Link
            className={iconButtonClasses(styles.backButton)}
            to="/surveys"
            aria-label="Back to Surveys"
          >
            <Icon name="chevron-back" size={24} />
          </Link>
          <div>
            <h1>{info?.name ?? "Survey"}</h1>
            {info && (
              <p>
                {[info.academic_year, info.survey_type]
                  .filter(Boolean)
                  .join(" • ")}
              </p>
            )}
          </div>
        </header>
        {survey && (
          <div className={styles.progress}>
            <progress max={100} value={progress} aria-label="Survey progress" />
            <p>{progress}% Complete</p>
          </div>
        )}
      </div>
      {loadError && (
        <StateView
          role="alert"
          icon="alert-circle-outline"
          iconSize={48}
          tone="danger"
          title="Error Loading Survey"
          description={loadError}
          actionLabel="Retry"
          onAction={() => {
            setLoadError("");
            setAttempt((previous) => previous + 1);
          }}
        />
      )}
      {!loadError && !survey && (
        <StateView role="status" loading description="Loading survey…" />
      )}
      {info && (
        <>
          <section className={styles.intro}>
            <h2>{info.name}</h2>
            {info.summary && <p>{info.summary}</p>}
            <div className={styles.info}>
              <span className={styles.meta}>
                <Icon name="time-outline" size={16} />
                {info.time_required
                  ? `${info.time_required} minutes`
                  : "No time limit"}
              </span>
              <span className={styles.meta}>
                <Icon name="shield-outline" size={16} />
                {info.is_anonymous ? "Anonymous" : "Not Anonymous"}
              </span>
            </div>
          </section>
          {Boolean(survey.surveyCourceTeachers?.length) && (
            <section className={cx(styles.teachers, ui.stack)}>
              <h2>Course &amp; Teacher Information</h2>
              {survey.surveyCourceTeachers.map(({ id, course, teacher }) => (
                <div className={ui.surface} key={id}>
                  {course && (
                    <h3>
                      {course.name} ({course.code})
                    </h3>
                  )}
                  {teacher && (
                    <p className={ui.muted}>
                      {teacher.first_name} {teacher.last_name}
                    </p>
                  )}
                </div>
              ))}
            </section>
          )}
          <form className={cx(styles.form, ui.stack)} onSubmit={submit}>
            <h2>Survey Questions</h2>
            {options.length > 0 && (
              <section className={cx(ui.surface, ui.stack, styles.formCard)}>
                <h3>Quick Fill All Questions</h3>
                <p className={ui.muted}>
                  Select a response to apply to all questions at once
                </p>
                <select
                  aria-label="Quick fill response"
                  value={bulk}
                  onChange={(event) => quickFill(event.target.value)}
                >
                  <option value="" disabled>
                    Select a response for all questions
                  </option>
                  {options.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </section>
            )}
            {!!error && <Notice error>{error}</Notice>}
            {questions.map((question) => (
              <SurveyQuestionCard
                key={question.id}
                question={question}
                answer={answers[question.id]}
                onChange={(change) => update(question.id, change)}
              />
            ))}
            {!questions.length && (
              <Notice>No questions were returned for this survey.</Notice>
            )}
            <ActionButton disabled={busy || !questions.length}>
              <Icon name="checkmark-circle-outline" />
              {busy ? "Submitting…" : "Submit Survey"}
            </ActionButton>
          </form>
        </>
      )}
      <SurveyDialogs
        dialog={submitDialog}
        busy={busy}
        onSubmit={() => void submit()}
        onDismissReview={() => setSubmitDialog(undefined)}
        onDone={back}
      />
    </main>
  );
}
