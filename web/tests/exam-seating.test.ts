import { Database, type SQLQueryBindings } from "bun:sqlite";
import { expect, test } from "bun:test";
import {
  classifyNotice,
  type NoticeLine,
} from "../src/client/notice-classifier";
import {
  assignSeats,
  defaultSeatLayout,
  emptyRoom,
  registerDepartment,
  reviewRooms,
  roomFloor,
  seatingRule,
  seatFor,
} from "../src/domain/exam-seating";
import { handleApi, type Env } from "../src/server/api";
import {
  parsePaddlePage,
  parsePaddleResults,
} from "../src/server/paddle-tables";
import { noticeStatus } from "../src/server/paddle-ocr";

test("counts seats front to back before changing columns or bench positions", () => {
  expect(
    ["105", "203", "301", "405", "502", "Seminar Hall"].map(roomFloor),
  ).toEqual([0, 1, 2, 3, 4, null]);
  expect(
    [0, 1, 5, 6, 17, 18].map((index) => seatFor(index, defaultSeatLayout)),
  ).toMatchObject([
    { row: 1, column: 1, benchPosition: 1 },
    { row: 2, column: 1, benchPosition: 1 },
    { row: 6, column: 1, benchPosition: 1 },
    { row: 1, column: 2, benchPosition: 1 },
    { row: 6, column: 3, benchPosition: 1 },
    { row: 1, column: 1, benchPosition: 2 },
  ]);
  expect(seatFor(36, { ...defaultSeatLayout, perBench: 3 })).toMatchObject({
    row: 1,
    column: 1,
    benchPosition: 3,
  });
  expect(seatFor(36, defaultSeatLayout)).toBeNull();
  expect(seatFor(0, { ...defaultSeatLayout, estimate: false })).toBeNull();
});

test("prevents duplicate or incomplete rosters and separates departments", () => {
  const room = {
    ...emptyRoom("301"),
    printedTotal: 3,
    groups: [
      {
        subject: "EXAM501",
        printedCount: 2,
        registrationList: "ABC24CS001, ABC24CS002",
      },
      { subject: "EXAM502", printedCount: 1, registrationList: "ABC24EC001" },
    ],
    layout: { ...defaultSeatLayout, rosterOrder: "alternate" as const },
  };
  expect(
    assignSeats(room, reviewRooms([room])[0]).map((row) => row.id),
  ).toEqual(["ABC24CS001", "ABC24EC001", "ABC24CS002"]);
  expect(reviewRooms([room, { ...room, room: "302" }])[1].errors).toContain(
    "Duplicate registration ID ABC24EC001.",
  );
  expect(reviewRooms([{ ...room, printedTotal: 4 }])[0].errors).toContain(
    "This room has 3 readable IDs. The printed total is 4.",
  );
});

const departmentRoom = (
  counts: number[],
  perBench: 2 | 3 = 2,
  rows = 6,
  columns = 3,
) => ({
  ...emptyRoom("301"),
  printedTotal: counts.reduce((sum, count) => sum + count, 0),
  groups: [
    {
      subject: "EXAM501",
      printedCount: counts.reduce((sum, count) => sum + count, 0),
      registrationList: counts
        .flatMap((count, index) =>
          Array.from(
            { length: count },
            (_, roll) =>
              "ABC24" +
              ["AM", "CS", "EC", "EE"][index] +
              String(roll + 1).padStart(3, "0"),
          ),
        )
        .join(", "),
    },
  ],
  layout: { ...defaultSeatLayout, perBench, rows, columns },
});

test("keeps successive registrations behind each other and separates departments sharing a subject", () => {
  expect(
    ["CHN24AM010", "CHN24CS015", "LCHN24EC127", "CHN24EE002"].map(
      registerDepartment,
    ),
  ).toEqual(["AM", "CS", "EC", "EE"]);
  const room = departmentRoom([7, 7]);
  const result = assignSeats(room, reviewRooms([room])[0]);
  for (const [id, seat] of [
    ["ABC24AM001", { row: 1, column: 1, benchPosition: 1 }],
    ["ABC24AM002", { row: 2, column: 1, benchPosition: 1 }],
    ["ABC24AM007", { row: 1, column: 2, benchPosition: 1 }],
    ["ABC24CS001", { row: 1, column: 1, benchPosition: 2 }],
    ["ABC24CS002", { row: 2, column: 1, benchPosition: 2 }],
  ] as const)
    expect(
      result.find((item) => item.id === id)?.assignment.seat,
    ).toMatchObject(seat);
});

test("fits every feasible small department mix without sharing a bench or reversing registration order", () => {
  for (const perBench of [2, 3] as const) {
    for (let am = 0; am <= 4; am++)
      for (let cs = 0; cs <= 4; cs++)
        for (let ec = 0; ec <= 4; ec++)
          for (let ee = 0; ee <= 4; ee++) {
            const counts = [am, cs, ec, ee];
            const total = am + cs + ec + ee;
            if (!total || total > 4 * perBench) continue;
            const room = departmentRoom(counts, perBench, 2, 2);
            const checked = reviewRooms([room])[0];
            expect(checked.errors).toEqual([]);
            const result = assignSeats(room, checked);
            expect(result).toHaveLength(total);
            const seats = new Set<string>();
            const benchDepartments = new Set<string>();
            const previous = new Map<string, { bench: number; roll: number }>();
            for (const { id, assignment } of result) {
              const seat = assignment.seat!;
              const bench = (seat.column - 1) * room.layout.rows + seat.row - 1;
              const department = registerDepartment(id);
              const key = bench + ":" + department;
              expect(benchDepartments.has(key)).toBe(false);
              benchDepartments.add(key);
              const spot = bench + ":" + seat.benchPosition;
              expect(seats.has(spot)).toBe(false);
              seats.add(spot);
              const prior = previous.get(department);
              const roll = Number(id.slice(-3));
              expect(bench).toBeGreaterThan(prior?.bench ?? -1);
              expect(roll).toBe((prior?.roll ?? 0) + 1);
              previous.set(department, { bench, roll });
            }
          }
  }
});

test("requires enough separate benches for a department even when total seat capacity fits", () => {
  const room = departmentRoom([0, 20, 10]);
  expect(reviewRooms([room])[0].errors).toContain(
    "CS has 20 students but only 18 benches. Increase rows or columns, or turn off seat estimates. Each bench can seat only one student per department.",
  );
  expect(() => assignSeats(room, reviewRooms([room])[0])).toThrow();
  expect(
    reviewRooms([{ ...room, layout: { ...room.layout, rows: 7 } }])[0].errors,
  ).toEqual([]);
  const roomOnly = { ...room, layout: { ...room.layout, estimate: false } };
  expect(reviewRooms([roomOnly])[0].errors).toEqual([]);
  expect(
    assignSeats(roomOnly, reviewRooms([roomOnly])[0]).every(
      ({ assignment }) => assignment.seat === null,
    ),
  ).toBe(true);
});

test("uses the right table column to associate grouped rosters with rooms and leaves hidden labels blank", async () => {
  const line = (text: string, left: number, y: number): NoticeLine => ({
    text,
    left,
    top: y,
    right: left + 100,
    bottom: y + 14,
    confidence: 92,
  });
  const result = await classifyNotice([
    {
      source: "fixture.jpg",
      width: 1000,
      text: "Exam date : 23/11/2026 - Monday : 1:30 PM (AN)\nScheme: Sample exam",
      lines: [
        line("ABC24CS999", 35, 94),
        line("1) Subject: EXAM501-2 Nos", 445, 100),
        line("ABC24CS001, ABC24CS002", 445, 121),
        line("301", 100, 145),
        line("Old Block", 100, 163),
        line("3", 345, 154),
        line("2) Subject: EXAM502 - 1 Nos", 445, 167),
        line("ABC24EC001", 445, 188),
        line("1) Subject: EXAM501 - 2 Nos", 445, 264),
        line("ABC24CS003, ABC24CS004", 445, 285),
      ],
    },
  ]);
  expect(result).toMatchObject({
    date: "2026-11-23",
    session: "AN",
    startsAt: "13:30",
    title: "Sample exam",
    mixed: false,
  });
  expect(result.rooms[0]).toMatchObject({
    room: "301",
    block: "Old Block",
    printedTotal: 3,
  });
  expect(result.rooms[0].groups).toHaveLength(2);
  expect(result.rooms[0].groups[0].printedCount).toBe(2);
  expect(result.rooms[0].groups[0].registrationList).not.toContain("999");
  expect(result.rooms[1].room).toBe("");
});

test("uses the printed rule to separate rooms even when a subject heading is unreadable", async () => {
  const line = (text: string, left: number, top: number): NoticeLine => ({
    text,
    left,
    top,
    right: left + 180,
    bottom: top + 12,
    confidence: 92,
  });
  const result = await classifyNotice([
    {
      source: "fixture.jpg",
      width: 1000,
      dividers: [{ y: 220, slope: 0.06 }],
      text: "",
      lines: [
        line("1) Subject: EXAM501 - 2 Nos", 445, 95),
        line("ABC24CS001, ABC24CS002", 445, 121),
        line("301", 100, 140),
        line("Old Block", 100, 160),
        line("ABC24CS003, ABC24CS004", 445, 250),
        line("302", 100, 262),
        line("Old Block", 100, 280),
      ],
    },
  ]);
  expect(result.rooms.map((room) => room.room)).toEqual(["301", "302"]);
  expect(result.rooms[1].groups[0].subject).toBe("");
  expect(result.rooms[1].groups[0].registrationList).toBe(
    "ABC24CS003, ABC24CS004",
  );
});

type TestStatement = {
  first(): Promise<unknown>;
  all(): Promise<unknown>;
  run(): Promise<unknown>;
};

async function fixture() {
  const sqlite = new Database(":memory:", { strict: true });
  sqlite.exec("PRAGMA foreign_keys = ON");
  for (const file of [
    "0001_sessions.sql",
    "0002_exam_seating.sql",
    "0003_seating_imports.sql",
    "0004_seating_import_results.sql",
  ]) {
    sqlite.exec(
      await Bun.file(new URL("../migrations/" + file, import.meta.url)).text(),
    );
  }
  const env = {
    BUNKMATE_SEATING_ADMINS: "fixture_admin",
    BUNKMATE_HF_TOKEN: "fixture-private-token",
    BUNKMATE_OCR_SPACE_URL: "https://fixture.hf.space",
    SESSIONS: {
      prepare: (sql: string) => {
        const statement = (...values: SQLQueryBindings[]): TestStatement => ({
          first: async () => sqlite.query(sql).get(...values),
          all: async () => ({ results: sqlite.query(sql).all(...values) }),
          run: async () => sqlite.query(sql).run(...values),
        });
        return { ...statement(), bind: statement };
      },
      batch: async (queries: TestStatement[]) => {
        // The statement executes synchronously inside this SQLite transaction before returning its promise.
        const results = sqlite.transaction(() =>
          queries.map((query) => query.run()),
        )();
        return (await Promise.all(results)).map((item) => ({ meta: item }));
      },
    } as unknown as Env["SESSIONS"],
  };
  const account = async (id: string, username: string, cookie: string) => {
    const hash = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(cookie),
    );
    const idHash = btoa(String.fromCharCode(...new Uint8Array(hash)));
    sqlite
      .query("INSERT INTO sessions VALUES (?, ?, ?, ?, ?)")
      .run(
        idHash,
        id,
        "fixture",
        JSON.stringify({ id, username }),
        Date.now() + 60_000,
      );
    return { id, cookie };
  };
  const admin = await account("1", "fixture_admin", "a".repeat(72));
  const student = await account("2", "fixture_student", "b".repeat(72));
  function request(
    path: string,
    user?: typeof admin,
    body?: Record<string, unknown>,
  ) {
    const origin = "https://bunkmate.example";
    const route = "/api/exam-seating" + path;
    const headers = {
      Origin: origin,
      "Content-Type": "application/json",
      ...(user
        ? {
            Cookie: "__Host-bunkmate=" + user.cookie,
            "X-BunkMate-Account": user.id,
          }
        : {}),
    };
    return handleApi(
      new Request(origin + route, {
        method: body ? "POST" : "GET",
        headers,
        body: body && JSON.stringify(body),
      }),
      env,
      route,
    );
  }
  const upload = (
    user = admin,
    body = new Uint8Array([255, 216, 255, 0]),
    id = crypto.randomUUID(),
  ) =>
    handleApi(
      new Request("https://bunkmate.example/api/exam-seating/import", {
        method: "POST",
        body,
        headers: {
          Origin: "https://bunkmate.example",
          "Content-Type": "image/jpeg",
          Cookie: "__Host-bunkmate=" + user.cookie,
          "X-BunkMate-Account": user.id,
          "X-Notice-Name": "fixture.jpg",
          "X-Notice-Id": id,
        },
      }),
      env,
      "/api/exam-seating/import",
    );
  return { request, upload, env, admin, student, close: () => sqlite.close() };
}

test("publishes by date and session, limits lookups, and replaces only the reviewed revision", async () => {
  const { request, admin, student, close } = await fixture();
  const draft = (room: string, id: string) => [
    {
      ...emptyRoom(room),
      block: "Old Block",
      printedTotal: 1,
      groups: [{ subject: "EXAM501", printedCount: 1, registrationList: id }],
    },
  ];
  const body = {
    date: "2026-12-03",
    session: "AN",
    title: "Sample exam",
    startsAt: "13:30",
    expectedRevision: "",
    reviewed: true,
  };
  try {
    expect((await request("", undefined)).status).toBe(401);
    const status = await request("", student);
    expect(await status.json()).toEqual({ admin: false, publications: [] });
    expect(
      (
        await request("/publish", student, {
          ...body,
          rooms: draft("302", "ABC24CS001"),
        })
      ).status,
    ).toBe(403);
    const first = await request("/publish", admin, {
      ...body,
      rooms: draft("302", "ABC24CS001"),
    });
    expect(first.status).toBe(200);
    const published = await first.json();
    expect(await (await request("", admin)).json()).toMatchObject({
      publications: [{ seatRule: seatingRule }],
    });
    const lookup = () =>
      request("/lookup", student, {
        date: body.date,
        registration: "abc24cs001",
      });
    expect(await (await lookup()).json()).toMatchObject([
      {
        room: "302",
        floor: 2,
        session: "AN",
        seat: { row: 1, column: 1, benchPosition: 1 },
      },
    ]);
    expect(
      (
        await request("/publish", admin, {
          ...body,
          rooms: draft("403", "ABC24CS001"),
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await request("/publish", admin, {
          ...body,
          expectedRevision: published.revision,
          rooms: draft("403", "ABC24CS001"),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await request("/publish", admin, {
          ...body,
          session: "FN",
          rooms: draft("203", "ABC24CS001"),
        })
      ).status,
    ).toBe(200);
    expect(await (await lookup()).json()).toMatchObject([
      { room: "203", floor: 1, session: "FN" },
      { room: "403", floor: 3, session: "AN" },
    ]);
    for (let index = 0; index < 28; index++)
      expect((await lookup()).status).toBe(200);
    expect((await lookup()).status).toBe(429);
  } finally {
    close();
  }
});

test("hides estimates from the old seating rule until the notice is republished", async () => {
  const { request, env, admin, student, close } = await fixture();
  try {
    const room = departmentRoom([2, 2]);
    const body = {
      date: "2026-12-04",
      session: "AN",
      title: "Sample exam",
      startsAt: "13:30",
      expectedRevision: "",
      reviewed: true,
      rooms: [room],
    };
    const publication = await (await request("/publish", admin, body)).json();
    await env.SESSIONS.prepare(
      "UPDATE exam_seating_assignments SET assignment = json_remove(assignment, '$.seatRule') WHERE exam_date = ?",
    )
      .bind(body.date)
      .run();
    const lookup = () =>
      request("/lookup", student, {
        date: body.date,
        registration: "ABC24AM002",
      });
    expect(await (await lookup()).json()).toMatchObject([
      { room: "301", floor: 2, seat: null },
    ]);
    expect(await (await request("", admin)).json()).toMatchObject({
      publications: [{ seatRule: null }],
    });
    // Old cached clients cannot restore printed/subject-based seating on republish.
    const oldRoom = {
      ...room,
      layout: { ...room.layout, order: "rows", rosterOrder: "alternate" },
    };
    expect(
      (
        await request("/publish", admin, {
          ...body,
          rooms: [oldRoom],
          expectedRevision: publication.revision,
        })
      ).status,
    ).toBe(200);
    expect(await (await lookup()).json()).toMatchObject([
      { seat: { row: 2, column: 1, benchPosition: 1 }, seatRule: seatingRule },
    ]);
  } finally {
    close();
  }
});

const tableFixture =
  '<table><tr><td rowspan="2">301<br>Old Block</td><td rowspan="2">3</td>' +
  "<td>1) Subject: EXAM501 -2 Nos<br>ABC24CS001, ABC24CS002</td></tr>" +
  "<tr><td>2) Subject: EXAM502 -1 Nos<br>ABC24EC001</td></tr>" +
  '<tr><td colspan="3">1) Subject: EXAM501 -1 Nos<br>ABC24CS003</td></tr></table>';

test("reads Paddle table row spans and retains hidden labels, exact rosters, and printed counts", () => {
  const draft = parsePaddlePage(
    tableFixture,
    "Exam date : 23/11/2026 : 1:30 PM (AN)",
    "fixture.jpg",
  );
  expect(draft).toMatchObject({
    date: "2026-11-23",
    session: "AN",
    startsAt: "13:30",
  });
  expect(draft.rooms).toHaveLength(2);
  expect(draft.rooms[0]).toMatchObject({
    room: "301",
    block: "Old Block",
    printedTotal: 3,
  });
  expect(draft.rooms[0].groups.map((group) => group.printedCount)).toEqual([
    2, 1,
  ]);
  expect(draft.rooms[1]).toMatchObject({ room: "", printedTotal: null });
  expect(draft.rooms[1].groups[0].registrationList).toBe("ABC24CS003");
  expect(reviewRooms(draft.rooms)[0].errors).toEqual([]);
  expect(reviewRooms(draft.rooms)[1].errors.length).toBeGreaterThan(0);
  expect(draft.warnings).toHaveLength(1);
});

test("parses hosted JSONL, ignores adjacent folded pages, and flags conflicting exam dates", () => {
  const page = (date: string) => ({
    markdown: {
      text: "Exam date : " + date + " : 1:30 PM (AN)\n" + tableFixture,
    },
  });
  const draft = parsePaddleResults(
    JSON.stringify({
      result: {
        layoutParsingResults: [page("23/11/2026"), page("24/11/2026")],
      },
    }),
    "fixture.pdf",
  );
  expect(draft.mixed).toBe(true);
  expect(draft.date).toBeUndefined();
  expect(draft.rooms).toHaveLength(4);
  const folded = "<table><tr><td>ABC24CS999</td></tr></table>";
  expect(
    parsePaddlePage(folded + tableFixture, "", "fixture.jpg").rooms[0].groups[0]
      .registrationList,
  ).not.toContain("999");
});

test("normalizes literal line breaks returned by the Transformers OCR backend", () => {
  const html =
    "<table><tr><td>301\\nOld Block</td><td>3</td><td>1) Subject: EXAM501 -3 Nos\\nABC24CS001, ABC24CS002, ABC24CS003</td></tr></table>";
  const draft = parsePaddleResults(
    JSON.stringify({
      result: {
        layoutParsingResults: [
          { prunedResult: { parsing_res_list: [{ block_content: html }] } },
        ],
      },
    }),
    "fixture.png",
  );
  expect(draft.rooms[0]).toMatchObject({
    room: "301",
    block: "Old Block",
    printedTotal: 3,
  });
  expect(reviewRooms(draft.rooms)[0].errors).toEqual([]);
  expect(draft.rooms[0].groups[0].registrationList).toBe(
    "ABC24CS001, ABC24CS002, ABC24CS003",
  );
});

test("imports with server-only credentials, isolates jobs by account, and sanitizes provider errors", async () => {
  const { upload, env, admin, student, close } = await fixture();
  const originalFetch = globalThis.fetch;
  const calls: { url: string; auth: string | null }[] = [];
  let state = "done";
  const reader = () => ({
    url: env.BUNKMATE_OCR_SPACE_URL,
    token: env.BUNKMATE_HF_TOKEN,
  });
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    expect(init?.redirect).toBe("manual");
    calls.push({ url, auth: new Headers(init?.headers).get("Authorization") });
    if (url.endsWith("/upload") && init?.method === "POST") {
      const form = init.body as FormData;
      expect(form.get("files")).toBeInstanceOf(Blob);
      return Response.json(["/tmp/gradio/private/fixture.jpg"]);
    }
    if (url.endsWith("/call/parse_notice") && init?.method === "POST") {
      expect(JSON.parse(String(init.body))).toEqual({
        data: [
          {
            path: "/tmp/gradio/private/fixture.jpg",
            orig_name: "fixture.jpg",
            meta: { _type: "gradio.FileData" },
          },
        ],
      });
      return Response.json({ event_id: "a".repeat(32) });
    }
    if (state === "failed")
      return new Response(
        'event: error\ndata: {"error":"secret-provider-details"}\n\n',
      );
    if (state === "quota")
      return new Response(
        'event: error\ndata: {"error":"GPU quota exceeded"}\n\n',
      );
    const data = [
      {
        result: {
          layoutParsingResults: [
            {
              prunedResult: {
                parsing_res_list: [
                  {
                    block_label: "text",
                    block_content: "Exam date : 23/11/2026 : 1:30 PM (AN)",
                  },
                  { block_label: "table", block_content: tableFixture },
                ],
              },
            },
          ],
        },
      },
    ];
    // Gradio's stream can split UTF-8 and event boundaries between network chunks.
    const bytes = new TextEncoder().encode(
      "event: heartbeat\ndata: null\n\nevent: complete\ndata: " +
        JSON.stringify(data) +
        "\n\n",
    );
    return new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(bytes.slice(0, 21));
          controller.enqueue(bytes.slice(21));
          controller.close();
        },
      }),
    );
  }) as typeof fetch;
  try {
    expect((await upload(student)).status).toBe(403);
    expect(calls).toHaveLength(0);
    const id = crypto.randomUUID();
    expect(
      (await upload(admin, new Uint8Array([255, 216, 255, 0]), id)).status,
    ).toBe(200);
    expect(
      (await upload(admin, new Uint8Array([255, 216, 255, 0]), id)).status,
    ).toBe(200);
    expect(calls).toHaveLength(2);
    await expect(
      noticeStatus(id, env.SESSIONS, student.id, reader()),
    ).rejects.toMatchObject({ status: 404 });
    const result = await noticeStatus(id, env.SESSIONS, admin.id, reader());
    expect(result.result?.rooms[0].room).toBe("301");
    expect(JSON.stringify(result)).not.toContain("fixture-private-token");
    expect(JSON.stringify(result)).not.toContain("/tmp/gradio");
    expect(
      calls.every((call) => call.auth === "Bearer fixture-private-token"),
    ).toBe(true);
    const previousCalls = calls.length;
    expect(await noticeStatus(id, env.SESSIONS, admin.id, reader())).toEqual(
      result,
    );
    expect(calls).toHaveLength(previousCalls);
    const failedId = crypto.randomUUID();
    expect(
      (await upload(admin, new Uint8Array([255, 216, 255, 0]), failedId))
        .status,
    ).toBe(200);
    state = "failed";
    await expect(
      noticeStatus(failedId, env.SESSIONS, admin.id, reader()),
    ).rejects.toMatchObject({
      status: 422,
      message:
        "This notice could not be read. Upload a clearer photo or add the rooms manually.",
    });
    state = "quota";
    await expect(
      noticeStatus(failedId, env.SESSIONS, admin.id, reader()),
    ).rejects.toMatchObject({ status: 429 });
    expect((await upload(admin, new Uint8Array([1, 2, 3]))).status).toBe(400);
    env.BUNKMATE_OCR_SPACE_URL = "https://untrusted.example";
    const beforeInvalid = calls.length;
    expect((await upload()).status).toBe(503);
    expect(calls).toHaveLength(beforeInvalid);
    env.BUNKMATE_HF_TOKEN = "";
    expect((await upload()).status).toBe(503);
  } finally {
    globalThis.fetch = originalFetch;
    close();
  }
});
