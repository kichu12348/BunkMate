import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { handleApi, type Env } from "../src/server/api";

const env = {
  BUNKMATE_API_URL: "https://student-api.example",
  BUNKMATE_SESSION_KEY: btoa(String.fromCharCode(...new Uint8Array(32))),
  SESSIONS: {
    prepare: () => {
      throw new Error("No session should be created");
    },
  } as Env["SESSIONS"],
};

function loginRequest(userAgent = "Fixture Browser") {
  return new Request("http://localhost/api/login", {
    method: "POST",
    headers: {
      Origin: "http://localhost",
      "Content-Type": "application/json",
      "User-Agent": userAgent,
    },
    body: JSON.stringify({
      username: " fixture-student ",
      password: " fixture-password ",
    }),
  });
}

afterEach(() => mock.restore());

test("reports an upstream login failure without starting profile or session setup", async () => {
  const fetch = spyOn(globalThis, "fetch").mockResolvedValueOnce(
    Response.json({ message: "Internal diagnostic" }, { status: 500 }),
  );
  const warn = spyOn(console, "warn").mockImplementation(() => undefined);

  const response = await handleApi(loginRequest(), env, "/api/login");

  expect(response.status).toBe(502);
  expect(await response.json()).toEqual({
    message:
      "The student service returned a server error while signing in. Try again shortly.",
  });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(new Headers(fetch.mock.calls[0][1]?.headers).get("User-Agent")).toBe(
    "Fixture Browser",
  );
  expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({
    username: "fixture-student",
    password: "fixture-password",
    stay_logged_in: true,
  });
  expect(warn).toHaveBeenCalledWith("Student API sign-in failed", {
    status: 500,
    category: "unclassified",
  });
});

test("reports a profile failure separately after the upstream accepts sign-in", async () => {
  const fetch = spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ access_token: "fixture-token" }))
    .mockResolvedValueOnce(
      Response.json({ message: "Internal diagnostic" }, { status: 503 }),
    );
  const warn = spyOn(console, "warn").mockImplementation(() => undefined);

  const response = await handleApi(loginRequest(), env, "/api/login");

  expect(response.status).toBe(502);
  expect(await response.json()).toEqual({
    message:
      "The student service could not load your profile. Try again shortly.",
  });
  expect(new Headers(fetch.mock.calls[1][1]?.headers).get("User-Agent")).toBe(
    "Fixture Browser",
  );
  expect(warn).toHaveBeenCalledWith("Student API profile request failed", {
    status: 503,
    category: "unclassified",
  });
});

test("keeps an upstream request reference and reports only a fixed diagnostic category", async () => {
  const reference = "93646469-18be-4cb0-8d74-8f05ecd96ae1";
  spyOn(globalThis, "fetch").mockResolvedValueOnce(
    Response.json(
      {
        message: "SQLSTATE[23000] Constraint failed for a private value",
      },
      { status: 500, headers: { "X-Request-ID": reference } },
    ),
  );
  const warn = spyOn(console, "warn").mockImplementation(() => undefined);

  const response = await handleApi(loginRequest(), env, "/api/login");

  expect(response.status).toBe(502);
  expect(await response.json()).toEqual({
    message:
      "The student service returned a server error while signing in. Reference " +
      reference +
      ".",
  });
  expect(warn.mock.calls).toEqual([
    [
      "Student API sign-in failed",
      { status: 500, category: "database", reference },
    ],
  ]);
});
