import test from "node:test";
import assert from "node:assert/strict";
import { deadlineView, selectDeadlines } from "../../src/features/deadlines/deadline-query.ts";

const now = { date: "2026-12-21", time: "15:00" };
const model = selectDeadlines(
  {
    subjects: [{ id: "a" }, { id: "b" }],
    lessons: [],
    tasks: [
      { id: "other", subjectId: "b", dueDate: "2026-12-21" },
      { id: "future", subjectId: "a", dueDate: "2026-12-22" },
      { id: "present", subjectId: "a", dueDate: "2026-12-21" },
      { id: "past", subjectId: "a", dueDate: "2026-12-21", dueTime: "10:00" },
    ],
  },
  now,
);

test("upcoming count respects the same subject and date filters even on the past tab", () => {
  const view = deadlineView({ ...model, now, period: "past", subject: "a", to: now.date });
  assert.equal(view.upcomingCount, 1);
  assert.deepEqual(
    view.visible.map((task) => task.id),
    ["past"],
  );
  assert.equal(view.invalidRange, false);
});

test("the deadlines page distinguishes a reversed interval from no results", () => {
  const view = deadlineView({ ...model, now, period: "all", from: "2026-12-22", to: now.date });
  assert.equal(view.invalidRange, true);
  assert.equal(view.upcomingCount, 0);
  assert.deepEqual(view.visible, []);
});
