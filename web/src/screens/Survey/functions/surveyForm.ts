import type { SurveyStartData } from "@bunkmate/core/api-types";

export interface Answer {
  choiceId: number | null;
  text: string;
}

export const emptyAnswer: Answer = { choiceId: null, text: "" };

export function isAnswered(answer?: Answer): boolean {
  return Boolean(answer && (answer.choiceId !== null || answer.text.trim()));
}

type SurveyQuestion = SurveyStartData["questionsChoices"][number];

/** Applies a chosen choice label or descriptive fallback across all matching questions. */
export function applyQuickFill(
  questions: SurveyQuestion[],
  current: Record<number, Answer>,
  choiceName: string,
): Record<number, Answer> {
  const next = { ...current };
  for (const question of questions) {
    const match = question.choices.find((choice) => choice.name === choiceName);
    if (!question.choices.length)
      next[question.id] = { choiceId: null, text: choiceName };
    else if (match)
      next[question.id] = {
        ...emptyAnswer,
        ...next[question.id],
        choiceId: match.id,
      };
  }
  return next;
}

/** Converts answered survey items into the API submission payload format. */
export function collectSurveyResponses(
  questions: SurveyQuestion[],
  answers: Record<number, Answer>,
) {
  return questions.flatMap((question) => {
    const answer = answers[question.id];
    return isAnswered(answer)
      ? [
          {
            course_id: null,
            teacher_id: null,
            survey_question_id: question.id,
            survey_choice_id: answer.choiceId,
            answer: answer.text.trim(),
          },
        ]
      : [];
  });
}
