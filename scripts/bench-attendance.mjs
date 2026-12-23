import { indexAbsences } from "../src/domain/attendance.ts";

const students = Array.from({ length: 40 }, (_, i) => ({ id: "student-" + i }));
const lessons = Array.from({ length: 300 }, (_, i) => ({ id: "lesson-" + i }));
const visible = lessons.slice(0, 240);
const records = lessons.flatMap((lesson, i) =>
  students
    .filter((_, j) => (i + j) % 5 === 0)
    .map((student) => ({ lessonId: lesson.id, studentId: student.id, status: "absent" })),
);

// Include the cost of building the index, every visible cell and each row total.
export function benchmarkAttendance() {
  const absences = indexAbsences(records, visible);
  let checksum = 0;
  for (const student of students) {
    const missed = absences.get(student.id);
    for (const lesson of visible) {
      if (missed?.has(lesson.id)) checksum++;
    }
    checksum += missed?.size ?? 0;
  }
  return checksum;
}
