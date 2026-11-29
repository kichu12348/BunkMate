import type { StudentRequest } from "@bunkmate/core/student-api";
import type { Context, Hono, MiddlewareHandler } from "hono";
import { createMiddleware } from "hono/factory";
import type { Profile } from "../../domain/models";
import { isSeatingAdmin } from "../exam-seating";
import { SESSION_COOKIE, clearHostCookie, loadSession } from "./session-store";
import { requestStudentService } from "./student-client";
import type { AppEnv } from "./types";

/** Attaches Cache-Control and X-Content-Type-Options to HTTP responses without touching 101 WebSockets. */
export const securityHeaders = createMiddleware<AppEnv>(async (c, next) => {
  await next();
  if (c.res.status === 101) return;
  c.res.headers.set("Cache-Control", "no-store");
  c.res.headers.set("X-Content-Type-Options", "nosniff");
});

/** Enforces GET/POST methods, same-origin POST requests, and injects request context variables. */
export const enforceMethodAndOrigin = createMiddleware<AppEnv>(
  async (c, next) => {
    const method = c.req.method;
    if (method !== "GET" && method !== "POST") {
      return c.json({ message: "Method not allowed." }, 405);
    }

    const url = new URL(c.req.url);
    if (method === "POST" && c.req.header("Origin") !== url.origin) {
      return c.json({ message: "Open BunkMate to continue." }, 403);
    }

    const userAgent = c.req.header("User-Agent")?.trim() || "BunkMate Web";
    c.set("url", url);
    c.set("upstream", (description: StudentRequest, token?: string) =>
      requestStudentService(c.env, description, userAgent, token),
    );
    await next();
  },
);

/** Verifies an active BunkMate session cookie and clears stale cookies on 401. */
export const requireSession = createMiddleware<AppEnv>(async (c, next) => {
  const session = await loadSession(c);
  if (!session) {
    clearHostCookie(c, SESSION_COOKIE);
    return c.json({ message: "Sign in to continue." }, 401);
  }
  c.set("session", session);
  await next();
});

/** Verifies that the client's X-BunkMate-Account header matches the active session account. */
export const requireAccountHeader = createMiddleware<AppEnv>(
  async (c, next) => {
    const session = c.get("session");
    if (c.req.header("X-BunkMate-Account") !== session.account_id) {
      return c.json(
        {
          message:
            "The signed-in account changed. Reopen this screen to continue.",
        },
        409,
      );
    }
    await next();
  },
);

/** Restricts admin exam-seating endpoints to configured BUNKMATE_SEATING_ADMINS usernames. */
export function requireSeatingAdmin(
  forbiddenMessage: string,
): MiddlewareHandler<AppEnv> {
  return createMiddleware<AppEnv>(async (c, next) => {
    const profile = JSON.parse(c.get("session").profile) as Profile;
    if (!isSeatingAdmin(c.env.BUNKMATE_SEATING_ADMINS, profile.username)) {
      return c.json({ message: forbiddenMessage }, 403);
    }
    await next();
  });
}

export function methodNotAllowed(c: Context<AppEnv>): Response {
  return c.json({ message: "Method not allowed." }, 405);
}

/** Attaches middleware to specific known paths on a router without intercepting 404 routes. */
export function protectPaths(
  router: Hono<AppEnv>,
  paths: readonly string[],
  ...middlewares: MiddlewareHandler<AppEnv>[]
): void {
  for (const path of paths) {
    router.use(path, ...middlewares);
  }
}

/** Registers 405 Method Not Allowed fallbacks on known paths after specific method handlers. */
export function rejectOtherMethods(
  router: Hono<AppEnv>,
  paths: readonly string[],
): void {
  for (const path of paths) {
    router.all(path, methodNotAllowed);
  }
}
