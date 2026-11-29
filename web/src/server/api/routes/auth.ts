import { studentRequests } from "@bunkmate/core/student-api";
import { Hono, type Context } from "hono";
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
  activateSession,
  clearHostCookie,
  deleteSessions,
  findSession,
  loadSession,
  readSavedSessions,
  setHostCookie,
  unsealSessionToken,
  withStudentSession,
  writeSavedSessionsCookie,
} from "../session-store";
import { fetchUpstreamProfile, toAccount } from "../student-client";
import {
  UpstreamError,
  type AppEnv,
  type SavedSession,
  type Session,
} from "../types";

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

  const profile = await fetchUpstreamProfile(upstream, token);
  const sessionId = crypto.randomUUID() + crypto.randomUUID();
  const sessionHash = await sha256Base64(sessionId);

  const queries = [
    c.env.SESSIONS.prepare("INSERT INTO sessions VALUES (?, ?, ?, ?, ?)").bind(
      sessionHash,
      profile.id,
      await sealValue(token, key, sessionHash),
      JSON.stringify(toAccount(profile)),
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

function clearAuthCookies(c: Context<AppEnv>): void {
  clearHostCookie(c, SESSION_COOKIE);
  clearHostCookie(c, KTU_COOKIE);
  clearHostCookie(c, ACCOUNTS_COOKIE);
}

/** Finds the topmost valid saved account to promote when logging out of the active account. */
async function findNextSavedSession(
  c: Context<AppEnv>,
  saved: SavedSession[],
  activeAccountId: string,
  activeCookie: string | undefined,
): Promise<{
  next?: {
    entry: SavedSession;
    selected: Session;
    profile: Profile;
    remaining: SavedSession[];
  };
  staleHashes: string[];
}> {
  const staleHashes: string[] = [];
  for (const entry of saved) {
    if (entry.id === activeAccountId && entry.value !== activeCookie) {
      staleHashes.push(await sha256Base64(entry.value));
    }
  }

  const candidates = saved.filter((entry) => entry.id !== activeAccountId);
  for (let i = 0; i < candidates.length; i++) {
    const entry = candidates[i];
    const selected = await findSession(entry.value, c.env);
    if (!selected || selected.account_id !== entry.id) continue;

    try {
      const token = await unsealSessionToken(selected, c.env);
      const profile = await fetchUpstreamProfile(c.get("upstream"), token);
      return {
        next: {
          entry,
          selected,
          profile,
          remaining: candidates
            .slice(i + 1)
            .filter((item) => item.id !== entry.id),
        },
        staleHashes,
      };
    } catch (error) {
      if (error instanceof UpstreamError && error.status === 401) {
        staleHashes.push(selected.id_hash);
        continue;
      }
      await deleteSessions(c.env, staleHashes);
      const surviving = candidates.slice(i);
      if (surviving.length !== saved.length) {
        await writeSavedSessionsCookie(c, surviving.slice(0, 4));
      }
      throw error;
    }
  }

  return { staleHashes };
}

authRoutes.post("/logout", async (c) => {
  const session = await loadSession(c);
  if (session && c.req.header("X-BunkMate-Account") !== session.account_id) {
    return c.json({ message: "The signed-in account changed." }, 409);
  }

  const saved = await readSavedSessions(c);
  if (!session) {
    const hashes = await Promise.all(
      saved.map((entry) => sha256Base64(entry.value)),
    );
    await deleteSessions(c.env, hashes);
    clearAuthCookies(c);
    return c.json({ ok: true, profile: null });
  }

  const { next, staleHashes } = await findNextSavedSession(
    c,
    saved,
    session.account_id,
    getCookie(c, SESSION_COOKIE),
  );
  await deleteSessions(c.env, [session.id_hash, ...staleHashes]);

  if (next) {
    await activateSession(c, next.entry.value, next.selected, next.remaining);
    return c.json({ ok: true, profile: next.profile });
  }

  clearAuthCookies(c);
  return c.json({ ok: true, profile: null });
});

authRoutes.use("/session", requireSession);
authRoutes.get("/session", (c) =>
  withStudentSession(c, async (token) =>
    c.json(await fetchUpstreamProfile(c.get("upstream"), token)),
  ),
);
authRoutes.all("/session", requireAccountHeader, methodNotAllowed);
