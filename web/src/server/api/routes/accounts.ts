import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import type { Profile } from "../../../domain/models";
import { readJsonBody, requireTextField } from "../http";
import {
  protectPaths,
  rejectOtherMethods,
  requireAccountHeader,
  requireSession,
} from "../middleware";
import {
  KTU_COOKIE,
  SESSION_COOKIE,
  clearHostCookie,
  findSession,
  readSavedSessions,
  setHostCookie,
  writeSavedSessionsCookie,
} from "../session-store";
import type { AppEnv } from "../types";

/** Multi-account listing, switching, and removal routes mounted at `/api/accounts`. */
export const accountRoutes = new Hono<AppEnv>();

const accountPaths = ["/", "/switch", "/remove"] as const;
protectPaths(accountRoutes, accountPaths, requireSession, requireAccountHeader);

accountRoutes.get("/", async (c) => {
  const session = c.get("session");
  const profiles = await Promise.all(
    (await readSavedSessions(c)).map(async (entry) => {
      const stored = await findSession(entry.value, c.env);
      return stored && stored.account_id === entry.id
        ? (JSON.parse(stored.profile) as Profile)
        : null;
    }),
  );
  return c.json([JSON.parse(session.profile), ...profiles.filter(Boolean)]);
});

accountRoutes.post("/switch", async (c) => {
  const session = c.get("session");
  const accountId = requireTextField(
    await readJsonBody(c.req.raw),
    "account",
    40,
  );
  const accounts = await readSavedSessions(c);
  const entry = accounts.find((item) => item.id === accountId);
  const selected = entry ? await findSession(entry.value, c.env) : null;
  if (!entry || !selected || selected.account_id !== accountId) {
    return c.json({ message: "Sign in to that student account again." }, 404);
  }

  const remaining = accounts.filter((item) => item.id !== accountId);
  const current = getCookie(c, SESSION_COOKIE);
  if (current) remaining.unshift({ id: session.account_id, value: current });
  const age = Math.max(
    0,
    Math.floor((selected.expires_at - Date.now()) / 1000),
  );

  setHostCookie(c, SESSION_COOKIE, entry.value, age);
  await writeSavedSessionsCookie(c, remaining.slice(0, 4));
  clearHostCookie(c, KTU_COOKIE);
  return c.json(JSON.parse(selected.profile));
});

accountRoutes.post("/remove", async (c) => {
  const accountId = requireTextField(
    await readJsonBody(c.req.raw),
    "account",
    40,
  );
  const accounts = await readSavedSessions(c);
  const entry = accounts.find((item) => item.id === accountId);
  const selected = entry ? await findSession(entry.value, c.env) : null;
  if (!entry || !selected || selected.account_id !== accountId) {
    return c.json({ message: "Sign in to that student account again." }, 404);
  }

  const remaining = accounts.filter((item) => item.id !== accountId);
  await c.env.SESSIONS.prepare("DELETE FROM sessions WHERE id_hash = ?")
    .bind(selected.id_hash)
    .run();
  await writeSavedSessionsCookie(c, remaining);
  return c.json({ ok: true });
});

rejectOtherMethods(accountRoutes, accountPaths);
