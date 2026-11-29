import type { SurveyStartData } from "@bunkmate/core/api-types";
import { cx } from "../../../../components/functions/cx";
import { ui } from "../../../../components/Ui";
import { emptyAnswer, type Answer } from "../../functions/surveyForm";
import styles from "./SurveyQuestionCard.module.css";

type SurveyQuestion = SurveyStartData["questionsChoices"][number];

/** Single survey question card supporting multiple-choice radios and optional descriptive text. */
export function SurveyQuestionCard({
  question,
  answer = emptyAnswer,
  onChange,
}: {
  question: SurveyQuestion;
  answer?: Answer;
  onChange: (change: Partial<Answer>) => void;
}) {
  const titleId = `survey-question-${question.id}`;

  return (
    <section
      className={cx(ui.surface, styles.question, ui.stack)}
      aria-labelledby={titleId}
    >
      <h3 id={titleId}>
        <span>Q{question.question_no}</span>
        <span>
          {question.name}
          {question.answer_required ? <em aria-label="Required"> *</em> : null}
        </span>
      </h3>
      {question.choices.length > 0 && (
        <div className={ui.stack} role="radiogroup" aria-labelledby={titleId}>
          {question.choices.map((choice) => (
            <label className={styles.choice} key={choice.id}>
              <input
                type="radio"
                name={`choice-${question.id}`}
                checked={answer.choiceId === choice.id}
                onChange={() => onChange({ choiceId: choice.id })}
              />
              {choice.name}
            </label>
          ))}
        </div>
      )}
      {question.allow_descriptive || !question.choices.length ? (
        <label>
          Type in Your Answer
          <textarea
            rows={3}
            placeholder="Enter your comments here…"
            maxLength={1500}
            value={answer.text}
            onChange={(event) => onChange({ text: event.target.value })}
          />
        </label>
      ) : null}
    </section>
  );
}
