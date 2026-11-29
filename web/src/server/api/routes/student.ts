import { studentRequests } from "@bunkmate/core/student-api";
import { Hono } from "hono";
import { forwardJson, readJsonBody, requireTextField } from "../http";
import {
  protectPaths,
  rejectOtherMethods,
  requireAccountHeader,
  requireSession,
} from "../middleware";
import { withStudentSession } from "../session-store";
import { fetchUpstreamProfile } from "../student-client";
import { UpstreamError, type AppEnv } from "../types";

/** Authenticated upstream student portal routes (attendance, alerts, surveys, assignments, preferences). */
export const studentRoutes = new Hono<AppEnv>();

const studentPaths = [
  "/attendance",
  "/alerts",
  "/surveys",
  "/surveys/:id{[0-9]{1,12}}/start",
  "/surveys/:id{[0-9]{1,12}}/submit",
  "/assignments",
  "/assignments/:id{[0-9]{1,12}}",
  "/preferences",
] as const;

protectPaths(studentRoutes, studentPaths, requireSession, requireAccountHeader);

function parseSurveyAnswers(data: Record<string, unknown>) {
  if (
    !Array.isArray(data.studfbsurveyanswers) ||
    data.studfbsurveyanswers.length > 300
  ) {
    throw new UpstreamError(400, "The survey responses are invalid.");
  }
  return data.studfbsurveyanswers.map((answer: unknown) => {
    if (!answer || typeof answer !== "object")
      throw new UpstreamError(400, "A survey response is invalid.");
    const {
      survey_question_id,
      survey_choice_id,
      answer: text,
    } = answer as Record<string, unknown>;
    const invalidQuestion =
      typeof survey_question_id !== "number" ||
      !Number.isSafeInteger(survey_question_id);
    const invalidChoice =
      survey_choice_id !== null &&
      (typeof survey_choice_id !== "number" ||
        !Number.isSafeInteger(survey_choice_id));
    if (
      invalidQuestion ||
      invalidChoice ||
      typeof text !== "string" ||
      text.length > 1500
    ) {
      throw new UpstreamError(400, "A survey response is invalid.");
    }
    return {
      survey_question_id,
      survey_choice_id,
      answer: text,
      course_id: null,
      teacher_id: null,
    };
  });
}

studentRoutes.get("/attendance", (c) =>
  withStudentSession(c, async (token) =>
    forwardJson(
      await c.get("upstream")(studentRequests.detailedAttendance(), token),
    ),
  ),
);

studentRoutes.get("/alerts", (c) =>
  withStudentSession(c, async (token) =>
    forwardJson(await c.get("upstream")(studentRequests.alerts(), token)),
  ),
);

studentRoutes.get("/surveys", (c) =>
  withStudentSession(c, async (token) =>
    forwardJson(await c.get("upstream")(studentRequests.surveys(), token)),
  ),
);

studentRoutes.post("/surveys/:id{[0-9]{1,12}}/start", (c) =>
  withStudentSession(c, async (token) =>
    forwardJson(
      await c.get("upstream")(
        studentRequests.startSurvey(c.req.param("id")),
        token,
      ),
    ),
  ),
);

studentRoutes.post("/surveys/:id{[0-9]{1,12}}/submit", (c) =>
  withStudentSession(c, async (token) => {
    const answers = parseSurveyAnswers(await readJsonBody(c.req.raw, 128_000));
    await c.get("upstream")(
      studentRequests.submitSurvey(c.req.param("id"), answers),
      token,
    );
    return c.json({ ok: true });
  }),
);

studentRoutes.get("/assignments", (c) =>
  withStudentSession(c, async (token) =>
    forwardJson(await c.get("upstream")(studentRequests.assignments(), token)),
  ),
);

studentRoutes.get("/assignments/:id{[0-9]{1,12}}", (c) =>
  withStudentSession(c, async (token) => {
    const id = c.req.param("id");
    const upstream = c.get("upstream");
    const [questions, answers, groups] = await Promise.all([
      upstream(studentRequests.assignmentQuestions(id), token).then(
        (response) => response.json(),
      ),
      upstream(studentRequests.assignmentAnswers(id), token).then((response) =>
        response.json(),
      ),
      upstream(studentRequests.assignmentGroups(id), token).then((response) =>
        response.json(),
      ),
    ]);
    return c.json({ questions, answers, groups });
  }),
);

studentRoutes.post("/preferences", (c) =>
  withStudentSession(c, async (token) => {
    const data = await readJsonBody(c.req.raw);
    const field = data.field;
    const value = requireTextField(data, "value", 16);
    if (field !== "year" && field !== "semester")
      throw new UpstreamError(400, "Choose a valid filter.");
    const validValue =
      field === "year"
        ? /^(0|\d{4}-\d{2})$/.test(value)
        : ["0", "odd", "even"].includes(value);
    if (!validValue) throw new UpstreamError(400, "Choose a valid filter.");

    const upstream = c.get("upstream");
    if (field === "year") await upstream(studentRequests.setYear(value), token);
    else await upstream(studentRequests.setSemester(value), token);

    return c.json(await fetchUpstreamProfile(upstream, token));
  }),
);

rejectOtherMethods(studentRoutes, studentPaths);
