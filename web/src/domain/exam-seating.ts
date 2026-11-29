export const examSessions = { FN: "Forenoon", AN: "Afternoon" } as const;
export type ExamSession = keyof typeof examSessions;
export const seatingRule = "departments-columns-v1";
export const defaultSeatLayout = {
  rows: 6,
  columns: 3,
  perBench: 2,
  order: "columns",
  rosterOrder: "departments",
  estimate: true,
} as const;

export interface SeatLayout {
  rows: number;
  columns: number;
  perBench: 2 | 3;
  order: "rows" | "columns";
  rosterOrder: "departments" | "printed" | "alternate";
  estimate: boolean;
}

export interface SubjectRoster {
  subject: string;
  printedCount: number | null;
  registrationList: string;
}

export interface DraftRoom {
  room: string;
  block: string;
  floorOverride: number | null;
  printedTotal: number | null;
  groups: SubjectRoster[];
  layout: SeatLayout;
}

export interface SeatPosition {
  row: number;
  column: number;
  benchPosition: number;
  rows: number;
  columns: number;
  perBench: number;
}

export interface SeatingAssignment {
  room: string;
  block: string;
  floor: number | null;
  subject: string;
  seat: SeatPosition | null;
  seatRule?: string;
}

export interface ExamPublication {
  date: string;
  session: ExamSession;
  startsAt: string;
  title: string;
  revision: string;
  publishedAt: number;
  studentCount: number;
  seatRule?: string | null;
}

export interface SeatingLookup extends SeatingAssignment {
  date: string;
  session: ExamSession;
  startsAt: string;
  title: string;
}

export function validExamDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^20\d{2}-\d{2}-\d{2}$/.test(value))
    return false;
  const date = new Date(value + "T00:00:00Z");
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

export function normalizeRegisterId(value: string) {
  const normalized = value.toUpperCase().replace(/[\s-]+/g, "");
  return /^[A-Z]{2,6}\d{2}[A-Z]{2,4}\d{3,5}$/.test(normalized)
    ? normalized
    : "";
}

export function registerDepartment(value: string) {
  return (
    normalizeRegisterId(value).match(/\d{2}([A-Z]{2,4})\d{3,5}$/)?.[1] ?? ""
  );
}

export function roomFloor(room: string) {
  const match = /^(?:room\s+)?([1-5])\d{2}[a-z]?$/i.exec(room.trim());
  return match ? Number(match[1]) - 1 : null;
}

export function floorLabel(floor: number | null) {
  if (floor === null) return "Floor not listed";
  return (
    [
      "Ground floor",
      "First floor",
      "Second floor",
      "Third floor",
      "Fourth floor",
    ][floor] ?? "Floor " + floor
  );
}

export function splitRegisterList(value: string) {
  const ids: string[] = [];
  const rejected: string[] = [];
  for (const token of value.trim().split(/[\s,;|]+/)) {
    if (!token) continue;
    const id = normalizeRegisterId(token);
    if (id) ids.push(id);
    else rejected.push(token);
  }
  return { ids, rejected };
}

function isInteger(
  input: unknown,
  minimum: number,
  maximum: number,
): input is number {
  return (
    typeof input === "number" &&
    Number.isInteger(input) &&
    input >= minimum &&
    input <= maximum
  );
}

export function validLayout(layout: SeatLayout) {
  return (
    isInteger(layout.rows, 1, 30) &&
    isInteger(layout.columns, 1, 12) &&
    (layout.perBench === 2 || layout.perBench === 3) &&
    (layout.order === "rows" || layout.order === "columns") &&
    ["departments", "printed", "alternate"].includes(layout.rosterOrder) &&
    typeof layout.estimate === "boolean"
  );
}

export function seatFor(
  index: number,
  layout: SeatLayout,
): SeatPosition | null {
  if (
    !layout.estimate ||
    index < 0 ||
    index >= layout.rows * layout.columns * layout.perBench
  )
    return null;
  const benches = layout.rows * layout.columns;
  const bench = index % benches;
  const row =
    layout.order === "rows"
      ? Math.floor(bench / layout.columns)
      : bench % layout.rows;
  const column =
    layout.order === "rows"
      ? bench % layout.columns
      : Math.floor(bench / layout.rows);
  return {
    row: row + 1,
    column: column + 1,
    benchPosition: Math.floor(index / benches) + 1,
    rows: layout.rows,
    columns: layout.columns,
    perBench: layout.perBench,
  };
}

export function emptyRoom(room = ""): DraftRoom {
  return {
    room,
    block: "",
    floorOverride: null,
    printedTotal: null,
    groups: [{ subject: "", printedCount: null, registrationList: "" }],
    layout: {
      ...defaultSeatLayout,
      estimate: !room || roomFloor(room) !== null,
    },
  };
}

interface CheckedRoom {
  errors: string[];
  count: number;
  groups: { subject: string; ids: string[] }[];
}

function checkRoom(room: DraftRoom): CheckedRoom {
  const errors: string[] = [];
  if (!room.room.trim() || room.room.trim().length > 64)
    errors.push("Enter the printed room name or number.");
  if (room.block.trim().length > 48) errors.push("Use a shorter block name.");
  if (room.floorOverride !== null && !isInteger(room.floorOverride, 0, 20))
    errors.push("Choose a valid floor.");
  if (!validLayout(room.layout)) errors.push("Check the room layout.");
  if (!room.groups.length) errors.push("Add at least one subject roster.");
  const groups = room.groups.map((group, index) => {
    const label = "Subject " + (index + 1);
    const subject = group.subject.trim().toUpperCase();
    const { ids, rejected } = splitRegisterList(group.registrationList);
    if (!/^[A-Z0-9][A-Z0-9 /-]{1,23}$/.test(subject))
      errors.push(label + " needs a valid subject code.");
    if (!ids.length)
      errors.push(label + " needs at least one registration ID.");
    if (rejected.length)
      errors.push(
        label +
          " has " +
          rejected.length +
          " invalid registration " +
          (rejected.length === 1 ? "ID." : "IDs."),
      );
    if (group.printedCount !== null && group.printedCount !== ids.length) {
      errors.push(
        label +
          " has " +
          ids.length +
          " readable IDs. The printed count is " +
          group.printedCount +
          ".",
      );
    }
    return { subject, ids };
  });
  const count = groups.reduce((total, group) => total + group.ids.length, 0);
  if (room.printedTotal === null)
    errors.push("Enter the printed room total to verify the roster.");
  else if (room.printedTotal !== count)
    errors.push(
      "This room has " +
        count +
        " readable IDs. The printed total is " +
        room.printedTotal +
        ".",
    );
  if (
    room.layout.estimate &&
    count > room.layout.rows * room.layout.columns * room.layout.perBench
  ) {
    errors.push(
      "The roster exceeds the selected bench capacity. Update the layout or turn off seat estimates for this room.",
    );
  }
  if (room.layout.estimate && validLayout(room.layout)) {
    const departments = new Map<string, number>();
    for (const group of groups)
      for (const id of group.ids) {
        const department = registerDepartment(id);
        departments.set(department, (departments.get(department) ?? 0) + 1);
      }
    const benches = room.layout.rows * room.layout.columns;
    for (const [department, students] of departments)
      if (students > benches) {
        errors.push(
          department +
            " has " +
            students +
            " students but only " +
            benches +
            " benches. Increase rows or columns, or turn off seat estimates. Each bench can seat only one student per department.",
        );
      }
  }
  return { errors, count, groups };
}

export function reviewRooms(rooms: DraftRoom[]) {
  const checked = rooms.map(checkRoom);
  const registrations = new Map<string, number>();
  const roomsByName = new Map<string, number>();
  const addError = (index: number, error: string) => {
    if (!checked[index].errors.includes(error))
      checked[index].errors.push(error);
  };
  for (const [index, room] of rooms.entries()) {
    const key = (room.room.trim() + "/" + room.block.trim()).toUpperCase();
    if (room.room.trim()) {
      const first = roomsByName.get(key);
      if (first !== undefined) {
        addError(first, "This room and block appear more than once.");
        addError(index, "This room and block appear more than once.");
      } else roomsByName.set(key, index);
    }
    for (const group of checked[index].groups) {
      for (const id of group.ids) {
        const first = registrations.get(id);
        if (first !== undefined) {
          addError(first, "Duplicate registration ID " + id + ".");
          addError(index, "Duplicate registration ID " + id + ".");
        } else registrations.set(id, index);
      }
    }
  }
  return checked;
}

export function assignSeats(room: DraftRoom, checked: CheckedRoom) {
  const floor = room.floorOverride ?? roomFloor(room.room);
  const students = checked.groups.flatMap((group) =>
    group.ids.map((id) => ({ id, subject: group.subject })),
  );
  const assignment = (
    { id, subject }: (typeof students)[number],
    seat: SeatPosition | null,
  ) => ({
    id,
    assignment: {
      room: room.room.trim(),
      block: room.block.trim(),
      floor,
      subject,
      seat,
      seatRule: seatingRule,
    },
  });
  if (!room.layout.estimate)
    return students.map((student) => assignment(student, null));
  const byDepartment = new Map<string, typeof students>();
  for (const student of students) {
    const department = registerDepartment(student.id);
    if (!byDepartment.has(department)) byDepartment.set(department, []);
    byDepartment.get(department)!.push(student);
  }
  const departments = [...byDepartment.values()].map((students, order) => ({
    students,
    order,
    next: 0,
  }));
  const benches = room.layout.rows * room.layout.columns;
  if (
    !validLayout(room.layout) ||
    students.length > benches * room.layout.perBench ||
    departments.some((department) => department.students.length > benches)
  ) {
    throw new Error("The department rosters do not fit this bench layout.");
  }
  const assigned: ReturnType<typeof assignment>[] = [];
  for (let bench = 0; bench < benches; bench++) {
    // Serve the largest remaining departments first so a feasible roster cannot
    // strand students at the back. Each department gets at most one seat per bench.
    const occupants = departments
      .filter((department) => department.next < department.students.length)
      .sort(
        (a, b) =>
          b.students.length - b.next - (a.students.length - a.next) ||
          a.order - b.order,
      )
      .slice(0, room.layout.perBench)
      .sort((a, b) => a.order - b.order);
    const positions = new Set<number>();
    for (const department of occupants) {
      let position = department.order % room.layout.perBench;
      while (positions.has(position))
        position = (position + 1) % room.layout.perBench;
      positions.add(position);
      assigned.push(
        assignment(
          department.students[department.next++],
          seatFor(position * benches + bench, {
            ...room.layout,
            order: "columns",
          }),
        ),
      );
    }
  }
  return assigned;
}
