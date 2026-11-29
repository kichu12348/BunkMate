import type { D1Database } from "@cloudflare/workers-types";
import {
  assignSeats,
  normalizeRegisterId,
  reviewRooms,
  seatingRule,
  validExamDate,
  type DraftRoom,
  type ExamPublication,
  type ExamSession,
  type SeatLayout,
  type SeatingAssignment,
  type SeatingLookup,
  type SubjectRoster,
} from "../domain/exam-seating";

export class SeatingError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const seatingApiPaths = new Set([
  "/api/exam-seating",
  "/api/exam-seating/lookup",
  "/api/exam-seating/publish",
  "/api/exam-seating/import",
]);

export function isSeatingAdmin(value: string | undefined, username: string) {
  return Boolean(
    value
      ?.split(/[\s,]+/)
      .some(
        (allowed) =>
          allowed && allowed.toLowerCase() === username.toLowerCase(),
      ),
  );
}

export async function seatingPublications(
  db: D1Database,
): Promise<ExamPublication[]> {
  const { results } = await db
    .prepare(
      "SELECT exam_date AS date, session, starts_at AS startsAt, title, revision, published_at AS publishedAt, student_count AS studentCount " +
        ", (SELECT json_extract(a.assignment, '$.seatRule') FROM exam_seating_assignments a WHERE a.exam_date = p.exam_date AND a.session = p.session LIMIT 1) AS seatRule " +
        "FROM exam_seating_publications p ORDER BY exam_date DESC, session DESC LIMIT 100",
    )
    .all<ExamPublication>();
  return results;
}

export async function lookupSeating(
  db: D1Database,
  account: string,
  input: Record<string, unknown>,
) {
  const { date, registration } = input;
  const id =
    typeof registration === "string" && registration.length <= 32
      ? normalizeRegisterId(registration)
      : "";
  if (!validExamDate(date) || !id)
    throw new SeatingError(400, "Enter a valid exam date and registration ID.");
  const window = Math.floor(Date.now() / 600_000);
  const limit = await db
    .prepare(
      "INSERT INTO exam_seating_lookup_limits(account_id, window_start, hits) VALUES (?, ?, 1) " +
        "ON CONFLICT(account_id) DO UPDATE SET hits = CASE WHEN window_start = excluded.window_start THEN hits + 1 ELSE 1 END, " +
        "window_start = excluded.window_start RETURNING hits",
    )
    .bind(account, window)
    .first<{ hits: number }>();
  if (!limit || limit.hits > 30)
    throw new SeatingError(
      429,
      "Too many seating searches. Try again in a few minutes.",
    );

  const { results } = await db
    .prepare(
      "SELECT p.exam_date AS date, p.session, p.starts_at AS startsAt, p.title, a.assignment " +
        "FROM exam_seating_assignments a JOIN exam_seating_publications p USING (exam_date, session) " +
        "WHERE a.exam_date = ? AND a.registration_id = ? ORDER BY CASE p.session WHEN 'FN' THEN 0 ELSE 1 END",
    )
    .bind(date, id)
    .all<{
      date: string;
      session: ExamSession;
      startsAt: string;
      title: string;
      assignment: string;
    }>();
  return results.map(({ assignment, ...exam }): SeatingLookup => {
    const saved: SeatingAssignment = JSON.parse(assignment);
    return {
      ...exam,
      ...saved,
      seat: saved.seatRule === seatingRule ? saved.seat : null,
    };
  });
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new SeatingError(400, "Check the exam seating data.");
  return value as Record<string, unknown>;
}

function text(value: unknown, maximum: number) {
  if (typeof value !== "string" || value.length > maximum)
    throw new SeatingError(400, "A seating field is missing or too long.");
  return value;
}

function nullableNumber(value: unknown, maximum: number) {
  if (value === null) return null;
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 0 ||
    value > maximum
  ) {
    throw new SeatingError(400, "Check the numeric seating fields.");
  }
  return value;
}

function readRoom(value: unknown): DraftRoom {
  const room = record(value);
  const layout = record(room.layout);
  if (layout.perBench !== 2 && layout.perBench !== 3)
    throw new SeatingError(400, "Choose two or three seats per bench.");
  if (
    (layout.order !== "rows" && layout.order !== "columns") ||
    !["departments", "printed", "alternate"].includes(
      String(layout.rosterOrder),
    ) ||
    typeof layout.estimate !== "boolean"
  ) {
    throw new SeatingError(400, "Check the bench and roster order.");
  }
  const checkedLayout: SeatLayout = {
    rows: nullableNumber(layout.rows, 30) ?? 0,
    columns: nullableNumber(layout.columns, 12) ?? 0,
    perBench: layout.perBench,
    order: "columns",
    rosterOrder: "departments",
    estimate: layout.estimate,
  };
  if (
    !Array.isArray(room.groups) ||
    room.groups.length === 0 ||
    room.groups.length > 20
  ) {
    throw new SeatingError(
      400,
      "A room must contain one to twenty subject rosters.",
    );
  }
  const groups = room.groups.map((value): SubjectRoster => {
    const group = record(value);
    return {
      subject: text(group.subject, 24),
      printedCount: nullableNumber(group.printedCount, 1600),
      registrationList: text(group.registrationList, 32_000),
    };
  });
  return {
    room: text(room.room, 64),
    block: text(room.block, 48),
    floorOverride: nullableNumber(room.floorOverride, 20),
    printedTotal: nullableNumber(room.printedTotal, 1600),
    groups,
    layout: checkedLayout,
  };
}

export async function publishSeating(
  db: D1Database,
  input: Record<string, unknown>,
): Promise<ExamPublication> {
  const { date, session, rooms, reviewed, expectedRevision } = input;
  if (!validExamDate(date) || (session !== "FN" && session !== "AN"))
    throw new SeatingError(400, "Select the exam date and session.");
  if (reviewed !== true)
    throw new SeatingError(
      400,
      "Confirm that the room labels and rosters match the notice.",
    );
  if (
    typeof expectedRevision !== "string" ||
    (expectedRevision !== "" && !/^[a-f0-9-]{36}$/.test(expectedRevision))
  ) {
    throw new SeatingError(400, "Refresh the seating page before publishing.");
  }
  if (!Array.isArray(rooms) || !rooms.length || rooms.length > 64)
    throw new SeatingError(400, "Add one to 64 rooms to this publication.");
  const title = text(input.title, 140).trim();
  const startsAt = text(input.startsAt, 5);
  if (startsAt && !/^([01]\d|2[0-3]):[0-5]\d$/.test(startsAt))
    throw new SeatingError(400, "Enter the exam start time.");
  const draft = rooms.map(readRoom);
  const checked = reviewRooms(draft);
  const invalidRoom = checked.findIndex((room) => room.errors.length);
  if (invalidRoom >= 0)
    throw new SeatingError(
      400,
      "Check room " +
        (invalidRoom + 1) +
        " before publishing. " +
        checked[invalidRoom].errors[0],
    );
  const count = checked.reduce((total, room) => total + room.count, 0);
  if (count > 1600)
    throw new SeatingError(
      400,
      "One publication can contain at most 1,600 students.",
    );
  const entries = draft.flatMap((room, index) =>
    assignSeats(room, checked[index]),
  );
  const revision = crypto.randomUUID();
  const publishedAt = Date.now();
  const publication = {
    date,
    session,
    startsAt,
    title,
    revision,
    publishedAt,
    studentCount: entries.length,
    seatRule: seatingRule,
  } satisfies ExamPublication;
  const update = expectedRevision
    ? db
        .prepare(
          "UPDATE exam_seating_publications SET starts_at = ?, title = ?, revision = ?, published_at = ?, student_count = ? " +
            "WHERE exam_date = ? AND session = ? AND revision = ?",
        )
        .bind(
          startsAt,
          title,
          revision,
          publishedAt,
          entries.length,
          date,
          session,
          expectedRevision,
        )
    : db
        .prepare(
          "INSERT INTO exam_seating_publications(exam_date, session, starts_at, title, revision, published_at, student_count) " +
            "VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(exam_date, session) DO NOTHING",
        )
        .bind(
          date,
          session,
          startsAt,
          title,
          revision,
          publishedAt,
          entries.length,
        );
  const ownRevision =
    "EXISTS (SELECT 1 FROM exam_seating_publications WHERE exam_date = ? AND session = ? AND revision = ?)";
  const [saved] = await db.batch([
    update,
    db
      .prepare(
        "DELETE FROM exam_seating_assignments WHERE exam_date = ? AND session = ? AND " +
          ownRevision,
      )
      .bind(date, session, date, session, revision),
    db
      .prepare(
        "INSERT INTO exam_seating_assignments(exam_date, session, registration_id, assignment) " +
          "SELECT ?, ?, json_extract(value, '$.id'), json_extract(value, '$.assignment') FROM json_each(?) WHERE " +
          ownRevision,
      )
      .bind(date, session, JSON.stringify(entries), date, session, revision),
  ]);
  if (saved.meta.changes !== 1)
    throw new SeatingError(
      409,
      "This seating list changed while you were reviewing it. Refresh and review the replacement.",
    );
  return publication;
}
