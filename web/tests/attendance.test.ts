import { expect, test } from "bun:test";
import {
  classesCanMiss,
  classesToAttend,
  mergeLessons,
  summarize,
  transformAttendance,
} from "@bunkmate/core/attendance";
import type { ManualMark } from "@bunkmate/core/attendance-types";

const wire = {
  courses: { "7": { id: 7, name: "Mathematics", code: "MAT101" } },
  attendanceTypes: {
    "1": { name: "Present", positive_report_value: 1 },
    "2": { name: "Absent", positive_report_value: 0 },
    "3": { name: "Duty Leave", positive_report_value: 1 },
  },
  studentAttendanceData: {
    "20261116": {
      "261": { course: 7, attendance: 1 },
      "262": { course: 7, attendance: 2 },
      "263": { course: 7, attendance: 3 },
    },
  },
};

test("preserves professor attendance and counts a manual class once", () => {
  const { subjects, lessons } = transformAttendance(wire);
  const mark: ManualMark = {
    subjectId: "7",
    date: "2026-11-16",
    hour: 4,
    value: "present",
  };
  expect(
    summarize(subjects[0], mergeLessons(lessons, [mark]), lessons),
  ).toMatchObject({ total: 4, attended: 3, percentage: 75, status: "warning" });
});

test("retains conflict decisions across refresh and reopens them if the teacher mark changes", () => {
  const { subjects, lessons } = transformAttendance(wire);
  const mark: ManualMark = {
    subjectId: "7",
    date: "2026-11-16",
    hour: 2,
    value: "present",
  };
  expect(
    summarize(subjects[0], mergeLessons(lessons, [mark]), lessons),
  ).toMatchObject({ attended: 2, conflicts: 1 });
  const resolved: ManualMark = {
    ...mark,
    resolution: { choice: "mine", teacherValue: "absent" },
  };
  expect(
    summarize(subjects[0], mergeLessons(lessons, [resolved]), lessons),
  ).toMatchObject({ attended: 3, conflicts: 0 });

  const changed = lessons.map((entry) =>
    entry.hour === 2
      ? { ...entry, teacher: "present" as const, final: "present" as const }
      : entry,
  );
  const stale: ManualMark = { ...resolved, value: "absent" };
  expect(
    mergeLessons(changed, [stale]).find((entry) => entry.hour === 2),
  ).toMatchObject({ final: "present", conflict: true });
});

test("projects future classes using integer arithmetic at threshold boundaries", () => {
  expect(classesToAttend(10, 6)).toBe(6);
  expect(classesToAttend(10, 8)).toBe(0);
  expect(classesCanMiss(19, 17)).toBe(1);
  expect(classesCanMiss(10, 8)).toBe(0);
});
