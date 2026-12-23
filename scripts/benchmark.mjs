import { benchmarkAttendance } from "./bench-attendance.mjs";
import { selectDeadlines } from "../src/features/deadlines/deadline-query.ts";
import { fmt } from "../src/shared/format.ts";

const now = { date: "2026-12-15", time: "10:00" };
const rows = (length, create) => Array.from({ length }, (_, i) => create(i));
const subjects = rows(20, (i) => ({ id: "s" + i, name: "Курс " + i, teacherId: "t" + i }));
const teachers = rows(20, (i) => ({ id: "t" + i, name: "Викладач " + i }));
const lessons = rows(2000, (i) => ({
  id: "l" + i,
  subjectId: subjects[i % subjects.length].id,
  date: now.date,
  start: "11:30",
}));
const tasks = rows(1000, (i) => ({
  id: "d" + i,
  lessonId: lessons[i * 2 + 1].id,
  dueDate: now.date,
}));

function measure(name, calculate) {
  const expected = calculate();
  const samples = rows(11, () => {
    const start = performance.now();
    const result = calculate();
    const elapsed = performance.now() - start;
    if (result !== expected) throw new Error("Нестабільний результат: " + name);
    return elapsed;
  });
  const median = samples.sort((a, b) => a - b)[Math.floor(samples.length / 2)];
  console.log(`${name} — ${median.toFixed(2)} мс (контрольне значення ${expected})`);
}

measure("1000 дедлайнів, 2000 пар", () => {
  const { upcoming } = selectDeadlines({ tasks, lessons, subjects, teachers }, now);
  return upcoming.reduce((sum, task) => sum + task.resolved.name.length, 0);
});
measure("300 підписів дат", () =>
  lessons.slice(0, 300).reduce((sum, lesson) => sum + fmt(lesson.date).length, 0),
);
measure("9600 клітинок журналу та підсумки", benchmarkAttendance);
