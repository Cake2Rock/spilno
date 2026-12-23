import assert from "node:assert/strict";
import { guest } from "./local-client.mjs";

function fixtures(lessons) {
  const suffix = crypto.randomUUID();
  const subjectId = `subject-${suffix}`;
  const semesterId = `semester-${suffix}`;
  const occupied = new Set(lessons.map((lesson) => lesson.date));
  const date = Array.from(
    { length: 31 },
    (_, i) => `2030-01-${String(i + 1).padStart(2, "0")}`,
  ).find((day) => !occupied.has(day));
  assert(date, "No free day in the test month");
  return {
    subjects: { id: subjectId, name: "Тестовий предмет", type: "Лекція" },
    semesters: {
      id: semesterId,
      name: "Тестовий семестр",
      start: "2030-01-01",
      end: "2030-12-31",
      active: false,
    },
    students: {
      id: `student-${suffix}`,
      firstName: "Олена",
      lastName: "Тестова",
      joined: "2020-01-01",
      birthday: "11-13",
    },
    lessons: {
      id: `lesson-${suffix}`,
      subjectId,
      semesterId,
      date,
      start: "10:17",
      end: "11:37",
      type: "Екзамен",
      locationMode: "online",
      status: "scheduled",
    },
  };
}

async function saveDeadline(admin, lesson, revision) {
  const value = {
    title: "Тестовий дедлайн",
    lessonId: lesson.id,
    subjectId: lesson.subjectId,
    dueDate: "2030-02-01",
    dueTime: "23:15",
  };
  const form = new FormData();
  form.set("value", JSON.stringify(value));
  form.set("revision", String(revision));
  form.set("removeFiles", "[]");
  form.append("files", new File(["test document"], "Перевірка.txt", { type: "text/plain" }));
  const { json } = await admin("task-save", { body: form });
  const state = (await admin("data")).json;
  const task = state.data.tasks.find((task) => task.id === json.id);
  assert.equal(task.dueDate, value.dueDate);
  assert.equal(task.dueTime, value.dueTime);
  assert.equal(task.lessonId, lesson.id);
  assert.equal(task.attachments.length, 1);
  const file = `deadline-file?task=${task.id}&file=${task.attachments[0].id}`;
  const download = await guest(file);
  assert.equal(await download.response.text(), "test document");
  return { task, file, revision: state.revision };
}

async function checkJournal(admin, entry, revision, pass) {
  const action = "attendance-batch";
  await admin("change", { body: { action, entries: [entry, entry], revision }, status: 400 });
  const unchanged = (await admin("data")).json;
  assert.equal(unchanged.revision, revision);
  assert(!unchanged.data.attendance.some((mark) => mark.lessonId === entry.lessonId));
  pass("duplicate marks reject the whole batch without a partial write");

  const saved = (await admin("change", { body: { action, entries: [entry], revision } })).json;
  const marks = saved.data.attendance.filter((mark) => mark.lessonId === entry.lessonId);
  assert.equal(marks.length, 1);
  assert.equal(marks[0].studentId, entry.studentId);
  assert.equal(marks[0].status, "absent");
  assert.deepEqual((await guest("data")).json.data.attendance, []);
  await admin("change", { body: { action: "settings", value: {}, revision }, status: 409 });
  pass("N is saved privately and stale revisions cannot overwrite data");

  const workbook = (await admin("export")).response;
  assert.match(workbook.headers.get("content-type"), /spreadsheetml\.sheet/);
  assert.deepEqual(
    new Uint8Array(await workbook.arrayBuffer()).slice(0, 4),
    Uint8Array.of(80, 75, 3, 4),
  );
  await guest("export", { status: 401 });
  pass("only a manager can download the Excel journal");
  return saved.revision;
}

async function checkDeletion(admin, lessonId, { task, file, revision }, pass) {
  const body = { action: "delete", kind: "lessons", id: lessonId, revision };
  const warning = (await admin("change", { body, status: 400 })).json;
  assert.match(warning.error, /відміток журналу — 1, домашніх завдань — 1/);
  const before = (await admin("data")).json;
  assert.equal(before.revision, revision);
  assert(before.data.lessons.some((lesson) => lesson.id === lessonId));
  assert(before.data.tasks.some((record) => record.id === task.id));
  assert(before.data.attendance.some((mark) => mark.lessonId === lessonId));
  pass("unconfirmed deletion lists dependencies and keeps all records");

  await admin("change", { body: { ...body, deleteRelated: true } });
  const { data } = (await admin("data")).json;
  assert(!data.lessons.some((lesson) => lesson.id === lessonId));
  assert(!data.tasks.some((record) => record.id === task.id));
  assert(!data.attendance.some((mark) => mark.lessonId === lessonId));
  await guest(file, { status: 404 });
  await admin("change", { body, status: 409 });
  pass("confirmed deletion removes the lesson, marks, deadline and public file access");
}

async function cleanup(admin, records) {
  // Remove the lesson with its dependencies first, even if an earlier check failed.
  let state = (await admin("data")).json;
  for (const [kind, { id }] of Object.entries(records).reverse()) {
    if (!state.data[kind].some((record) => record.id === id)) continue;
    await admin("change", {
      body: { action: "delete", kind, id, deleteRelated: true, revision: state.revision },
    });
    state = (await admin("data")).json;
    assert(!state.data[kind].some((record) => record.id === id), `Cleanup failed for ${kind}`);
  }
}

export async function checkLessonFlow(admin, initial, pass) {
  let state = initial;
  const records = fixtures(state.data.lessons);
  const lesson = records.lessons;
  try {
    for (const [kind, value] of Object.entries(records)) {
      await admin("change", { body: { action: "save", kind, value, revision: state.revision } });
      state = (await admin("data")).json;
      assert.deepEqual(
        state.data[kind].find((record) => record.id === value.id),
        value,
      );
    }
    pass("subject, semester, member and custom-time exam are saved");
    const entry = {
      lessonId: lesson.id,
      studentId: records.students.id,
      previous: "present",
      status: "absent",
    };
    const revision = await checkJournal(admin, entry, state.revision, pass);
    const deadline = await saveDeadline(admin, lesson, revision);
    pass("deadline keeps its own date and time and the attachment can be downloaded");
    await checkDeletion(admin, lesson.id, deadline, pass);
  } finally {
    await cleanup(admin, records);
  }
}
