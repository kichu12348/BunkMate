import {
  formatPercentage,
  generateAcademicYears,
  generateSemesters,
  getAttendanceStatus,
  getTimeAgo,
  normalizeAttendance,
  projectClassesToAttend,
  projectClassesCanMiss,
} from "./attendance-helpers";
import type {
  AttendanceSnapshot,
  AttendanceWire,
  Lesson,
  ManualMark,
  Mark,
  Slot,
  Subject,
} from "./attendance-types";

export function normalizeMark(name?: string): Mark | null {
  const mark = normalizeAttendance(name);
  return mark === "none" ? null : mark;
}

export function formatDate(date: Date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");
}

export function localDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function slotKey({ date, hour }: Slot) {
  return date + "/" + hour;
}

export function transformAttendance(data: AttendanceWire): AttendanceSnapshot {
  if (!data?.courses || !data.attendanceTypes || !data.studentAttendanceData) {
    throw new Error(
      "The student service returned an invalid attendance report.",
    );
  }
  const subjects = new Map<string, Subject>(
    Object.values(data.courses).map((course) => [
      String(course.id),
      {
        id: String(course.id),
        name: course.name,
        code: course.code,
        total: 0,
        attended: 0,
      },
    ]),
  );
  const lessons: Lesson[] = [];
  for (const [dateKey, daily] of Object.entries(data.studentAttendanceData)) {
    if (!/^\d{8}$/.test(dateKey)) continue;
    const date =
      dateKey.slice(0, 4) + "-" + dateKey.slice(4, 6) + "-" + dateKey.slice(6);
    for (const [session, record] of Object.entries(daily)) {
      const subject = subjects.get(String(record.course));
      if (!subject) continue;
      const attendance = data.attendanceTypes[String(record.attendance)];
      subject.total++;
      if (attendance && attendance.positive_report_value > 0)
        subject.attended++;
      const hour = Number(session) - 260;
      if (hour < 1 || hour > 6 || !Number.isInteger(hour)) continue;
      const teacher = normalizeMark(attendance?.name);
      lessons.push({
        subjectId: subject.id,
        date,
        hour,
        teacher,
        marked: null,
        final: teacher,
        conflict: false,
      });
    }
  }
  return { subjects: [...subjects.values()], lessons, updatedAt: Date.now() };
}

export function mergeLessons(
  official: Lesson[],
  marks: ManualMark[],
): Lesson[] {
  const result = new Map(
    official.map((lesson) => [
      lesson.subjectId + "/" + slotKey(lesson),
      lesson,
    ]),
  );
  for (const mark of marks) {
    const key = mark.subjectId + "/" + slotKey(mark);
    const teacher = result.get(key)?.teacher ?? null;
    const differs = teacher !== null && teacher !== mark.value;
    const resolution =
      mark.resolution?.teacherValue === teacher
        ? mark.resolution.choice
        : undefined;
    result.set(key, {
      subjectId: mark.subjectId,
      date: mark.date,
      hour: mark.hour,
      teacher,
      marked: mark.value,
      conflict: differs && !resolution,
      final: differs && resolution !== "mine" ? teacher : mark.value,
    });
  }
  return [...result.values()];
}

export function summarize(
  subject: Subject,
  schedule: Lesson[],
  official: Lesson[],
) {
  const officialSlots = new Set(
    official.filter((lesson) => lesson.subjectId === subject.id).map(slotKey),
  );
  let total = subject.total;
  let attended = subject.attended;
  let manual = 0;
  let conflicts = 0;
  for (const lesson of schedule) {
    if (lesson.subjectId !== subject.id || !lesson.marked) continue;
    manual++;
    if (lesson.conflict) conflicts++;
    if (!officialSlots.has(slotKey(lesson))) {
      total++;
      if (lesson.final === "present") attended++;
    } else if (lesson.teacher !== lesson.final) {
      if (lesson.final === "present") attended++;
      else if (lesson.teacher === "present") attended--;
    }
  }
  attended = Math.max(0, Math.min(total, attended));
  const percentage = total ? Math.round((attended * 10000) / total) / 100 : 0;
  return {
    total,
    attended,
    manual,
    conflicts,
    percentage,
    status: getAttendanceStatus(percentage),
  };
}

export {
  formatPercentage as percentage,
  generateAcademicYears as academicYears,
  getAttendanceStatus as attendanceStatus,
  getTimeAgo as timeAgo,
  projectClassesToAttend as classesToAttend,
  projectClassesCanMiss as classesCanMiss,
};

export const semesters = generateSemesters();
