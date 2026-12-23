import assert from "node:assert/strict";
import test from "node:test";
import { createSearchIndex, searchWorkspace } from "../../src/shared/dialogs/search-index.ts";
import { fmt } from "../../src/shared/format.ts";

const subject = { id: "s", name: "Психологія" };
const task = { id: "t", title: "Реферат", resolved: subject };
const lesson = { id: "l", subjectId: "s", date: "2026-12-15", start: "11:30" };
const index = createSearchIndex([subject], [task], [lesson]);

test("search preserves subject, task and lesson order and original modal targets", () => {
  const results = searchWorkspace(index, "  ПСИХОЛОГІЯ ");
  assert.deepEqual(
    results.map((row) => row.modal),
    [
      { type: "subject", subject },
      { type: "task", task },
      { type: "lesson", lesson },
    ],
  );
  assert.equal(searchWorkspace(index, "15 грудня")[0].modal.lesson, lesson);
  assert.equal(searchWorkspace(index, "11:30")[0].modal.lesson, lesson);
  assert.equal(searchWorkspace(index, "реферат")[0].modal.task, task);
  assert.deepEqual(searchWorkspace(index, "відсутній"), []);
});

test("search caps results after matching and supports archived subjects", () => {
  const subjects = Array.from({ length: 30 }, (_, i) => ({ id: String(i), name: "Курс " + i }));
  const all = createSearchIndex(subjects, [], [lesson]);
  assert.equal(searchWorkspace(all, "").length, 25);
  assert.equal(searchWorkspace(all, "Курс 29")[0].modal.subject, subjects[29]);
  assert.equal(searchWorkspace(all, "архівний")[0].modal.lesson, lesson);
});

test("Ukrainian dates keep their day and format across alternating display options", () => {
  const date = "2026-01-01";
  for (const options of [
    { day: "numeric", month: "long" },
    { year: "numeric", month: "2-digit", day: "2-digit" },
    { month: "short" },
    { day: "numeric", month: "long" },
  ]) {
    const expected = new Intl.DateTimeFormat("uk-UA", { timeZone: "UTC", ...options }).format(
      new Date(date),
    );
    assert.equal(fmt(date, options), expected);
  }
});
