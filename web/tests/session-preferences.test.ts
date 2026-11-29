import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { handleApi, type Env } from "../src/server/api";
import {
  getOfflineProfile,
  getSnapshot,
  putSnapshot,
  setOfflineProfile,
} from "../src/client/storage";

const origin = "https://web.example";

function createTestEnv() {
  type Row = {
    id_hash: string;
    account_id: string;
    token: string;
    profile: string;
    expires_at: number;
  };
  const rows = new Map<string, Row>();
  const sqlLog: string[] = [];

  const env = {
    BUNKMATE_API_URL: "https://student.example",
    BUNKMATE_FORUM_URL: "https://forum.example",
    BUNKMATE_KTU_URL: "https://ktu.example",
    BUNKMATE_SESSION_KEY: btoa(String.fromCharCode(...new Uint8Array(32))),
    SESSIONS: {
      prepare: (sql: string) => ({
        bind: (...values: unknown[]) => ({
          first: async () => rows.get(String(values[0])) ?? null,
          run: async () => {
            sqlLog.push(sql);
            if (sql.startsWith("INSERT")) {
              const [id_hash, account_id, token, profile, expires_at] =
                values as [string, string, string, string, number];
              rows.set(id_hash, {
                id_hash,
                account_id,
                token,
                profile,
                expires_at,
              });
            } else if (sql.startsWith("DELETE FROM sessions WHERE id_hash")) {
              rows.delete(String(values[0]));
            } else if (
              sql.startsWith("DELETE FROM sessions WHERE expires_at")
            ) {
              const now = Number(values[0]);
              for (const [key, row] of rows) {
                if (row.expires_at <= now) rows.delete(key);
              }
            }
          },
        }),
      }),
      batch: (queries: { run: () => Promise<void> }[]) =>
        Promise.all(queries.map((query) => query.run())),
    } as unknown as Env["SESSIONS"],
  } as Env;

  const jar = new Map<string, string>();
  async function request(path: string, account?: string, body?: object) {
    const headers = new Headers({
      Origin: origin,
      Cookie: [...jar].map(([key, value]) => key + "=" + value).join("; "),
    });
    if (account) headers.set("X-BunkMate-Account", account);
    if (body) headers.set("Content-Type", "application/json");
    const url = new URL("/api/" + path, origin);
    const response = await handleApi(
      new Request(url, {
        method: body ? "POST" : "GET",
        headers,
        body: body && JSON.stringify(body),
      }),
      env,
      url.pathname,
    );
    for (const cookie of response.headers.getSetCookie()) {
      const [name, value] = cookie.split(";", 1)[0].split("=");
      if (value) jar.set(name, cookie.split(";", 1)[0].slice(name.length + 1));
      else jar.delete(name);
    }
    return response;
  }

  return { rows, sqlLog, jar, request };
}

function createMemoryIndexedDb() {
  const stores = new Map<string, Map<string, unknown>>();
  const ensureStore = (name: string) => {
    let store = stores.get(name);
    if (!store) {
      store = new Map();
      stores.set(name, store);
    }
    return store;
  };
  const keyToken = (key: unknown) => JSON.stringify(key);

  const makeRequest = <T>(run: () => T) => {
    const req = {
      result: undefined as unknown as T,
      error: null as DOMException | null,
      onsuccess: null as (() => void) | null,
    };
    queueMicrotask(() => {
      req.result = run();
      req.onsuccess?.();
    });
    return req;
  };

  const db = {
    onversionchange: null as (() => void) | null,
    close: () => undefined,
    createObjectStore: (name: string) => {
      ensureStore(name);
      return { createIndex: () => undefined };
    },
    transaction: (storeName: string) => {
      const tx = {
        error: null as DOMException | null,
        oncomplete: null as (() => void) | null,
        onabort: null as (() => void) | null,
        objectStore: () => ({
          get: (key: unknown) => {
            const req = makeRequest(() =>
              ensureStore(storeName).get(keyToken(key)),
            );
            queueMicrotask(() => tx.oncomplete?.());
            return req;
          },
          put: (value: unknown, key: unknown) => {
            const req = makeRequest(() => {
              ensureStore(storeName).set(keyToken(key), value);
              return key;
            });
            queueMicrotask(() => tx.oncomplete?.());
            return req;
          },
          delete: (key: unknown) => {
            const req = makeRequest(() => {
              ensureStore(storeName).delete(keyToken(key));
            });
            queueMicrotask(() => tx.oncomplete?.());
            return req;
          },
        }),
      };
      return tx;
    },
  };

  const indexedDB = {
    open: () => {
      const req = {
        result: db,
        error: null as DOMException | null,
        onupgradeneeded: null as (() => void) | null,
        onsuccess: null as (() => void) | null,
        onerror: null as (() => void) | null,
        onblocked: null as (() => void) | null,
      };
      queueMicrotask(() => {
        req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
  };

  return { indexedDB, stores };
}

afterEach(() => {
  mock.restore();
  delete (globalThis as { indexedDB?: unknown }).indexedDB;
});

test("omits semester and year from D1 and refreshes them from upstream on every reload", async () => {
  const { rows, sqlLog, request } = createTestEnv();
  const upstreamSettings = {
    default_academic_year: "2025-26",
    default_semester: "odd",
  };

  spyOn(globalThis, "fetch").mockImplementation(async (input, options) => {
    const path = new URL(String(input)).pathname;
    if (path.endsWith("/login")) {
      return Response.json({ access_token: "token-1" });
    }
    if (path.endsWith("/user/setting/default_academic_year")) {
      upstreamSettings.default_academic_year = JSON.parse(
        String(options?.body),
      ).default_academic_year;
      return Response.json({ ok: true });
    }
    if (path.endsWith("/user/setting/default_semester")) {
      upstreamSettings.default_semester = JSON.parse(
        String(options?.body),
      ).default_semester;
      return Response.json({ ok: true });
    }
    return Response.json({
      first_name: "Ada",
      last_name: "Lovelace",
      user: {
        id: 1,
        username: "ada",
        settings: { ...upstreamSettings },
      },
    });
  });

  const loginRes = await request("login", undefined, {
    username: "ada",
    password: "secret",
  });
  expect(loginRes.status).toBe(200);
  expect(await loginRes.json()).toEqual({
    id: "1",
    name: "Ada Lovelace",
    username: "ada",
    year: "2025-26",
    semester: "odd",
  });

  expect(rows.size).toBe(1);
  const storedRow = [...rows.values()][0];
  expect(JSON.parse(storedRow.profile)).toEqual({
    id: "1",
    name: "Ada Lovelace",
    username: "ada",
  });

  // Simulate another client (e.g. mobile app) changing academic filters on the upstream server.
  upstreamSettings.default_academic_year = "2026-27";
  upstreamSettings.default_semester = "even";

  const reloadRes = await request("session");
  expect(reloadRes.status).toBe(200);
  expect(await reloadRes.json()).toEqual({
    id: "1",
    name: "Ada Lovelace",
    username: "ada",
    year: "2026-27",
    semester: "even",
  });
  expect(JSON.parse(storedRow.profile)).toEqual({
    id: "1",
    name: "Ada Lovelace",
    username: "ada",
  });

  // Preference updates return upstream values without persisting them in D1.
  const prefRes = await request("preferences", "1", {
    field: "semester",
    value: "odd",
  });
  expect(prefRes.status).toBe(200);
  expect(await prefRes.json()).toEqual({
    id: "1",
    name: "Ada Lovelace",
    username: "ada",
    year: "2026-27",
    semester: "odd",
  });
  expect(sqlLog.some((sql) => sql.startsWith("UPDATE"))).toBe(false);
  expect(JSON.parse(storedRow.profile)).toEqual({
    id: "1",
    name: "Ada Lovelace",
    username: "ada",
  });
});

test("fetches fresh year and semester when switching accounts and purges expired targets on 401", async () => {
  const { rows, jar, request } = createTestEnv();
  const settingsByToken: Record<
    string,
    { year: string; semester: string; expired?: boolean }
  > = {
    "1": { year: "2025-26", semester: "odd" },
    "2": { year: "2024-25", semester: "even" },
  };

  spyOn(globalThis, "fetch").mockImplementation(async (input, options) => {
    const path = new URL(String(input)).pathname;
    if (path.endsWith("/login")) {
      return Response.json({
        access_token: JSON.parse(String(options?.body)).username,
      });
    }
    const token =
      new Headers(options?.headers).get("Authorization")?.split(" ")[1] ?? "";
    const entry = settingsByToken[token];
    if (entry?.expired) {
      return Response.json({ message: "Unauthorized" }, { status: 401 });
    }
    return Response.json({
      first_name: "Student " + token,
      user: {
        id: Number(token),
        username: "student" + token,
        settings: {
          default_academic_year: entry.year,
          default_semester: entry.semester,
        },
      },
    });
  });

  await request("login", undefined, { username: "1", password: "pw" });
  await request("login", "1", {
    username: "2",
    password: "pw",
    addAccount: true,
  });

  // Update account 1 upstream before switching back.
  settingsByToken["1"] = { year: "2026-27", semester: "even" };
  const switchRes = await request("accounts/switch", "2", { account: "1" });
  expect(switchRes.status).toBe(200);
  expect(await switchRes.json()).toEqual({
    id: "1",
    name: "Student 1",
    username: "student1",
    year: "2026-27",
    semester: "even",
  });

  // Simulate legacy D1 row containing stale year/semester; /accounts strips them.
  for (const row of rows.values()) {
    const parsed = JSON.parse(row.profile);
    row.profile = JSON.stringify({
      ...parsed,
      year: "1999-00",
      semester: "odd",
    });
  }
  const listRes = await request("accounts", "1");
  expect(await listRes.json()).toEqual([
    { id: "1", name: "Student 1", username: "student1" },
    { id: "2", name: "Student 2", username: "student2" },
  ]);

  // Switching to an account whose upstream token expired removes only that account.
  settingsByToken["2"].expired = true;
  const expiredSwitchRes = await request("accounts/switch", "1", {
    account: "2",
  });
  expect(expiredSwitchRes.status).toBe(404);
  expect(rows.size).toBe(1);
  expect((await request("session")).status).toBe(200);

  // If the active account's upstream token expires, /session clears the session.
  settingsByToken["1"].expired = true;
  const expiredSessionRes = await request("session");
  expect(expiredSessionRes.status).toBe(401);
  expect(rows.size).toBe(0);
  expect(jar.has("__Host-bunkmate")).toBe(false);
});

test("does not store semester or year in local IndexedDB profile or snapshot keys", async () => {
  const { indexedDB, stores } = createMemoryIndexedDb();
  (globalThis as { indexedDB?: unknown }).indexedDB = indexedDB;

  await setOfflineProfile({
    id: "42",
    name: "Grace Hopper",
    username: "grace",
    year: "2026-27",
    semester: "even",
  } as unknown as { id: string; name: string; username: string });

  const rawAppStore = stores.get("app");
  const storedRecord = rawAppStore?.get(JSON.stringify("active")) as {
    profile: Record<string, unknown>;
  };
  expect(storedRecord.profile).toEqual({
    id: "42",
    name: "Grace Hopper",
    username: "grace",
  });
  expect("year" in storedRecord.profile).toBe(false);
  expect("semester" in storedRecord.profile).toBe(false);

  // Even if a pre-existing record had legacy year/semester fields, getOfflineProfile strips them.
  rawAppStore?.set(JSON.stringify("active"), {
    profile: {
      id: "42",
      name: "Grace Hopper",
      username: "grace",
      year: "2025-26",
      semester: "odd",
    },
    verifiedAt: Date.now(),
  });
  expect(await getOfflineProfile()).toEqual({
    id: "42",
    name: "Grace Hopper",
    username: "grace",
  });

  const snapshot = { subjects: [], lessons: [], updatedAt: 1234 };
  await putSnapshot("42", snapshot);
  expect([...(stores.get("snapshots")?.keys() ?? [])]).toEqual([
    JSON.stringify("42"),
  ]);
  expect(await getSnapshot("42")).toEqual(snapshot);
});

test("logout promotes the topmost valid remaining account and signs out when no accounts are left", async () => {
  const { rows, jar, request } = createTestEnv();
  const upstreamState: Record<
    string,
    { year: string; semester: string; status?: number }
  > = {
    "1": { year: "2024-25", semester: "odd" },
    "2": { year: "2025-26", semester: "even" },
    "3": { year: "2026-27", semester: "odd" },
  };

  const fetchSpy = spyOn(globalThis, "fetch").mockImplementation(
    async (input, options) => {
      const path = new URL(String(input)).pathname;
      if (path.endsWith("/login")) {
        return Response.json({
          access_token: JSON.parse(String(options?.body)).username,
        });
      }
      const token =
        new Headers(options?.headers).get("Authorization")?.split(" ")[1] ?? "";
      const entry = upstreamState[token];
      if (entry?.status) {
        return Response.json(
          { message: "Upstream error" },
          { status: entry.status },
        );
      }
      return Response.json({
        first_name: "Student " + token,
        user: {
          id: Number(token),
          username: "student" + token,
          settings: {
            default_academic_year: entry.year,
            default_semester: entry.semester,
          },
        },
      });
    },
  );

  await request("login", undefined, { username: "1", password: "pw" });
  await request("login", "1", {
    username: "2",
    password: "pw",
    addAccount: true,
  });
  await request("login", "2", {
    username: "3",
    password: "pw",
    addAccount: true,
  });

  // Connect KTU on account 3 so we can verify logout clears KTU cookie.
  fetchSpy.mockResolvedValueOnce(
    Response.json({ sessionCookie: "private-ktu-cookie" }),
  );
  fetchSpy.mockResolvedValueOnce(
    Response.json({ csrfToken: "private-ktu-csrf" }),
  );
  expect(
    (
      await request("ktu/login", "3", {
        username: "ktu-user",
        password: "ktu-password",
      })
    ).status,
  ).toBe(200);
  expect(jar.has("__Host-bunkmate-ktu")).toBe(true);

  // Mismatched account header is rejected before touching sessions.
  expect((await request("logout", "2", {})).status).toBe(409);
  expect(rows.size).toBe(3);

  // If topmost saved account 2 has a transient 502, keep account 3 signed in.
  upstreamState["2"].status = 502;
  const failedLogout = await request("logout", "3", {});
  expect(failedLogout.status).toBe(502);
  expect(rows.size).toBe(3);
  expect((await (await request("session")).json()).id).toBe("3");

  // If topmost saved account 2 expired (401), purge it and fall through to 1.
  upstreamState["2"].status = 401;
  upstreamState["1"] = { year: "2026-27", semester: "even" };
  const promotedRes = await request("logout", "3", {});
  expect(promotedRes.status).toBe(200);
  expect(await promotedRes.json()).toEqual({
    ok: true,
    profile: {
      id: "1",
      name: "Student 1",
      username: "student1",
      year: "2026-27",
      semester: "even",
    },
  });
  expect(rows.size).toBe(1);
  expect(jar.has("__Host-bunkmate")).toBe(true);
  expect(jar.has("__Host-bunkmate-ktu")).toBe(false);
  expect(jar.has("__Host-bunkmate-accounts")).toBe(false);

  // Logging out the last remaining account clears everything and returns profile: null.
  const finalLogoutRes = await request("logout", "1", {});
  expect(finalLogoutRes.status).toBe(200);
  expect(await finalLogoutRes.json()).toEqual({ ok: true, profile: null });
  expect(rows.size).toBe(0);
  expect(jar.size).toBe(0);
  expect((await request("session")).status).toBe(401);
});

test("logout moves step by step to the topmost remaining account and skips missing D1 sessions", async () => {
  const { rows, jar, request } = createTestEnv();

  spyOn(globalThis, "fetch").mockImplementation(async (input, options) => {
    const path = new URL(String(input)).pathname;
    if (path.endsWith("/login")) {
      return Response.json({
        access_token: JSON.parse(String(options?.body)).username,
      });
    }
    const token =
      new Headers(options?.headers).get("Authorization")?.split(" ")[1] ?? "";
    return Response.json({
      first_name: "Student " + token,
      user: {
        id: Number(token),
        username: "student" + token,
        settings: {
          default_academic_year: "2026-27",
          default_semester: "odd",
        },
      },
    });
  });

  await request("login", undefined, { username: "1", password: "pw" });
  await request("login", "1", {
    username: "2",
    password: "pw",
    addAccount: true,
  });
  await request("login", "2", {
    username: "3",
    password: "pw",
    addAccount: true,
  });

  // Active is 3, saved order is [2, 1]. Logging out 3 promotes 2 and keeps 1 saved.
  const logout3 = await request("logout", "3", {});
  expect(logout3.status).toBe(200);
  expect((await logout3.json()).profile.id).toBe("2");
  expect(rows.size).toBe(2);
  expect(jar.has("__Host-bunkmate-accounts")).toBe(true);
  expect(
    (await (await request("accounts", "2")).json()).map(
      (account: { id: string }) => account.id,
    ),
  ).toEqual(["2", "1"]);

  // Simulate saved account 1 expiring in D1 before logging out from 2.
  for (const [key, row] of rows) {
    if (row.account_id === "1") rows.delete(key);
  }
  const logout2 = await request("logout", "2", {});
  expect(logout2.status).toBe(200);
  expect(await logout2.json()).toEqual({ ok: true, profile: null });
  expect(rows.size).toBe(0);
  expect(jar.size).toBe(0);
});
