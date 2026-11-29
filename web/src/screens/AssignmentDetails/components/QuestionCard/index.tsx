import { cx } from "../../../../components/functions/cx";
import { ui } from "../../../../components/Ui";
import {
  plainText,
  type AssignmentAnswer,
  type AssignmentQuestion,
} from "../../functions/scoring";
import styles from "./QuestionCard.module.css";

/** Individual assignment question prompt, score, and submitted student answer card. */
export function QuestionCard({
  question,
  answer,
}: {
  question: AssignmentQuestion;
  answer?: AssignmentAnswer;
}) {
  const text =
    question.question?.find((part) => part.type === "text")?.value ??
    question.text;

  return (
    <article className={cx(ui.surface, ui.stack, styles.card)}>
      <div className={ui.spread}>
        <h2>Question {question.number}</h2>
        <span className={ui.muted}>
          {answer?.score ?? "—"}/{question.maximum_mark}
        </span>
      </div>
      {text && <p>{plainText(text)}</p>}
      {answer?.answer && (
        <div className={ui.stack}>
          <strong>Your answer</strong>
          <p>{plainText(answer.answer)}</p>
        </div>
      )}
    </article>
  );
}
