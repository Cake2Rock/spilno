import assert from "node:assert/strict";
import test from "node:test";
import { createSearchIndex, searchWorkspace } from "../../src/shared/dialogs/search-index.ts";

const subject = { id: "s", name: "Психологія сім’ї" };
const lesson = { id: "l", subjectId: "s", date: "2026-12-13", start: "10:00" };
const task = {
  id: "t",
  title: "Реферат",
  dueDate: "2026-12-14",
  dueTime: "15:30",
  resolved: subject,
};
const index = createSearchIndex([subject], [task], [lesson]);

test("workspace search recognizes Ukrainian apostrophes and repeated spaces", () => {
  assert.deepEqual(
    searchWorkspace(index, "  Психологія   сім'ї ").map((row) => row.key),
    ["ss", "tt", "ll"],
  );
  assert.equal(searchWorkspace(index, "сімʼї").length, 3);
});

test("search finds the correct lesson or deadline by date or time", () => {
  for (const query of ["13.12", "13.12.2026", "2026-12-13", "13 грудня"])
    assert.equal(searchWorkspace(index, query)[0]?.modal.lesson, lesson);
  for (const query of ["14.12", "14.12.2026", "2026-12-14", "14 грудня", "15:30"])
    assert.equal(searchWorkspace(index, query)[0]?.modal.task, task);
  assert.deepEqual(searchWorkspace(index, "14.12.2025"), []);
});
