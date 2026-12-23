import { test } from "node:test";
import assert from "node:assert/strict";
import { planChange } from "../../src/server/commands/index.ts";
import { resolvedLesson } from "../../src/domain/lessons.ts";

function fixture() {
  return {
    settings: { demo: false },
    subjects: [],
    teachers: [],
    semesters: [],
    slots: [],
    students: [{ id: "student", firstName: "Олена", lastName: "Тестова", joined: "2026-01-01" }],
    lessons: [{ id: "lesson", date: "2026-11-13", status: "scheduled" }],
    tasks: [{ id: "task", lessonId: "lesson", title: "Завдання" }],
    attendance: [
      { id: "lesson_student", lessonId: "lesson", studentId: "student", status: "absent" },
    ],
  };
}

test("switching a series online updates the current and later meetings, with their exam link", () => {
  const data = fixture();
  data.subjects = [{ id: "s", typeLinks: [{ type: "Екзамен", url: "https://example.org/exam" }] }];
  data.semesters = [{ id: "term", start: "2026-09-01", end: "2026-12-31" }];
  data.lessons = ["2026-11-06", "2026-11-13", "2026-11-20"].map((date) => ({
    id: date,
    date,
    seriesId: "weekly",
    subjectId: "s",
    semesterId: "term",
    start: "10:00",
    end: "11:20",
    locationMode: "offline",
    room: "304",
  }));
  const { changes } = planChange(
    {
      action: "save",
      kind: "lessons",
      scope: "series",
      value: { ...data.lessons[1], type: "Екзамен", locationMode: "online", room: "" },
    },
    data,
  );
  assert.deepEqual(
    changes.map(({ value }) => value.date),
    ["2026-11-13", "2026-11-20"],
  );
  for (const { value } of changes) {
    const lesson = resolvedLesson(value, data);
    assert.equal(lesson.locationMode, "online");
    assert.equal(lesson.link, "https://example.org/exam");
  }
});

test("lesson deletion requires confirmation and plans the linked journal and deadlines atomically", () => {
  const data = fixture(),
    before = structuredClone(data);
  assert.throws(
    () => planChange({ action: "delete", kind: "lessons", id: "lesson" }, data),
    /Підтвердьте/,
  );
  const result = planChange(
    { action: "delete", kind: "lessons", id: "lesson", deleteRelated: true },
    data,
  );
  assert.deepEqual(result.changes, [
    { kind: "attendance", id: "lesson_student", remove: true },
    { kind: "tasks", id: "task", remove: true },
    { kind: "lessons", id: "lesson", remove: true },
  ]);
  assert.deepEqual(data, before);
});

test("single and bulk marks store identical absences and skip students outside the group", () => {
  const data = fixture();
  data.attendance = [];
  data.students.push(
    { id: "future", joined: "2027-01-01" },
    { id: "past", joined: "2020-01-01", left: "2026-11-12" },
  );
  const single = { action: "attendance", lessonId: "lesson", studentId: "student", absent: true };
  const batch = {
    action: "attendance-batch",
    entries: [{ ...single, status: "absent", previous: "unmarked" }],
  };
  assert.deepEqual(planChange(single, data).changes, [
    {
      kind: "attendance",
      value: {
        id: "lesson_student",
        lessonId: "lesson",
        studentId: "student",
        status: "absent",
        absent: true,
      },
    },
  ]);
  assert.deepEqual(
    planChange({ ...single, all: true }, data).changes,
    planChange(batch, data).changes,
  );
  assert.deepEqual(planChange({ ...single, absent: false }, data).changes, [
    { kind: "attendance", id: "lesson_student", remove: true },
  ]);
  assert.throws(() => planChange({ ...single, studentId: "past" }, data), /не належав/);
  assert.throws(() => planChange({ ...single, status: "bad" }, data), /Невідома/);
  assert.throws(() => planChange({ ...single, lessonId: "missing" }, data), /не знайдено/);
});

test("an empty or oversized batch, invalid marks and late joiners are rejected", () => {
  const data = fixture();
  const entry = { lessonId: "lesson", studentId: "student", previous: "absent", status: "present" };
  const batch = (entries) => planChange({ action: "attendance-batch", entries }, data);
  for (const entries of [[], Array(2001).fill(entry)]) assert.throws(() => batch(entries), /2000/);
  for (const field of ["status", "previous"])
    assert.throws(() => batch([{ ...entry, [field]: "bad" }]), /Невідома/);
  data.students[0].joined = "2026-11-14";
  assert.throws(() => batch([entry]), /не належав/);
});

test("attendance clears an N by removing it and rejects conflicting changes or duplicate marks", () => {
  const data = fixture();
  const entry = { lessonId: "lesson", studentId: "student", previous: "absent", status: "present" };
  assert.deepEqual(planChange({ action: "attendance-batch", entries: [entry] }, data).changes, [
    { kind: "attendance", id: "lesson_student", remove: true },
  ]);
  assert.throws(
    () => planChange({ action: "attendance-batch", entries: [entry, entry] }, data),
    /Повторна/,
  );
  data.attendance[0].status = "present";
  assert.throws(
    () =>
      planChange({ action: "attendance-batch", entries: [{ ...entry, status: "absent" }] }, data),
    /іншому вікні/,
  );
  data.lessons[0].status = "cancelled";
  assert.throws(
    () => planChange({ action: "attendance-batch", entries: [entry] }, data),
    /Скасоване/,
  );
});

test("settings preserve unrelated values and invalid commands cannot produce a write plan", () => {
  const data = fixture();
  data.settings.ocrRules = [];
  const plan = planChange(
    { action: "settings", value: { group: "ПС-31", faculty: "Психологія" } },
    data,
  );
  assert.equal(plan.settings.group, "ПС-31");
  assert.deepEqual(plan.settings.ocrRules, []);
  assert.equal(plan.settings.groupCodeRequired, false);
  assert.throws(
    () => planChange({ action: "delete", kind: "students", id: "student" }, data),
    /історією/,
  );
  assert.throws(() => planChange({ action: "clear-demo" }, data), /вже видалено/);
});
