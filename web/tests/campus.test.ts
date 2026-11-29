import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { handleApi, type Env } from "../src/server/api";

const origin = "https://web.example";
const fakeProfile = (id: string) => ({
  id,
  name: "Student " + id,
  username: "student" + id,
  year: "0",
  semester: "0",
});

function fixture() {
  type Row = {
    id_hash: string;
    account_id: string;
    token: string;
    profile: string;
    expires_at: number;
  };
  const rows = new Map<string, Row>();
  const env = {
    BUNKMATE_API_URL: "https://student.example",
    BUNKMATE_FORUM_URL: "https://forum.example",
    BUNKMATE_KTU_URL: "https://ktu.example",
    BUNKMATE_SESSION_KEY: btoa(String.fromCharCode(...new Uint8Array(32))),
    SESSIONS: {
      prepare: (sql: string) => ({
        bind: (...values: [string, string, string, string, number]) => ({
          first: async () => rows.get(values[0]) ?? null,
          run: async () => {
            if (sql.startsWith("INSERT")) {
              const [id_hash, account_id, token, profile, expires_at] = values;
              rows.set(id_hash, {
                id_hash,
                account_id,
                token,
                profile,
                expires_at,
              });
            } else if (sql.includes("WHERE id_hash")) rows.delete(values[0]);
          },
        }),
      }),
      batch: (queries: { run: () => Promise<void> }[]) =>
        Promise.all(queries.map((query) => query.run())),
    } as unknown as Env["SESSIONS"],
  };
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
      // The sealed payload can have base64 padding.
      if (value) jar.set(name, cookie.split(";", 1)[0].slice(name.length + 1));
      else jar.delete(name);
    }
    return response;
  }
  function studentFetch() {
    return spyOn(globalThis, "fetch").mockImplementation(
      async (input, options) => {
        const path = new URL(String(input)).pathname;
        if (path.endsWith("/login"))
          return Response.json({
            access_token: JSON.parse(String(options?.body)).username,
          });
        const id =
          new Headers(options?.headers).get("Authorization")?.split(" ")[1] ??
          "";
        const student = fakeProfile(id);
        return Response.json({
          first_name: student.name,
          user: { id: Number(id), username: student.username },
        });
      },
    );
  }
  return { request, studentFetch, jar };
}

afterEach(() => mock.restore());

test("switches saved student sessions, promotes topmost remaining account on logout, and signs out when none remain", async () => {
  const { request, studentFetch, jar } = fixture();
  studentFetch();
  expect(
    (await request("login", undefined, { username: "1", password: "password" }))
      .status,
  ).toBe(200);
  expect(
    (
      await request("login", "1", {
        username: "2",
        password: "password",
        addAccount: true,
      })
    ).status,
  ).toBe(200);
  expect((await request("accounts", "1")).status).toBe(409);
  expect(
    (await (await request("accounts", "2")).json()).map(
      (account: { id: string }) => account.id,
    ),
  ).toEqual(["2", "1"]);
  expect(
    (await (await request("accounts/switch", "2", { account: "1" })).json()).id,
  ).toBe("1");

  const firstLogout = await request("logout", "1", {});
  expect(firstLogout.status).toBe(200);
  expect(await firstLogout.json()).toEqual({
    ok: true,
    profile: fakeProfile("2"),
  });
  expect((await (await request("session")).json()).id).toBe("2");
  expect(
    (await (await request("accounts", "2")).json()).map(
      (account: { id: string }) => account.id,
    ),
  ).toEqual(["2"]);

  const lastLogout = await request("logout", "2", {});
  expect(lastLogout.status).toBe(200);
  expect(await lastLogout.json()).toEqual({ ok: true, profile: null });
  expect(jar.size).toBe(0);
  expect((await request("session")).status).toBe(401);
});

test("keeps KTU tokens server-side and limits the connection to the current student session", async () => {
  const { request, studentFetch } = fixture();
  const upstream = studentFetch();
  await request("login", undefined, { username: "1", password: "password" });
  upstream.mockResolvedValueOnce(
    Response.json({ sessionCookie: "private-ktu-cookie" }),
  );
  upstream.mockResolvedValueOnce(
    Response.json({ csrfToken: "private-ktu-csrf" }),
  );
  const connection = await request("ktu/login", "1", {
    username: "fixture",
    password: "ktu-password",
  });
  expect(await connection.json()).toEqual({ connected: true });
  const cookie = connection.headers.getSetCookie()[0];
  expect(cookie).toInclude("HttpOnly");
  expect(cookie).not.toInclude("private-ktu");
  expect(cookie).not.toInclude("ktu-password");
  upstream.mockResolvedValueOnce(
    Response.json({ sgpa: "8.72", courses: [], unexpected: "private-value" }),
  );
  expect(await (await request("ktu/grades?semester=2", "1")).json()).toEqual({
    semester: "2",
    sgpa: "8.72",
    totalCredits: "",
    earnedCredits: "",
    courses: [],
  });
  expect((await request("ktu/grades?semester=9", "1")).status).toBe(400);
  await request("login", "1", {
    username: "2",
    password: "password",
    addAccount: true,
  });
  expect(await (await request("ktu/session", "2")).json()).toEqual({
    connected: false,
  });
  expect((await request("ktu/grades?semester=2", "2")).status).toBe(409);
});

test("requires a signed-in account for forum history and normalizes provider messages", async () => {
  const { request, studentFetch } = fixture();
  const upstream = studentFetch();
  expect((await request("forum/history")).status).toBe(401);
  await request("login", undefined, { username: "1", password: "password" });
  upstream.mockResolvedValueOnce(
    Response.json({
      messages: [
        {
          id: 1,
          sender_id: "student",
          sender_name: "Student",
          content: "Hello",
          timestamp: "2026-11-28T14:00:00Z",
          image_url: "javascript:example",
        },
      ],
    }),
  );
  const page = await request("forum/history?offset=20", "1");
  expect(await page.json()).toEqual({
    messages: [
      {
        id: "1",
        sender_id: "student",
        sender_name: "Student",
        content: "Hello",
        timestamp: "2026-11-28T14:00:00Z",
      },
    ],
    next: null,
  });
  expect(String(upstream.mock.calls.at(-1)?.[0])).toBe(
    "https://forum.example/get-messages/20/20",
  );
});
