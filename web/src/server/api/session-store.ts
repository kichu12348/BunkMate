import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { KtuSession } from "../campus";
import {
  importSessionKey,
  sealValue,
  sha256Base64,
  unsealValue,
} from "./crypto";
import type { AppEnv, Env, SavedSession, Session } from "./types";

export const SESSION_COOKIE = "__Host-bunkmate";
export const KTU_COOKIE = "__Host-bunkmate-ktu";
export const ACCOUNTS_COOKIE = "__Host-bunkmate-accounts";
export const SESSION_LIFETIME_SECONDS = 60 * 60 * 24 * 14;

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
