import test from "node:test";
import assert from "node:assert/strict";
import { selectSchedule } from "../../src/features/schedule/schedule-query.ts";
import { selectDeadlines, filterDeadlines } from "../../src/features/deadlines/deadline-query.ts";
import { confirmRemoval } from "../../src/shell/removal.ts";

const now = { date: "2026-12-15", time: "10:00" };
const lesson = {
  id: "morning",
  subjectId: "s1",
  semesterId: "sem",
  date: now.date,
  start: "10:00",
  end: "11:20",
};
const data = {
  semesters: [{ id: "sem", active: true, start: "2026-09-01" }],
  subjects: [
    { id: "s1", name: "Соціологія" },
    { id: "s2", name: "Педагогіка" },
  ],
  teachers: [],
  lessons: [
    { ...lesson, id: "sunday", date: "2026-12-20", subjectId: "s2" },
    { ...lesson, id: "cancelled", status: "cancelled", start: "09:30" },
    { ...lesson, id: "early", start: "08:40", end: "10:00" },
    lesson,
    { ...lesson, id: "previous", semesterId: "old", date: "2026-11-05" },
  ],
  tasks: [
    { id: "tomorrow", subjectId: "s2", dueDate: "2026-12-16" },
    { id: "expired", dueDate: now.date, dueTime: "09:59" },
    { id: "hidden", dueDate: now.date, classroomSource: { hidden: true } },
    { id: "end-of-day", subjectId: "s1", dueDate: now.date },
    {
      id: "now",
      lessonId: lesson.id,
      title: "Есе",
      dueDate: now.date,
      dueTime: "10:00",
      attachments: [{ name: "plan.pdf" }],
    },
    { id: "undated" },
  ],
  attendance: [
    { id: "mark", lessonId: "morning" },
    { id: "other", lessonId: "sunday" },
  ],
};
const ids = (rows) => rows.map((row) => row.id);

test("class at the start time replaces the one that just ended and skips cancelled classes", () => {
  const plan = selectSchedule(data, now, { date: now.date, semester: "", subject: "" });
  assert.equal(plan.current.id, "morning");
  assert.equal(plan.next.id, "sunday");
  assert.deepEqual(ids(plan.todayLessons), ["early", "morning"]);
  assert.deepEqual(ids(plan.weekLessons), ["early", "cancelled", "morning", "sunday"]);
  assert.equal(plan.weekDays[0], "2026-12-14");
  assert.equal(plan.weekDays[6], "2026-12-20");
  assert.equal(data.lessons[0].id, "sunday");
});

test("browsing another week and subject does not change the current class", () => {
  const plan = selectSchedule(data, now, { date: "2026-11-08", semester: "all", subject: "s1" });
  assert.deepEqual(ids(plan.weekLessons), ["previous"]);
  assert.equal(plan.focus.id, "morning");
  assert.equal(plan.selectedSemester, null);
});

test("deadline at the current minute is still upcoming, no time means 23:59", () => {
  const { tasks, upcoming, taskStatus } = selectDeadlines(data, now);
  assert.deepEqual(ids(upcoming), ["now", "end-of-day", "tomorrow"]);
  assert.equal(
    tasks.some((t) => t.id === "hidden"),
    false,
  );
  assert.equal(taskStatus(tasks.find((t) => t.id === "undated")).name, "Без дедлайну");
  assert.equal(taskStatus(upcoming[0]).name, "Сьогодні");
  assert.equal(taskStatus(upcoming[2]).name, "Завтра");
  assert.equal(taskStatus(tasks.find((t) => t.id === "expired")).name, "Термін минув");
});

test("deadline list uses the linked class subject, inclusive dates and selected period", () => {
  const { tasks } = selectDeadlines(data, now);
  const range = { from: now.date, to: now.date, subject: "s1", period: "all" };
  assert.deepEqual(ids(filterDeadlines(tasks, now, range)), ["now", "end-of-day"]);
  assert.deepEqual(ids(filterDeadlines(tasks, now, { ...range, subject: "", period: "past" })), [
    "expired",
  ]);
  assert.deepEqual(ids(filterDeadlines(tasks, now, { period: "upcoming" })), [
    "now",
    "end-of-day",
    "tomorrow",
  ]);
});

test("lesson removal explains saved and draft marks, linked work and attachments at the reviewed revision", () => {
  const draft = { a: { lessonId: "morning" }, b: { lessonId: "sunday" } };
  const confirmation = confirmRemoval("lessons", lesson, { data, revision: 42 }, draft);
  assert.equal(confirmation.type, "delete-lesson");
  assert.equal(confirmation.value.revision, 42);
  for (const line of [
    "Соціологія",
    "Відміток у журналі: 1.",
    "Незбережені відмітки журналу: 1.",
    "Есе",
    "plan.pdf",
  ]) {
    assert.ok(confirmation.value.message.includes(line), line);
  }
  const task = confirmRemoval("tasks", data.tasks[4], { data, revision: 42 }, draft);
  assert.equal(task.type, "delete-task");
  assert.match(task.value.message, /plan\.pdf/);
  assert.equal(confirmRemoval("subjects", data.subjects[0], { data, revision: 42 }, draft), null);
});
