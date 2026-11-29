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
  SESSION_COOKIE,
  activateSession,
  deleteSessions,
  findSession,
  readSavedSessions,
  unsealSessionToken,
  writeSavedSessionsCookie,
} from "../session-store";
import { fetchUpstreamProfile, parseAccount } from "../student-client";
import { UpstreamError, type AppEnv } from "../types";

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
        ? parseAccount(stored.profile)
        : null;
    }),
  );
  return c.json([parseAccount(session.profile), ...profiles.filter(Boolean)]);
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
  let profile: Profile;
  try {
    const token = await unsealSessionToken(selected, c.env);
    profile = await fetchUpstreamProfile(c.get("upstream"), token);
  } catch (error) {
    if (error instanceof UpstreamError && error.status === 401) {
      await deleteSessions(c.env, [selected.id_hash]);
      await writeSavedSessionsCookie(c, remaining);
      return c.json({ message: "Sign in to that student account again." }, 404);
    }
    throw error;
  }

  const current = getCookie(c, SESSION_COOKIE);
  if (current) remaining.unshift({ id: session.account_id, value: current });
  await activateSession(c, entry.value, selected, remaining);
  return c.json(profile);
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
  await deleteSessions(c.env, [selected.id_hash]);
  await writeSavedSessionsCookie(c, remaining);
  return c.json({ ok: true });
});

rejectOtherMethods(accountRoutes, accountPaths);
