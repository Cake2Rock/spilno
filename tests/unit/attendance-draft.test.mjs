import { test } from "node:test";
import assert from "node:assert/strict";
import {
  stageAttendance,
  applyAttendanceDraft,
  indexAbsences,
} from "../../src/domain/attendance.ts";

test("journal totals match visible absences, including legacy marks on cancelled lessons", () => {
  const records = [
    { id: "l1_a", lessonId: "l1", studentId: "a", absent: true },
    { id: "l2_a", lessonId: "l2", studentId: "a", status: "absent" },
    { id: "l1_b", lessonId: "l1", studentId: "b", status: "present" },
    { id: "l2_b", lessonId: "l2", studentId: "b", status: "absent" },
    { id: "l3_a", lessonId: "l3", studentId: "a", status: "absent" },
  ];
  const visible = indexAbsences(records, [{ id: "l1", status: "cancelled" }, { id: "l2" }]);

  assert.deepEqual(visible.get("a"), new Set(["l1", "l2"]));
  assert.deepEqual(visible.get("b"), new Set(["l2"]));
  assert.equal(indexAbsences(records, []).size, 0);
  assert.equal(indexAbsences(records).get("a").size, 3);
});

test("a mixed batch updates only the right students and leaves the saved journal unchanged", () => {
  const saved = [{ id: "l_a", lessonId: "l", studentId: "a", absent: true }];
  const original = indexAbsences(saved);
  const edits = [
    { lessonId: "l", studentId: "a", status: "present" },
    { lessonId: "l", studentId: "b", status: "absent" },
  ];
  const draft = stageAttendance({}, original, edits);
  const preview = indexAbsences(applyAttendanceDraft(saved, draft));

  assert.deepEqual(preview, new Map([["b", new Set(["l"])]]));
  assert.deepEqual(original, new Map([["a", new Set(["l"])]]));
  assert.equal(draft.l_a.previous, "absent");
  assert.equal(draft.l_b.previous, "present");
});

test("local changes keep original state and collapse repeated clicks into one final edit", () => {
  const saved = [{ id: "l_s", lessonId: "l", studentId: "s", absent: true }];
  const original = indexAbsences(saved);
  let draft = stageAttendance({}, original, [{ lessonId: "l", studentId: "s", status: "present" }]);
  assert.equal(draft.l_s.previous, "absent");
  assert.equal(applyAttendanceDraft(saved, draft).length, 0);
  draft = stageAttendance(draft, original, [{ lessonId: "l", studentId: "s", status: "present" }]);
  assert.equal(draft.l_s.previous, "absent");
  assert.equal(applyAttendanceDraft(saved, draft).length, 0);
  draft = stageAttendance(draft, original, [{ lessonId: "l", studentId: "s", status: "absent" }]);
  assert.deepEqual(draft, {});
  assert.equal(saved[0].absent, true);
});

test("drafts for different lessons survive server refreshes without overwriting other marks", () => {
  const saved = [{ id: "other_s", lessonId: "other", studentId: "s", status: "present" }];
  const draft = stageAttendance({}, indexAbsences(saved), [
    { lessonId: "l1", studentId: "s", status: "absent" },
    { lessonId: "l2", studentId: "s", status: "present" },
  ]);
  const refreshed = [...saved, { id: "new_s", lessonId: "new", studentId: "s", status: "absent" }];
  const rendered = applyAttendanceDraft(refreshed, draft);
  assert.equal(rendered.length, 3);
  assert.equal(rendered.find((a) => a.id === "l1_s").status, "absent");
  assert.equal(
    rendered.find((a) => a.id === "l2_s"),
    undefined,
  );
  assert.equal(rendered.find((a) => a.id === "new_s").status, "absent");
  assert.equal(draft.l1_s.previous, "present");
});
