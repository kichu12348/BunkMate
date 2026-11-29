import { ktuSemesters, ktuService, type Semester } from "@bunkmate/core/campus";
import { Hono } from "hono";
import { CampusError, connectKtu, loadKtuGrades } from "../../campus";
import { importSessionKey, sealValue } from "../crypto";
import { readJsonBody, requireTextField } from "../http";
import {
  protectPaths,
  rejectOtherMethods,
  requireAccountHeader,
  requireSession,
} from "../middleware";
import {
  KTU_COOKIE,
  clearHostCookie,
  readActiveKtuSession,
  setHostCookie,
} from "../session-store";
import type { AppEnv } from "../types";

/** KTU portal session, authentication, and grade card routes mounted at `/api/ktu`. */
export const ktuRoutes = new Hono<AppEnv>();

const ktuPaths = ["/session", "/login", "/logout", "/grades"] as const;
protectPaths(ktuRoutes, ktuPaths, requireSession, requireAccountHeader);

ktuRoutes.get("/session", async (c) => {
  return c.json({
    connected: Boolean(await readActiveKtuSession(c, c.get("session"))),
  });
});

ktuRoutes.post("/login", async (c) => {
  const data = await readJsonBody(c.req.raw);
  const username = requireTextField(data, "username", 100).trim();
  const password = requireTextField(data, "password", 256).trim();
  const result = await connectKtu(c.env.BUNKMATE_KTU_URL, username, password);
  const encrypted = await sealValue(
    JSON.stringify(result),
    await importSessionKey(c.env),
    `ktu:${c.get("session").id_hash}`,
  );
  setHostCookie(c, KTU_COOKIE, encrypted, ktuService.timeLimit / 1000);
  return c.json({ connected: true });
});

ktuRoutes.post("/logout", (c) => {
  clearHostCookie(c, KTU_COOKIE);
  return c.json({ connected: false });
});

ktuRoutes.get("/grades", async (c) => {
  const semester = c.req.query("semester") as Semester;
  if (!ktuSemesters.includes(semester))
    return c.json({ message: "Choose a semester." }, 400);
  const connected = await readActiveKtuSession(c, c.get("session"));
  if (!connected)
    return c.json(
      { message: "Your KTU connection expired. Sign in to KTU again." },
      409,
    );
  try {
    return c.json(
      await loadKtuGrades(c.env.BUNKMATE_KTU_URL, connected, semester),
    );
  } catch (error) {
    if (error instanceof CampusError && [401, 403].includes(error.status)) {
      clearHostCookie(c, KTU_COOKIE);
      return c.json(
        { message: "Your KTU connection expired. Sign in to KTU again." },
        409,
      );
    }
    throw error;
  }
});

rejectOtherMethods(ktuRoutes, ktuPaths);
