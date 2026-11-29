import {
  studentApiBase,
  studentEndpoints,
  studentRequests,
  type StudentRequest,
} from "@bunkmate/core/student-api";
import type { Account, Profile } from "../../domain/models";
import {
  UpstreamError,
  type Env,
  type UpstreamProfile,
  type UpstreamRequester,
} from "./types";

type AuthFailure = "user-agent" | "database" | "session" | "unclassified";

async function classifyAuthFailure(response: Response): Promise<AuthFailure> {
  const type = response.headers
    .get("Content-Type")
    ?.split(";", 1)[0]
    .trim()
    .toLowerCase();
  if (
    !response.body ||
    !(type === "application/json" || type?.endsWith("+json"))
  ) {
    await response.body?.cancel().catch(() => undefined);
    return "unclassified";
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 4096) return "unclassified";
      text += decoder.decode(value, { stream: true });
    }
    const error: unknown = JSON.parse(text + decoder.decode());
    if (!error || typeof error !== "object") return "unclassified";
    const diagnostic = ["message", "error", "exception"]
      .map((key) => (error as Record<string, unknown>)[key])
      .filter((value): value is string => typeof value === "string")
      .join(" ");
    if (/\buser[\s_-]?agent\b/i.test(diagnostic)) return "user-agent";
    if (/\b(?:SQLSTATE|PDOException|QueryException)\b/i.test(diagnostic))
      return "database";
    if (
      /\b(?:SessionException|SessionHandler|TokenException|JWTException)\b/i.test(
        diagnostic,
      )
    )
      return "session";
    return "unclassified";
  } catch {
    return "unclassified";
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

function upstreamReference(headers: Headers): string | undefined {
  const requestId = headers.get("X-Request-ID");
  if (
    requestId &&
    /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(requestId)
  )
    return requestId;
  const ray = headers.get("CF-Ray");
  if (ray && /^[a-f0-9]{16}-[A-Z]{3}$/i.test(ray)) return ray;
}

/** Sends a request to the upstream student API and translates transport/HTTP errors into UpstreamError. */
export async function requestStudentService(
  env: Env,
  request: StudentRequest,
  userAgent: string,
  token?: string,
): Promise<Response> {
  if (!env.BUNKMATE_API_URL)
    throw new UpstreamError(503, "The student service is not configured.");

  let response: Response;
  try {
    response = await fetch(studentApiBase(env.BUNKMATE_API_URL) + request.url, {
      method: request.method,
      headers: {
        Accept: "application/json",
        "User-Agent": userAgent,
        ...(request.data ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: request.data ? JSON.stringify(request.data) : undefined,
      redirect: "manual",
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    throw new UpstreamError(
      502,
      "Could not reach the student service. Please try again.",
    );
  }

  if (response.status >= 300 && response.status < 400) {
    await response.body?.cancel();
    throw new UpstreamError(502, "The student service redirected the request.");
  }

  if (response.status >= 500) {
    const signIn = request.url === studentEndpoints.AUTH.LOGIN;
    if (signIn || request.url === studentEndpoints.MY_PROFILE) {
      const reference = upstreamReference(response.headers);
      const category = await classifyAuthFailure(response);
      console.warn(
        signIn
          ? "Student API sign-in failed"
          : "Student API profile request failed",
        {
          status: response.status,
          category,
          ...(reference ? { reference } : {}),
        },
      );
      const detail = signIn
        ? "The student service returned a server error while signing in."
        : "The student service could not load your profile.";
      throw new UpstreamError(
        502,
        detail +
          (reference ? ` Reference ${reference}.` : " Try again shortly."),
      );
    }
    await response.body?.cancel();
    throw new UpstreamError(
      502,
      "The student service could not complete the request.",
    );
  }

  if (!response.ok) {
    const error = (await response.json().catch(() => null)) as {
      message?: unknown;
      error?: unknown;
    } | null;
    const detail =
      typeof error?.message === "string" && error.message.trim()
        ? error.message
        : error?.error;
    const message =
      typeof detail === "string" && detail.trim()
        ? detail.slice(0, 220)
        : "The student service could not complete the request.";
    throw new UpstreamError(response.status, message);
  }

  return response;
}

/** Normalizes and validates an upstream student profile payload into BunkMate's Profile shape. */
export function toProfile({
  user,
  first_name,
  last_name,
}: UpstreamProfile): Profile {
  if (
    !user ||
    !Number.isSafeInteger(user.id) ||
    typeof user.username !== "string"
  ) {
    throw new UpstreamError(
      502,
      "The student service returned an invalid profile.",
    );
  }
  return {
    id: String(user.id),
    name:
      [first_name, last_name].filter(Boolean).join(" ").trim() || user.username,
    username: user.username,
    year: user.settings?.default_academic_year || "0",
    semester: user.settings?.default_semester || "0",
  };
}

/** Extracts the identity fields persisted for a session without academic filter state. */
export function toAccount({ id, name, username }: Account): Account {
  return { id, name, username };
}

/** Parses a stored session profile JSON payload, stripping any legacy academic filter fields. */
export function parseAccount(raw: string): Account {
  const data = JSON.parse(raw) as Partial<Account>;
  return {
    id: typeof data.id === "string" ? data.id : "",
    name: typeof data.name === "string" ? data.name : "",
    username: typeof data.username === "string" ? data.username : "",
  };
}

/** Fetches the current profile and server-side academic preferences from the upstream student API. */
export async function fetchUpstreamProfile(
  upstream: UpstreamRequester,
  token: string,
): Promise<Profile> {
  const response = await upstream(studentRequests.profile(), token);
  return toProfile((await response.json()) as UpstreamProfile);
}
