export interface AssignmentQuestion {
  id: number;
  number: string;
  question?: { type: string; value: string }[];
  text: string | null;
  maximum_mark: string;
  orquestion_group_id: number | null;
}

export interface AssignmentAnswer {
  examquestion_id: number;
  answer: string | null;
  score: string | null;
}

export interface AssignmentDetail {
  assessment?: { id: string | number; name: string };
  questions: AssignmentQuestion[];
  answers: AssignmentAnswer[];
  groups: { id: number; best_of_questions: string }[];
}

/** Strips unsafe HTML tags and extracts readable text content. */
export function plainText(value: string): string {
  const document = new DOMParser().parseFromString(value, "text/html");
  document
    .querySelectorAll("script, style, iframe, object")
    .forEach((element) => element.remove());
  return document.body.textContent?.trim() || value;
}

/** Computes scored and maximum marks accounting for best-of-group OR questions. */
export function computeAssignmentTotals(data: AssignmentDetail): {
  answers: Map<number, AssignmentAnswer>;
  score: number;
  maximum: number;
  percentage: number;
} {
  const answers = new Map(
    data.answers.map((answer) => [answer.examquestion_id, answer]),
  );
  const questions = data.questions ?? [];
  const individual = questions.filter(
    (question) => question.orquestion_group_id == null,
  );
  const grouped = (data.groups ?? []).flatMap((group) =>
    questions
      .filter((question) => question.orquestion_group_id === group.id)
      .sort(
        (a, b) =>
          Number(answers.get(b.id)?.score ?? 0) -
          Number(answers.get(a.id)?.score ?? 0),
      )
      .slice(0, Math.max(0, Number(group.best_of_questions) || 0)),
  );
  const totals = [...individual, ...grouped].reduce(
    (result, question) => {
      result.score += Number(answers.get(question.id)?.score) || 0;
      result.maximum += Number(question.maximum_mark) || 0;
      return result;
    },
    { score: 0, maximum: 0 },
  );
  const percentage = totals.maximum
    ? Math.round((100 * totals.score) / totals.maximum)
    : 0;
  return { answers, score: totals.score, maximum: totals.maximum, percentage };
}
