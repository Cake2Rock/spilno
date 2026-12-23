import { test } from "node:test";
import assert from "node:assert/strict";
import { planCourse } from "../../src/server/integrations/classroom/sync.ts";
import { sourceTask, classroomRoute } from "../../src/server/integrations/classroom.ts";

const work = {
  id: "work",
  courseId: "course",
  state: "PUBLISHED",
  title: "Реферат",
  dueDate: { year: 2026, month: 1, day: 5 },
  dueTime: {},
  alternateLink: "https://classroom.google.com/c/course/a/work",
};

test("withdrawing a course deadline hides only its active, non-ignored copy", async () => {
  function imported(id, source = {}) {
    return {
      id,
      classroomSource: { account: "account", courseId: "course", hidden: false, ...source },
    };
  }
  const tasks = [
    imported("active"),
    imported("other", { account: "other" }),
    imported("ignored"),
    imported("hidden", { hidden: true }),
    imported("different", { courseId: "other" }),
    { id: "local" },
  ];
  const result = await planCourse({
    accountKey: "account",
    mapping: { courseId: "course", subjectId: "s" },
    works: [],
    data: { tasks },
    ignored: new Set(["ignored"]),
  });
  assert.deepEqual(result.changes, [
    { kind: "tasks", value: imported("active", { hidden: true }) },
  ]);
  assert.equal(result.hidden, 1);
  assert.equal(tasks[0].classroomSource.hidden, false);
});

test("import retains local files and only accepts secure material links", () => {
  const attachments = [{ id: "local", name: "essay.pdf" }];
  const task = sourceTask(
    {
      ...work,
      alternateLink: "https://classroom.google.com.other.example/",
      materials: [
        { link: { url: "http://example.test", title: "Insecure" } },
        {
          driveFile: { driveFile: { alternateLink: "https://example.test/drive", title: "Файл" } },
        },
        { form: { formUrl: "https://example.test/form" } },
      ],
    },
    "s",
    "account",
    "id",
    { id: "id", attachments },
  );
  assert.deepEqual(task.attachments, attachments);
  assert.equal(task.materialUrl, "");
  assert.deepEqual(task.classroomSource.links, [
    { title: "Файл", url: "https://example.test/drive" },
    { title: "Матеріал", url: "https://example.test/form" },
  ]);
});

test("public feed contains only visible imported deadlines and no private data", async () => {
  const visible = sourceTask(work, "s", "account-key", "id", {
    id: "id",
    attachments: [{ name: "local.pdf" }],
  });
  const hidden = {
    ...visible,
    id: "hidden",
    classroomSource: { ...visible.classroomSource, hidden: true },
  };
  const tasks = [visible, hidden, { id: "local", title: "Локальне завдання" }];
  const response = await classroomRoute(
    new Request("https://example.test/api/classroom/deadlines"),
    {},
    {
      async readSnapshot() {
        return { data: { tasks } };
      },
    },
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(await response.json(), {
    deadlines: [
      {
        id: "id",
        title: "Реферат",
        description: "",
        dueDate: "2026-01-05",
        dueTime: "02:00",
        timezone: "Europe/Kyiv",
        subjectId: "s",
        url: work.alternateLink,
      },
    ],
  });
});
