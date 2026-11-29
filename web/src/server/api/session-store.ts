import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { KtuSession } from "../campus";
import {
  importSessionKey,
  sealValue,
  sha256Base64,
  unsealValue,
} from "./crypto";
import {
  UpstreamError,
  type AppEnv,
  type Env,
  type SavedSession,
  type Session,
} from "./types";

export const SESSION_COOKIE = "__Host-bunkmate";
export const KTU_COOKIE = "__Host-bunkmate-ktu";
export const ACCOUNTS_COOKIE = "__Host-bunkmate-accounts";
export const SESSION_LIFETIME_SECONDS = 60 * 60 * 24 * 365; // one year

export const HOST_COOKIE_OPTIONS = {
  path: "/",
  httpOnly: true,
  secure: true,
  sameSite: "Lax",
} as const;

/** Sets a secure HttpOnly host cookie on the Hono response context. */
export function setHostCookie(
  c: Context<AppEnv>,
  name: string,
  value: string,
  maxAge: number,
): void {
  setCookie(c, name, value, { ...HOST_COOKIE_OPTIONS, maxAge });
}

/** Expires a secure HttpOnly host cookie on the Hono response context. */
export function clearHostCookie(c: Context<AppEnv>, name: string): void {
  deleteCookie(c, name, HOST_COOKIE_OPTIONS);
}

/** Finds an active, non-expired session record in D1 by raw session cookie token. */
export async function findSession(
  value: string | undefined,
  env: Env,
): Promise<Session | null> {
  if (!value || !/^[\w-]{72}$/.test(value)) return null;
  return env.SESSIONS.prepare(
    "SELECT * FROM sessions WHERE id_hash = ? AND expires_at > ?",
  )
    .bind(await sha256Base64(value), Date.now())
    .first<Session>();
}

/** Loads the active session corresponding to the request's primary session cookie. */
export function loadSession(c: Context<AppEnv>): Promise<Session | null> {
  return findSession(getCookie(c, SESSION_COOKIE), c.env);
}

/** Decrypts the bearer upstream API token stored inside a session row. */
export function unsealSessionToken(
  session: Session,
  env: Env,
): Promise<string> {
  return unsealValue(session.token, env, session.id_hash);
}

/** Deletes D1 session records matching the provided session ID hashes. */
export async function deleteSessions(
  env: Env,
  hashes: readonly string[],
): Promise<void> {
  if (!hashes.length) return;
  await env.SESSIONS.batch(
    hashes.map((id) =>
      env.SESSIONS.prepare("DELETE FROM sessions WHERE id_hash = ?").bind(id),
    ),
  );
}

/** Promotes a saved session to the active session cookie and updates saved accounts. */
export async function activateSession(
  c: Context<AppEnv>,
  sessionValue: string,
  selected: Session,
  remaining: SavedSession[],
): Promise<void> {
  const age = Math.max(
    0,
    Math.floor((selected.expires_at - Date.now()) / 1000),
  );
  setHostCookie(c, SESSION_COOKIE, sessionValue, age);
  await writeSavedSessionsCookie(c, remaining.slice(0, 4));
  clearHostCookie(c, KTU_COOKIE);
}

/** Runs an upstream student API action with the active session token and cleans up expired sessions on 401. */
export async function withStudentSession(
  c: Context<AppEnv>,
  action: (token: string) => Promise<Response>,
): Promise<Response> {
  const session = c.get("session");
  try {
    const token = await unsealSessionToken(session, c.env);
    return await action(token);
  } catch (error) {
    if (error instanceof UpstreamError && error.status === 401) {
      await c.env.SESSIONS.prepare("DELETE FROM sessions WHERE id_hash = ?")
        .bind(session.id_hash)
        .run();
      clearHostCookie(c, SESSION_COOKIE);
      return c.json({ message: "Your session expired. Sign in again." }, 401);
    }
    throw error;
  }
}

/** Reads and decrypts the multi-account list stored in the saved accounts cookie. */
export async function readSavedSessions(
  c: Context<AppEnv>,
): Promise<SavedSession[]> {
  const cookie = getCookie(c, ACCOUNTS_COOKIE);
  if (!cookie) return [];
  try {
    const accounts: SavedSession[] = JSON.parse(
      await unsealValue(cookie, c.env, ACCOUNTS_COOKIE),
    );
    return accounts.slice(0, 5);
  } catch {
    return [];
  }
}

/** Encrypts and writes the saved student sessions cookie, or clears it when empty. */
export async function writeSavedSessionsCookie(
  c: Context<AppEnv>,
  accounts: SavedSession[],
  key?: CryptoKey,
): Promise<void> {
  if (!accounts.length) {
    clearHostCookie(c, ACCOUNTS_COOKIE);
    return;
  }
  const sealed = await sealValue(
    JSON.stringify(accounts),
    key ?? (await importSessionKey(c.env)),
    ACCOUNTS_COOKIE,
  );
  setHostCookie(c, ACCOUNTS_COOKIE, sealed, SESSION_LIFETIME_SECONDS);
}

/** Reads and decrypts an unexpired KTU session bound to the active BunkMate session hash. */
export async function readActiveKtuSession(
  c: Context<AppEnv>,
  session: Session,
): Promise<KtuSession | undefined> {
  const cookie = getCookie(c, KTU_COOKIE);
  if (!cookie) return;
  try {
    const data = JSON.parse(
      await unsealValue(cookie, c.env, `ktu:${session.id_hash}`),
    ) as KtuSession;
    if (data.expires > Date.now()) return data;
  } catch {
    // A stale KTU session can be connected again.
  }
}
