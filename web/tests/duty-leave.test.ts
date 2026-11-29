import { expect, test } from "bun:test";
import { dutyLeaveImpact } from "@bunkmate/core/duty-leave";
import type {
  AttendanceSnapshot,
  Lesson,
} from "@bunkmate/core/attendance-types";

test("projects only matching absent periods and never counts overlapping duty leaves twice", () => {
  const day = "2026-11-28";
  const lessons: Lesson[] = [
    {
      subjectId: "7",
      date: day,
      hour: 1,
      teacher: "present",
      marked: null,
      final: "present",
      conflict: false,
    },
    {
      subjectId: "7",
      date: day,
      hour: 2,
      teacher: "absent",
      marked: null,
      final: "absent",
      conflict: false,
    },
    {
      subjectId: "7",
      date: "2026-11-29",
      hour: 1,
      teacher: "absent",
      marked: null,
      final: "absent",
      conflict: false,
    },
  ];
  const subject = {
    id: "7",
    name: "Data Structures",
    code: "CST201",
    total: 3,
    attended: 1,
  };
  const snapshot: AttendanceSnapshot = {
    subjects: [subject],
    lessons,
    updatedAt: 0,
  };
  const impact = dutyLeaveImpact(snapshot, lessons, [
    { id: "specific", date: day, hours: [2] },
    { id: "overlap", date: day, hours: "full_day" },
    { id: "uncovered", date: day, hours: [1] },
  ]);
  expect(impact.covered).toEqual(new Set(["specific", "overlap"]));
  expect(impact.impacts[0].current).toBe(33.33);
  expect(impact.impacts[0].projected).toBeCloseTo(66.67, 2);

  const migrated = dutyLeaveImpact(snapshot, lessons, [
    { id: "legacy", date: day, endDate: "2026-11-29", hours: "full_day" },
  ]);
  expect(migrated.covered.has("legacy")).toBe(true);
  expect(migrated.impacts[0].projected).toBe(100);
});
