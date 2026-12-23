import { test } from "node:test";
import assert from "node:assert/strict";
import {
  datesForSeries,
  kyivNow,
  weekNumber,
  eligible,
  resolvedLesson,
  resolvedTask,
  validateEntity,
  attendanceStatus,
} from "../../src/domain/index.ts";

test("standalone deadlines validate and resolve without a lesson; linked deadlines keep their own time", () => {
  const data = {
    subjects: [{ id: "s", name: "Психологія", color: "#849f87" }],
    lessons: [{ id: "l", subjectId: "s", start: "10:00", end: "11:20" }],
    semesters: [],
    teachers: [],
    students: [],
    slots: [],
    attendance: [],
    tasks: [],
    settings: {},
  };
  const deadline = { id: "t", title: "Підготувати звіт", dueDate: "2026-12-07", dueTime: "22:17" };
  assert.doesNotThrow(() => validateEntity("tasks", deadline, data));
  assert.equal(resolvedTask(deadline, data).resolved.name, "Загальний дедлайн");
  assert.equal(resolvedTask({ ...deadline, subjectId: "s" }, data).resolved.name, "Психологія");
  const linked = resolvedTask({ ...deadline, lessonId: "l" }, data);
  assert.equal(linked.dueTime, "22:17");
  assert.equal(linked.lesson.start, "10:00");
  assert.equal(linked.resolved.subject.id, "s");
  assert.throws(() => validateEntity("tasks", { ...deadline, dueDate: "" }, data), /dueDate/);
  assert.throws(
    () => validateEntity("tasks", { ...deadline, lessonId: "missing" }, data),
    /lessonId/,
  );
  assert.throws(
    () => validateEntity("tasks", { ...deadline, subjectId: "missing" }, data),
    /subjectId/,
  );
  assert.throws(() => validateEntity("tasks", { ...deadline, dueTime: "24:01" }, data), /час/);
});

test("Kyiv clock handles daylight-saving changes without browser timezone", () => {
  assert.deepEqual(kyivNow(new Date("2026-10-25T00:30:00Z")), {
    date: "2026-10-25",
    time: "03:30",
  });
  assert.deepEqual(kyivNow(new Date("2026-10-25T01:30:00Z")), {
    date: "2026-10-25",
    time: "03:30",
  });
  assert.deepEqual(kyivNow(new Date("2026-10-30T23:30:00Z")), {
    date: "2026-10-31",
    time: "01:30",
  });
});

test("attendance defaults to present and preserves legacy absences", () => {
  assert.equal(attendanceStatus({ id: "old", absent: true }), "absent");
  assert.equal(attendanceStatus({ id: "new", status: "present", absent: false }), "present");
  assert.equal(attendanceStatus({ id: "unknown", absent: false }), "present");
  assert.equal(attendanceStatus(), "present");
});

test("lesson type selects its meeting link and offline lessons cannot join online", () => {
  const subject = {
    id: "s",
    name: "Курс",
    type: "Лекція",
    link: "https://example.com/default",
    typeLinks: [
      { type: "Лекція", url: "https://example.com/lecture" },
      {
        type: "Семінар",
        url: "https://example.com/seminar",
        accessCode: "123",
      },
    ],
    timeLinks: [{ start: "10:00", url: "https://example.com/old" }],
  };
  const data = { subjects: [subject], teachers: [] };
  const lesson = {
    id: "l",
    subjectId: "s",
    type: "Семінар",
    start: "10:00",
    locationMode: "online",
  };
  assert.equal(resolvedLesson(lesson, data).link, "https://example.com/seminar");
  assert.equal(resolvedLesson(lesson, data).accessCode, "123");
  assert.equal(
    resolvedLesson({ ...lesson, type: "Практика" }, data).link,
    "https://example.com/default",
  );
  assert.equal(
    resolvedLesson({ ...lesson, link: "https://example.com/override" }, data).link,
    "https://example.com/override",
  );
  assert.equal(resolvedLesson({ ...lesson, locationMode: "offline", room: "302" }, data).link, "");
  assert.equal(
    resolvedLesson({ ...lesson, locationMode: "offline", room: "302" }, data).room,
    "302",
  );
  assert.throws(
    () =>
      validateEntity(
        "subjects",
        { ...subject, typeLinks: [subject.typeLinks[0], subject.typeLinks[0]] },
        data,
      ),
    /кожного типу/,
  );
  assert.throws(
    () =>
      validateEntity(
        "subjects",
        {
          ...subject,
          typeLinks: [{ type: "Лекція", url: "javascript:alert(1)" }],
        },
        data,
      ),
    /https/,
  );
});
test("semester parity follows the calendar week containing semester start", () => {
  assert.equal(weekNumber("2026-09-01", "2026-09-01"), 1);
  assert.equal(weekNumber("2026-09-07", "2026-09-01"), 2);
  assert.deepEqual(datesForSeries("2026-09-01", "2026-09-30", "even", "2026-09-01"), [
    "2026-09-08",
    "2026-09-22",
  ]);
  assert.deepEqual(datesForSeries("2026-09-01", "2026-09-30", "odd", "2026-09-01"), [
    "2026-09-01",
    "2026-09-15",
    "2026-09-29",
  ]);
});
test("student membership preserves history while excluding dates before enrolment", () => {
  const student = { id: "u", joined: "2026-09-10", left: "2026-10-01" };
  assert.equal(eligible(student, { id: "l", date: "2026-09-09" }), false);
  assert.equal(eligible(student, { id: "l", date: "2026-09-10" }), true);
  assert.equal(eligible(student, { id: "l", date: "2026-10-01" }), true);
  assert.equal(eligible(student, { id: "l", date: "2026-10-02" }), false);
});
test("subject updates propagate but individual overrides remain local", () => {
  const data = {
    subjects: [
      {
        id: "s",
        name: "Новий курс",
        teacherId: "a",
        link: "https://example.com/main",
        type: "Лекція",
        color: "#849f87",
      },
    ],
    teachers: [
      { id: "a", name: "Викладач А" },
      { id: "b", name: "Викладач Б" },
    ],
  };
  const lesson = { id: "l", subjectId: "s" };
  assert.equal(resolvedLesson(lesson, data).name, "Новий курс");
  assert.equal(resolvedLesson(lesson, data).teacher, "Викладач А");
  assert.equal(
    resolvedLesson({ ...lesson, teacherId: "b", link: "https://example.com/override" }, data)
      .teacher,
    "Викладач Б",
  );
  assert.equal(resolvedLesson(lesson, data).link, "https://example.com/main");
});
test("meeting links follow lesson time and preserve individual overrides", () => {
  const data = {
    subjects: [
      {
        id: "course",
        name: "Курс",
        link: "",
        timeLinks: [
          { start: "10:00", url: "https://example.com/first" },
          { start: "11:30", url: "https://example.com/second" },
        ],
      },
    ],
    teachers: [],
  };
  assert.equal(
    resolvedLesson({ id: "l", subjectId: "course", start: "10:00" }, data).link,
    "https://example.com/first",
  );
  assert.equal(
    resolvedLesson({ id: "l", subjectId: "course", start: "11:30" }, data).link,
    "https://example.com/second",
  );
  assert.equal(
    resolvedLesson(
      {
        id: "l",
        subjectId: "course",
        start: "11:30",
        link: "https://example.com/special",
      },
      data,
    ).link,
    "https://example.com/special",
  );
  assert.equal(resolvedLesson({ id: "l", subjectId: "course", start: "14:17" }, data).link, "");
});
test("time-specific meeting links reject duplicate times and unsafe URLs", () => {
  const data = { teachers: [] };
  assert.throws(
    () =>
      validateEntity(
        "subjects",
        {
          id: "s",
          name: "Курс",
          timeLinks: [
            { start: "10:00", url: "https://example.com/first" },
            { start: "10:00", url: "https://example.com/second" },
          ],
        },
        data,
      ),
    /одного часу/,
  );
  assert.throws(
    () =>
      validateEntity(
        "subjects",
        {
          id: "s",
          name: "Курс",
          timeLinks: [{ start: "10:00", url: "javascript:alert(1)" }],
        },
        data,
      ),
    /Перевірте/,
  );
  assert.doesNotThrow(() =>
    validateEntity(
      "subjects",
      {
        id: "s",
        name: "Курс",
        accessCode: "123456",
        timeLinks: [{ start: "11:30", url: "https://example.com/second" }],
      },
      data,
    ),
  );
});

test("exam lessons validate and inherit a dedicated exam meeting link", () => {
  const subject = {
    id: "exam-subject",
    name: "Психологія",
    typeLinks: [{ type: "Екзамен", url: "https://example.com/exam" }],
  };
  const data = {
    subjects: [subject],
    teachers: [],
    students: [],
    lessons: [],
    tasks: [],
    slots: [],
    attendance: [],
    semesters: [{ id: "semester", start: "2026-09-01", end: "2026-12-31" }],
    settings: {},
  };
  const lesson = {
    id: "exam",
    subjectId: subject.id,
    semesterId: "semester",
    date: "2026-12-10",
    start: "10:15",
    end: "12:15",
    type: "Екзамен",
    locationMode: "online",
  };
  assert.doesNotThrow(() => validateEntity("subjects", subject, data));
  assert.doesNotThrow(() => validateEntity("lessons", lesson, data));
  assert.equal(resolvedLesson(lesson, data).type, "Екзамен");
  assert.equal(resolvedLesson(lesson, data).link, "https://example.com/exam");
});
