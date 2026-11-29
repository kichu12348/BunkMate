import type { LoginRequest } from "./api-types";

const pathPrefix = "/api/v1/Xcr45_salt";

export function studentApiBase(origin?: string) {
  return (origin?.replace(/\/+$/, "") ?? "") + pathPrefix;
}

const surveyPath = "/studfbsurveys";

export const studentEndpoints = {
  AUTH: {
    LOGIN: "/login",
    LOOKUP: "/login/lookup",
    USER: "/user",
    RESET: {
      OPTIONS: "/password/reset/options",
      REQUEST: "/password/reset/request",
      VERIFY: "/password/reset",
    },
  },
  ATTENDANCE: {
    DETAILED: "/attendancereports/student/detailed",
    SUMMARY: "/attendancereports/student/summary",
  },
  INSTITUTIONS: "/institutions",
  COURSES: "/courses",
  SUBJECTS: "/subjects",
  NOTIFICATIONS: "/user/notifications",
  MY_PROFILE: "/myprofile",
  EXAMS_AND_ASSIGNMENTS: {
    GET: "/exams",
    GET_QUESTIONS: (id: string) =>
      "/exams/" +
      encodeURIComponent(id) +
      "/examquestions?from_view_score=true",
    GET_ANSWERS: (id: string) =>
      "/exams/" + encodeURIComponent(id) + "/institutionuser/examanswers",
    GET_Q_GROUPS: (id: string) =>
      "/examorquestiongroups?exam_id=" + encodeURIComponent(id),
  },
  SET: {
    DEFAULT_YEAR: "/user/setting/default_academic_year",
    DEFAULT_SEMESTER: "/user/setting/default_semester",
  },
  SURVEY: {
    GET: surveyPath,
    DETAIL: (id: number | string) => surveyPath + "/" + encodeURIComponent(id),
    START: (id: number | string) =>
      surveyPath + "/" + encodeURIComponent(id) + "/start",
    SUBMIT: (id: number | string) =>
      surveyPath + "/" + encodeURIComponent(id) + "/studfbsurveyanswer",
    GENERIC_DETAIL: (id: number | string) =>
      "/surveys/" + encodeURIComponent(id),
  },
  INSIGHTS: { LOG: "/insights" },
};

export type StudentRequest =
  | { method: "GET"; url: string; data?: never }
  | { method: "POST"; url: string; data: Record<string, unknown> };

export interface StudentFeedbackAnswer {
  course_id: number | null;
  teacher_id: number | null;
  survey_question_id: number;
  survey_choice_id: number | null;
  answer: string;
}

function get(url: string): StudentRequest {
  return { method: "GET", url };
}

function post(url: string, data: Record<string, unknown>): StudentRequest {
  return { method: "POST", url, data };
}

export const studentRequests = {
  lookup: (username: string) =>
    post(studentEndpoints.AUTH.LOOKUP, { username }),
  login: ({ username, password, stay_logged_in = true }: LoginRequest) =>
    post(studentEndpoints.AUTH.LOGIN, { username, password, stay_logged_in }),
  profile: () => get(studentEndpoints.MY_PROFILE),
  resetOptions: (username: string) =>
    post(studentEndpoints.AUTH.RESET.OPTIONS, { username }),
  requestReset: (username: string, option: "mail" | "sms") =>
    post(studentEndpoints.AUTH.RESET.REQUEST, { username, option }),
  verifyReset: (username: string, otp: string, password: string) =>
    post(studentEndpoints.AUTH.RESET.VERIFY, {
      username,
      otp,
      password,
      password_confirmation: password,
    }),
  detailedAttendance: () => post(studentEndpoints.ATTENDANCE.DETAILED, {}),
  attendanceSummary: () => post(studentEndpoints.ATTENDANCE.SUMMARY, {}),
  alerts: () => get(studentEndpoints.NOTIFICATIONS),
  setYear: (year: string) =>
    post(studentEndpoints.SET.DEFAULT_YEAR, { default_academic_year: year }),
  setSemester: (semester: string) =>
    post(studentEndpoints.SET.DEFAULT_SEMESTER, { default_semester: semester }),
  surveys: () => get(studentEndpoints.SURVEY.GET),
  survey: (id: number | string) => get(studentEndpoints.SURVEY.DETAIL(id)),
  startSurvey: (id: number | string) => get(studentEndpoints.SURVEY.START(id)),
  submitSurvey: (id: number | string, responses: StudentFeedbackAnswer[]) =>
    post(studentEndpoints.SURVEY.SUBMIT(id), {
      studfbsurveyanswers: responses,
    }),
  genericSurvey: (id: number | string) =>
    get(studentEndpoints.SURVEY.GENERIC_DETAIL(id)),
  assignments: () => get(studentEndpoints.EXAMS_AND_ASSIGNMENTS.GET),
  assignmentQuestions: (id: string) =>
    get(studentEndpoints.EXAMS_AND_ASSIGNMENTS.GET_QUESTIONS(id)),
  assignmentAnswers: (id: string) =>
    get(studentEndpoints.EXAMS_AND_ASSIGNMENTS.GET_ANSWERS(id)),
  assignmentGroups: (id: string) =>
    get(studentEndpoints.EXAMS_AND_ASSIGNMENTS.GET_Q_GROUPS(id)),
};
