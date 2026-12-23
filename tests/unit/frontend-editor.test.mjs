import assert from "node:assert/strict";
import test from "node:test";
import {
  changeField,
  isDirty,
  hasConflict,
  initialTypeLinks,
  taskDateRequired,
} from "../../src/shared/forms/form-rules.ts";

const original = { id: "s", title: "Реферат" };
const files = { files: [], removeFiles: [] };
const series = { repeat: "none", scope: "single", homework: { title: "" } };

test("the editor protects files, field edits, homework and series options before closing", () => {
  assert.equal(isDirty(original, { ...original }, files, series), false);
  assert.equal(isDirty(original, { ...original, title: "Огляд" }, files, series), true);
  assert.equal(isDirty(original, original, { ...files, files: [{ size: 1 }] }, series), true);
  assert.equal(
    isDirty(original, original, { ...files, removeFiles: ["attachment"] }, series),
    true,
  );
  assert.equal(
    isDirty(original, original, files, { ...series, homework: { title: "Нове" } }),
    true,
  );
  assert.equal(isDirty(original, original, files, { ...series, repeat: "weekly" }), true);
  assert.equal(isDirty(original, original, files, { ...series, scope: "series" }), true);
});

test("background refresh does not let an open form overwrite newer data or resurrect deleted records", () => {
  assert.equal(hasConflict(original, [{ ...original }, { id: "another" }]), false);
  assert.equal(hasConflict(original, [{ ...original, title: "Змінено" }]), true);
  assert.equal(hasConflict(original, []), true);
  assert.equal(hasConflict({ title: "Створення" }, []), false);
});

test("an existing URL belongs to the chosen subject type and a matching default beats link order", () => {
  const url = "https://example.org/practice";
  const links = initialTypeLinks("Практика", url);
  assert.equal(links[0].type, "Практика");
  assert.equal(links[0].url, url);
  assert.notEqual(links[1].type, links[0].type);
  assert.notEqual(initialTypeLinks("Семінар", url)[1].type, "Семінар");
  const subject = { id: "s", type: "Практика", typeLinks: links.reverse() };
  const draft = changeField("lessons", {}, "subjectId", subject.id, { subjects: [subject] });
  assert.equal(draft.type, "Практика");
});

test("editing undated lesson homework must not require inventing a deadline", () => {
  const homework = { id: "hw", lessonId: "l", dueDate: "" };
  assert.equal(taskDateRequired(homework, homework), false);
  assert.equal(taskDateRequired(homework, { ...homework, lessonId: "" }), true);
  assert.equal(taskDateRequired({ ...homework, dueDate: "2026-12-20" }, homework), true);
  assert.equal(taskDateRequired({}, {}), true);
});
