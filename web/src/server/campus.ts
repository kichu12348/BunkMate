import {
  forumIdentity,
  forumService,
  ktuService,
  publicImageUrl,
  readForumMessage,
  type GradeCardResponse,
  type Semester,
} from "@bunkmate/core/campus";
import type {
  Response as WorkerResponse,
  WebSocket as WorkerSocket,
} from "@cloudflare/workers-types";
import type { Profile } from "../domain/models";

declare const WebSocketPair: new () => { 0: WorkerSocket; 1: WorkerSocket };
const userAgent = "BunkMate Web";

export class CampusError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function serviceUrl(base: string | undefined, path: string, service: string) {
  let url: URL;
  try {
    url = new URL(base ?? "");
  } catch {
    throw new CampusError(503, service + " is not configured.");
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new CampusError(503, service + " is not configured.");
  }
  url.pathname = url.pathname.replace(/\/$/, "") + path;
  return url;
}

async function serviceJson(
  url: URL,
  service: string,
  body?: object,
): Promise<Record<string, unknown>> {
  try {
    const response = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: {
        Accept: "application/json",
        "User-Agent": userAgent,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20_000),
      redirect: "manual",
    });
    if (!response.ok) {
      await response.body?.cancel();
      if (response.status >= 300 && response.status < 400)
        throw new CampusError(502, service + " redirected the request.");
      if (response.status >= 500)
        console.warn("Campus service request failed", {
          service,
          status: response.status,
        });
      throw new CampusError(
        response.status >= 500 ? 502 : response.status,
        service + " could not complete the request.",
      );
    }
    const value: unknown = await response.json();
    if (value && typeof value === "object" && !Array.isArray(value))
      return value as Record<string, unknown>;
  } catch (error) {
    if (error instanceof CampusError) throw error;
    console.warn("Campus service connection failed", {
      service,
      error: error instanceof Error ? error.name : "Error",
    });
  }
  throw new CampusError(
    502,
    "Could not reach " + service + ". Try again shortly.",
  );
}

function resultString(value: unknown, max = 240): string {
  return typeof value === "string" || typeof value === "number"
    ? String(value).slice(0, max)
    : "";
}

export async function connectKtu(
  base: string | undefined,
  username: string,
  password: string,
) {
  const service = "KTU Results";
  try {
    const login = await serviceJson(
      serviceUrl(base, ktuService.login, service),
      service,
      { username, password },
    );
    const sessionCookie = login.sessionCookie;
    if (
      typeof sessionCookie !== "string" ||
      !sessionCookie ||
      sessionCookie.length > 1600
    ) {
      throw new CampusError(
        422,
        "KTU did not accept the registration number or password.",
      );
    }
    const token = await serviceJson(
      serviceUrl(base, ktuService.getCsrfToken, service),
      service,
      { sessionCookie },
    );
    const csrfToken = token.csrfToken;
    if (typeof csrfToken !== "string" || !csrfToken || csrfToken.length > 512) {
      throw new CampusError(502, "KTU could not start a results session.");
    }
    return {
      sessionCookie,
      csrfToken,
      expires: Date.now() + ktuService.timeLimit,
    };
  } catch (error) {
    if (
      error instanceof CampusError &&
      [400, 401, 403, 422].includes(error.status)
    ) {
      throw new CampusError(
        422,
        "KTU did not accept the registration number or password.",
      );
    }
    throw error;
  }
}

export type KtuSession = Awaited<ReturnType<typeof connectKtu>>;

export async function loadKtuGrades(
  base: string | undefined,
  session: KtuSession,
  semester: Semester,
): Promise<GradeCardResponse> {
  const service = "KTU Results";
  const { sessionCookie, csrfToken } = session;
  const result = await serviceJson(
    serviceUrl(base, ktuService.getGradeCard, service),
    service,
    { sessionCookie, csrfToken, semester },
  );
  if (!Array.isArray(result.courses))
    throw new CampusError(502, "KTU returned an invalid grade card.");
  const courses = result.courses.slice(0, 100).flatMap((item) => {
    if (!item || typeof item !== "object" || !resultString(item.course))
      return [];
    return [
      {
        course: resultString(item.course),
        credits: resultString(item.credits, 12),
        grade: resultString(item.grade, 12),
        code: resultString(item.code, 40),
        monthYear: resultString(item.monthYear, 60),
      },
    ];
  });
  return {
    semester,
    courses,
    sgpa: resultString(result.sgpa, 12),
    totalCredits: resultString(result.totalCredits, 12),
    earnedCredits: resultString(result.earnedCredits, 12),
  };
}

export const forumPageSize = 20;

export async function forumHistory(base: string | undefined, offset: number) {
  const service = "the public forum";
  const data = await serviceJson(
    serviceUrl(base, forumService.history(offset, forumPageSize), service),
    service,
  );
  if (!Array.isArray(data.messages))
    throw new CampusError(
      502,
      "The public forum returned an invalid message list.",
    );
  const page = data.messages.slice(0, forumPageSize);
  return {
    messages: page.map(readForumMessage).filter(Boolean),
    next: page.length === forumPageSize ? offset + forumPageSize : null,
  };
}

export async function findGifs(
  base: string | undefined,
  key: string | undefined,
  query: string,
  customer: string,
) {
  if (!key) throw new CampusError(503, "GIF search is not configured.");
  const endpoint = serviceUrl(base, "", "GIF search");
  endpoint.pathname =
    "/api/v1/" +
    encodeURIComponent(key) +
    "/gifs/" +
    (query ? "search" : "trending");
  endpoint.search = new URLSearchParams({
    page: "1",
    per_page: "18",
    content_filter: "high",
    format_filter: "gif",
    customer_id: customer,
    ...(query ? { q: query } : {}),
  }).toString();
  const { data } = (await serviceJson(endpoint, "GIF search")) as {
    data?: { data?: unknown[] };
  };
  return Array.isArray(data?.data)
    ? data.data.slice(0, 18).flatMap((item) => {
        const gif = item as {
          type?: string;
          slug?: string;
          title?: string;
          file?: {
            sm?: { gif?: { url?: string } };
            md?: { gif?: { url?: string } };
          };
        } | null;
        const url = publicImageUrl(
          gif?.file?.md?.gif?.url ?? gif?.file?.sm?.gif?.url,
        );
        return gif?.type !== "ad" && url
          ? [{ url, title: resultString(gif?.title, 100) || "GIF" }]
          : [];
      })
    : [];
}

function socketPayload(data: unknown) {
  if (typeof data !== "string" || data.length > 8192) return;
  try {
    return JSON.parse(data);
  } catch {
    /* Skip malformed frames. */
  }
}

export async function openForumSocket(
  base: string | undefined,
  profile: Profile,
  isSessionActive: () => Promise<boolean>,
) {
  const url = serviceUrl(base, forumService.socket, "The public forum");
  const upstream = await fetch(url, {
    headers: { Upgrade: "websocket", "User-Agent": userAgent },
    redirect: "manual",
    signal: AbortSignal.timeout(10_000),
  }).catch(() => undefined);
  const remote = (upstream as unknown as WorkerResponse | undefined)?.webSocket;
  if (!remote) {
    await upstream?.body?.cancel().catch(() => undefined);
    throw new CampusError(502, "Could not connect to the public forum.");
  }
  const { 0: client, 1: server } = new WebSocketPair();
  const send = (data: object) => {
    if (server.readyState === 1) server.send(JSON.stringify(data));
  };
  let lastSent = 0;
  let sending = false;
  const close = () => {
    clearTimeout(timeout);
    if (server.readyState === 1) server.close(1000, "Forum connection closed");
    if (remote.readyState === 1) remote.close(1000, "Forum connection closed");
  };
  const timeout = setTimeout(close, 20 * 60_000);
  remote.accept();
  server.accept();
  remote.addEventListener("message", ({ data }) => {
    const item = readForumMessage(socketPayload(data));
    if (item) send({ type: "message", item });
  });
  server.addEventListener("message", async ({ data }) => {
    const value = socketPayload(data);
    const image = publicImageUrl(value?.image);
    const content =
      typeof value?.content === "string"
        ? value.content.trim().slice(0, 2000)
        : "";
    if ((!content && !image) || sending || Date.now() - lastSent < 800) {
      send({
        type: "error",
        message: "Check the message before sending it again.",
      });
      return;
    }
    sending = true;
    try {
      if (!(await isSessionActive()) || remote.readyState !== 1) {
        send({
          type: "error",
          message: "Reconnect to the public forum to send a message.",
        });
        close();
        return;
      }
      const item = {
        id: String(Date.now()),
        sender_id: forumIdentity(profile.name),
        sender_name: profile.name,
        content,
        timestamp: new Date().toISOString(),
        ...(image ? { image_url: image } : {}),
      };
      remote.send(JSON.stringify(item));
      lastSent = Date.now();
      send({ type: "sent", item });
    } catch {
      send({ type: "error", message: "Your message could not be sent." });
    } finally {
      sending = false;
    }
  });
  for (const socket of [remote, server]) {
    socket.addEventListener("close", close);
    socket.addEventListener("error", close);
  }
  return new Response(null, { status: 101, webSocket: client } as ResponseInit);
}
