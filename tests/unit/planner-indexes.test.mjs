import assert from "node:assert/strict";
import test from "node:test";
import { selectDeadlines } from "../../src/features/deadlines/deadline-query.ts";
import * as schedule from "../../src/features/schedule/schedule-query.ts";

const now = { date: "2026-12-15", time: "10:00" };
const course = { id: "s1", name: "Основи права", teacherId: "t1" };
const morning = {
  id: "morning",
  subjectId: course.id,
  date: now.date,
  start: "10:00",
  end: "11:20",
};
const parallel = { ...morning, id: "parallel" };
const exam = { ...morning, id: "exam", type: "Екзамен", end: "12:15" };
const weekend = { ...exam, id: "weekend", date: "2026-12-20" };
const lessons = [morning, parallel, exam, weekend];
const data = {
  semesters: [],
  subjects: [course],
  teachers: [{ id: "t1", name: "Лектор" }],
  lessons,
  tasks: [
    { id: "first", lessonId: "morning", dueDate: now.date },
    { id: "second", lessonId: "morning" },
    { id: "hidden", lessonId: "morning", classroomSource: { hidden: true } },
    { id: "orphan", lessonId: "old", subjectId: "s1", dueDate: now.date },
    { id: "general", dueDate: now.date },
  ],
};

test("only visible tasks linked to existing lessons contribute to card counts", () => {
  const { tasks, taskCountByLesson } = selectDeadlines(data, now);
  assert.deepEqual([...taskCountByLesson], [["morning", 2]]);
  assert.equal(tasks[0].lesson, morning);
  assert.equal(tasks[0].resolved.teacher, "Лектор");
  assert.equal(tasks[2].resolved.name, course.name);
  assert.equal(tasks[3].resolved.name, "Загальний дедлайн");
});

test("week grid keeps empty slots, distinct end times and parallel classes", () => {
  const slots = [
    { start: "08:30", end: "09:50" },
    { start: "10:00", end: "11:20" },
  ];
  const grid = schedule.buildWeekGrid(slots, lessons);
  assert.deepEqual(
    grid.map(({ start, end }) => [start, end]),
    [
      ["08:30", "09:50"],
      ["10:00", "11:20"],
      ["10:00", "12:15"],
    ],
  );
  assert.equal(grid[0].days.size, 0);
  assert.deepEqual(grid[1].days.get(now.date), [morning, parallel]);
  assert.deepEqual(grid[2].days.get(now.date), [exam]);
  assert.deepEqual(grid[2].days.get(weekend.date), [weekend]);
});

test("daily schedule lists use the same semester and subject filters as the week", () => {
  const selection = { date: now.date, semester: "all", subject: course.id };
  const plan = schedule.selectSchedule(
    { ...data, lessons: [...lessons, { ...exam, id: "other", subjectId: "other" }] },
    now,
    selection,
  );
  assert.deepEqual(plan.weekByDay.get(now.date), [morning, parallel, exam]);
  assert.equal(plan.weekByDay.has("2026-12-16"), false);
  assert.deepEqual(plan.weekByDay.get(weekend.date), [weekend]);
});
