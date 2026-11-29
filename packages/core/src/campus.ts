import type { Message } from "./api-types";

export const ktuSemesters = ["1", "2", "3", "4", "5", "6", "7", "8"] as const;
export type Semester = (typeof ktuSemesters)[number];

export interface GradeCardResponse {
  semester: Semester;
  sgpa: string;
  totalCredits?: string;
  earnedCredits?: string;
  courses: {
    course: string;
    credits: string;
    grade: string;
    code?: string;
    monthYear?: string;
  }[];
}

export interface GradeCardLoginResponse {
  sessionCookie: string;
  messages: string;
}
export interface GradeCardTokenResponse {
  csrfToken: string;
}

export const ktuService = {
  login: "/login",
  getCsrfToken: "/get-grade-card-token",
  getGradeCard: "/grade-card",
  timeLimit: 420_000,
};

export const forumService = {
  history: (offset: number, limit: number) =>
    "/get-messages/" + offset + "/" + limit,
  socket: "/ws",
};

export function forumIdentity(name: string) {
  return "ABCD_12348_" + name.split(" ").join("_");
}

export function publicImageUrl(value: unknown) {
  if (typeof value !== "string" || value.length > 2048) return;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password)
      return url.href;
  } catch {
    /* Messages can omit images. */
  }
}

export function readForumMessage(value: unknown): Message | undefined {
  if (!value || typeof value !== "object") return;
  const { id, sender_id, sender_name, content, timestamp, image_url } =
    value as Partial<Message>;
  if (
    (typeof id !== "string" && typeof id !== "number") ||
    typeof sender_id !== "string" ||
    typeof sender_name !== "string" ||
    typeof content !== "string" ||
    typeof timestamp !== "string" ||
    Number.isNaN(Date.parse(timestamp))
  )
    return;
  const image = publicImageUrl(image_url);
  if (!content.trim() && !image) return;
  return {
    id: String(id).slice(0, 120),
    sender_id: sender_id.slice(0, 280),
    sender_name: sender_name.slice(0, 180),
    content: content.slice(0, 2000),
    timestamp,
    ...(image ? { image_url: image } : {}),
  };
}
