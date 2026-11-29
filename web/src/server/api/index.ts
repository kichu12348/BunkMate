import { Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { CampusError } from "../campus";
import { SeatingError } from "../exam-seating";
import { enforceMethodAndOrigin, securityHeaders } from "./middleware";
import { accountRoutes } from "./routes/accounts";
import { authRoutes } from "./routes/auth";
import { forumRoutes } from "./routes/forum";
import { ktuRoutes } from "./routes/ktu";
import { publicRoutes } from "./routes/public";
import { seatingRoutes } from "./routes/seating";
import { studentRoutes } from "./routes/student";
import { UpstreamError, type AppEnv, type Env } from "./types";

export type { Env };

/** Hono router composition root for all `/api/*` endpoints. */
export const apiApp = new Hono<AppEnv>().basePath("/api");

apiApp.use("*", securityHeaders, enforceMethodAndOrigin);

apiApp.route("/", publicRoutes);
apiApp.route("/", authRoutes);
apiApp.route("/accounts", accountRoutes);
apiApp.route("/exam-seating", seatingRoutes);
apiApp.route("/ktu", ktuRoutes);
apiApp.route("/forum", forumRoutes);
apiApp.route("/", studentRoutes);

apiApp.notFound((c) =>
  c.json({ message: "This endpoint was not found." }, 404),
);

apiApp.onError((error, c) => {
  if (
    error instanceof UpstreamError ||
    error instanceof CampusError ||
    error instanceof SeatingError
  ) {
    return c.json(
      { message: error.message },
      error.status as ContentfulStatusCode,
    );
  }
  console.error("BunkMate API request failed", {
    path: c.req.path,
    method: c.req.method,
    error: error instanceof Error ? error.name : "Error",
  });
  return c.json(
    { message: "BunkMate could not complete the request. Please try again." },
    500,
  );
});

/** Dispatches a Worker `/api/*` request through the Hono router. */
export function handleApi(
  request: Request,
  env: Env,
  path?: string,
): Promise<Response> | Response {
  if (path && new URL(request.url).pathname !== path) {
    const url = new URL(request.url);
    url.pathname = path;
    request = new Request(url, request);
  }
  return apiApp.fetch(request, env);
}
