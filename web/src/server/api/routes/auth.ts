import { studentRequests } from "@bunkmate/core/student-api";
import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import type { Profile } from "../../../domain/models";
import { importSessionKey, sealValue, sha256Base64 } from "../crypto";
import { readJsonBody, requireTextField } from "../http";
import {
  methodNotAllowed,
  requireAccountHeader,
  requireSession,
} from "../middleware";
import {
  ACCOUNTS_COOKIE,
  KTU_COOKIE,
  SESSION_COOKIE,
  SESSION_LIFETIME_SECONDS,
  clearHostCookie,
  loadSession,
  readSavedSessions,
  setHostCookie,
  writeSavedSessionsCookie,
} from "../session-store";
import { toProfile } from "../student-client";
import { UpstreamError, type AppEnv, type UpstreamProfile } from "../types";

/** Login, logout, and current session profile routes. */
export const authRoutes = new Hono<AppEnv>();

authRoutes.post("/login", async (c) => {
  const data = await readJsonBody(c.req.raw);
  const credentials = {
    username: requireTextField(data, "username").trim(),
    password: requireTextField(data, "password", 512).trim(),
  };
  const previous = await loadSession(c);
  const adding = data.addAccount === true;
  if (
    adding &&
    (!previous || c.req.header("X-BunkMate-Account") !== previous.account_id)
  ) {
    return c.json(
      { message: "Reopen Settings before adding another account." },
      409,
    );
  }

  const saved = await readSavedSessions(c);
  const key = await importSessionKey(c.env);
  const upstream = c.get("upstream");
  const response = await upstream(studentRequests.login(credentials));
  const { access_token: token } = (await response.json()) as {
    access_token?: string;
  };
  if (typeof token !== "string" || !token) {
    throw new UpstreamError(
      502,
      "The student service returned an invalid session.",
    );
  }

  const profileResponse = await upstream(studentRequests.profile(), token);
  const profile: Profile = toProfile(
    (await profileResponse.json()) as UpstreamProfile,
  );
  const sessionId = crypto.randomUUID() + crypto.randomUUID();
  const sessionHash = await sha256Base64(sessionId);

  const queries = [
    c.env.SESSIONS.prepare("INSERT INTO sessions VALUES (?, ?, ?, ?, ?)").bind(
      sessionHash,
      profile.id,
      await sealValue(token, key, sessionHash),
      JSON.stringify(profile),
      Date.now() + SESSION_LIFETIME_SECONDS * 1000,
    ),
    c.env.SESSIONS.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(
      Date.now(),
    ),
  ];

  const accounts = saved.filter(
    (account) =>
      account.id !== profile.id && account.id !== previous?.account_id,
  );
  const previousValue = getCookie(c, SESSION_COOKIE);
  if (
    adding &&
    previous &&
    previousValue &&
    previous.account_id !== profile.id
  ) {
    accounts.unshift({ id: previous.account_id, value: previousValue });
  } else if (previous) {
    queries.push(
      c.env.SESSIONS.prepare("DELETE FROM sessions WHERE id_hash = ?").bind(
        previous.id_hash,
      ),
    );
  }

  const staleEntries = saved
    .filter((item) => item.id === profile.id && item.value !== previousValue)
    .concat(accounts.slice(4));
  for (const entry of staleEntries) {
    queries.push(
      c.env.SESSIONS.prepare("DELETE FROM sessions WHERE id_hash = ?").bind(
        await sha256Base64(entry.value),
      ),
    );
  }

  await c.env.SESSIONS.batch(queries);
  setHostCookie(c, SESSION_COOKIE, sessionId, SESSION_LIFETIME_SECONDS);
  await writeSavedSessionsCookie(c, accounts.slice(0, 4), key);
  clearHostCookie(c, KTU_COOKIE);
  return c.json(profile);
});

authRoutes.post("/logout", async (c) => {
  const session = await loadSession(c);
  if (session && c.req.header("X-BunkMate-Account") !== session.account_id) {
    return c.json({ message: "The signed-in account changed." }, 409);
  }

  const hashes = await Promise.all(
    (await readSavedSessions(c)).map((entry) => sha256Base64(entry.value)),
  );
  if (session) hashes.push(session.id_hash);
  if (hashes.length) {
    await c.env.SESSIONS.batch(
      hashes.map((id) =>
        c.env.SESSIONS.prepare("DELETE FROM sessions WHERE id_hash = ?").bind(
          id,
        ),
      ),
    );
  }

  clearHostCookie(c, SESSION_COOKIE);
  clearHostCookie(c, KTU_COOKIE);
  clearHostCookie(c, ACCOUNTS_COOKIE);
  return c.json({ ok: true });
});

authRoutes.use("/session", requireSession);
authRoutes.get("/session", (c) => c.json(JSON.parse(c.get("session").profile)));
authRoutes.all("/session", requireAccountHeader, methodNotAllowed);
