import { attendanceId } from "../../domain/attendance.ts";
import {
  attendanceStatus,
  type AttendanceStatus,
  type Data,
  eligible,
} from "../../domain/index.ts";
import { HttpError } from "../http/response.ts";
import type { ChangeBody, ChangePlan, RecordChange } from "./types.ts";

function checkedStatus(value: unknown): AttendanceStatus {
  if (value === "absent") return "absent";
  if (value === "present" || value === "unmarked") return "present";
  throw new HttpError("Невідома відмітка");
}

function attendanceChange(
  lessonId: string,
  studentId: string,
  status: AttendanceStatus,
): RecordChange {
  const id = attendanceId(lessonId, studentId);
  if (status === "present") return { kind: "attendance", id, remove: true };
  return { kind: "attendance", value: { id, lessonId, studentId, status, absent: true } };
}

export function planAttendanceBatch(body: ChangeBody, data: Data): ChangePlan {
  const { entries } = body;
  if (!Array.isArray(entries) || !entries.length || entries.length > 2000)
    throw new HttpError("Зберігайте від 1 до 2000 відміток за раз");
  const lessons = new Map(data.lessons.map((lesson) => [lesson.id, lesson]));
  const students = new Map(data.students.map((student) => [student.id, student]));
  const marks = new Map(data.attendance.map((mark) => [mark.id, mark]));
  const seen = new Set<string>();
  const changes: RecordChange[] = [];
  for (const entry of entries) {
    const lesson = lessons.get(entry?.lessonId);
    const student = students.get(entry?.studentId);
    if (!lesson || !student || !eligible(student, lesson))
      throw new HttpError("Студент не належав до групи на дату заняття");
    if (lesson.status === "cancelled") throw new HttpError("Скасоване заняття не можна відмічати");
    const status = checkedStatus(entry.status);
    const previous = checkedStatus(entry.previous);
    const id = attendanceId(lesson.id, student.id);
    if (seen.has(id)) throw new HttpError("Повторна відмітка для однієї студентки й пари");
    seen.add(id);
    const current = attendanceStatus(marks.get(id));
    if (current !== previous && current !== status)
      throw new HttpError(
        "Відмітки змінено в іншому вікні. Скасуйте локальні зміни й перевірте журнал.",
        409,
      );
    changes.push(attendanceChange(lesson.id, student.id, status));
  }
  return { changes };
}

export function planAttendance(body: ChangeBody, data: Data): ChangePlan {
  const lesson = data.lessons.find((item) => item.id === body.lessonId);
  if (!lesson) throw new HttpError("Заняття не знайдено");
  if (lesson.status === "cancelled") throw new HttpError("Скасоване заняття не можна відмічати");
  const status = checkedStatus(body.status ?? (body.absent ? "absent" : "unmarked"));
  const students = data.students.filter(
    (student) => (body.all === true || student.id === body.studentId) && eligible(student, lesson),
  );
  if (!students.length) throw new HttpError("Студент не належав до групи на дату заняття");
  return { changes: students.map((student) => attendanceChange(lesson.id, student.id, status)) };
}
