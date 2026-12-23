import { test } from "node:test";
import assert from "node:assert/strict";
import {
  changeField,
  lessonChoices,
  prepareValue,
  uploadError,
} from "../../src/shared/forms/form-rules.ts";
import { deadlineFileCount, deadlineFileLimit } from "../../src/domain/defaults.ts";

const data = {
  teachers: [],
  subjects: [
    {
      id: "math",
      name: "Математика",
      type: "Лекція",
      typeLinks: [{ type: "Семінар", url: "https://example.org/" }],
    },
    { id: "history", name: "Історія", type: "Лекція" },
  ],
  lessons: [
    { id: "late", subjectId: "math", date: "2026-12-18", start: "11:30" },
    { id: "other", subjectId: "history", date: "2026-12-16", start: "10:00" },
    { id: "early", subjectId: "math", date: "2026-12-18", start: "08:30" },
  ],
};

test("deadline lesson choices respect the subject and show classes in chronological order", () => {
  assert.deepEqual(
    lessonChoices(data, "math").map((choice) => choice.id),
    ["", "early", "late"],
  );
  assert.deepEqual(
    lessonChoices(data, "").map((choice) => choice.id),
    ["", "other", "early", "late"],
  );
  assert.equal(lessonChoices(data, "math")[1].name, "2026-12-18 · 08:30 · Математика");
});

test("a linked deadline inherits a time once, allows overrides and drops derived fields on submit", () => {
  const linked = changeField("tasks", {}, "lessonId", "early", data);
  assert.deepEqual(linked, {
    subjectId: "math",
    lessonId: "early",
    dueDate: "2026-12-18",
    dueTime: "08:30",
  });
  const edited = changeField("tasks", linked, "dueTime", "15:00", data);
  assert.deepEqual(prepareValue("tasks", { ...edited, lesson: {}, resolved: {} }, data), {
    lessonId: "early",
    dueDate: "2026-12-18",
    dueTime: "15:00",
  });
  assert.deepEqual(changeField("tasks", edited, "lessonId", "other", data), edited);
  const switched = changeField("tasks", edited, "subjectId", "history", data);
  assert.deepEqual(prepareValue("tasks", switched, data), {
    subjectId: "history",
    lessonId: "",
    dueDate: "2026-12-18",
    dueTime: "15:00",
  });
});

test("switching subject or class type clears the URL override and saves only the active location", () => {
  const subject = changeField(
    "lessons",
    { link: "https://old.example.org" },
    "subjectId",
    "math",
    data,
  );
  assert.deepEqual(subject, { link: "", subjectId: "math", type: "Семінар" });
  const exam = changeField(
    "lessons",
    { ...subject, link: "https://old.example.org" },
    "type",
    "Екзамен",
    data,
  );
  assert.equal(exam.link, "");
  const draft = { subjectId: "history", room: "34", link: "https://example.org" };
  const online = prepareValue("lessons", { ...draft, locationMode: "online" }, data);
  assert.equal(online.type, "Лекція");
  assert.equal(online.room, "");
  assert.equal(online.link, draft.link);
  const offline = prepareValue("lessons", { ...draft, locationMode: "offline" }, data);
  assert.equal(offline.room, "34");
  assert.equal(offline.link, "");
});

test("attachment count includes retained files but bytes are limited only for new uploads", () => {
  const limit = [{ size: deadlineFileLimit }];
  assert.equal(uploadError(deadlineFileCount - 1, limit), "");
  assert.match(uploadError(deadlineFileCount, limit), /10 файлів/);
  assert.match(uploadError(0, [...limit, { size: 1 }]), /10 МБ/);
});
