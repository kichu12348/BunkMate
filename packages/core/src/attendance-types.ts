import type { AttendanceType, Course, DailyAttendance } from "./api-types";

export type Mark = "present" | "absent";
export type Status = "danger" | "warning" | "safe";

export interface Slot {
  subjectId: string;
  date: string;
  hour: number;
}

export interface ManualMark extends Slot {
  value: Mark;
  resolution?: { choice: "teacher" | "mine"; teacherValue: Mark };
}

export interface Lesson extends Slot {
  teacher: Mark | null;
  marked: Mark | null;
  final: Mark | null;
  conflict: boolean;
}

export interface Subject {
  id: string;
  name: string;
  code: string;
  total: number;
  attended: number;
}

export interface AttendanceSnapshot {
  subjects: Subject[];
  lessons: Lesson[];
  updatedAt: number;
}

export interface AttendanceWire {
  courses: Record<string, Pick<Course, "id" | "name" | "code">>;
  attendanceTypes: Record<
    string,
    Pick<AttendanceType, "name" | "positive_report_value">
  >;
  studentAttendanceData: Record<
    string,
    Record<string, Pick<DailyAttendance[string], "course" | "attendance">>
  >;
}
