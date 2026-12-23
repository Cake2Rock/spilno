import { attendanceStatus } from "./lessons.ts";
import type { AttendanceStatus, Entity } from "./models.ts";

export type AttendanceEdit = {
  lessonId: string;
  studentId: string;
  status: AttendanceStatus;
};
export type AttendanceDraft = Record<string, AttendanceEdit & { previous: AttendanceStatus }>;
type Absences = ReadonlyMap<string, ReadonlySet<string>>;

export function attendanceId(lessonId: string, studentId: string) {
  return lessonId + "_" + studentId;
}

export function indexAbsences(records: Entity[], lessons?: Entity[]): Absences {
  const visible = lessons && new Set(lessons.map((lesson) => lesson.id));
  const byStudent = new Map<string, Set<string>>();
  for (const record of records) {
    if (visible && !visible.has(record.lessonId)) continue;
    if (attendanceStatus(record) !== "absent") continue;
    const missed = byStudent.get(record.studentId);
    if (missed) missed.add(record.lessonId);
    else byStudent.set(record.studentId, new Set([record.lessonId]));
  }
  return byStudent;
}

export function stageAttendance(
  draft: AttendanceDraft,
  saved: Absences,
  edits: AttendanceEdit[],
): AttendanceDraft {
  const next = { ...draft };
  for (const edit of edits) {
    const id = attendanceId(edit.lessonId, edit.studentId);
    const previous =
      next[id]?.previous ?? (saved.get(edit.studentId)?.has(edit.lessonId) ? "absent" : "present");
    if (edit.status === previous) delete next[id];
    else next[id] = { ...edit, previous };
  }
  return next;
}

export function applyAttendanceDraft(saved: Entity[], draft: AttendanceDraft): Entity[] {
  return [
    ...saved.filter((a) => !draft[a.id]),
    ...Object.entries(draft)
      .filter(([, edit]) => edit.status === "absent")
      .map(([id, edit]) => ({
        id,
        lessonId: edit.lessonId,
        studentId: edit.studentId,
        status: edit.status,
        absent: true,
      })),
  ];
}
