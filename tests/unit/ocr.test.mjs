import { test } from "node:test";
import assert from "node:assert/strict";
import {
  matchCaption,
  normalizeRuleText,
  saveOcrRule,
  validateOcrRules,
  buildRegions,
  attendanceFromScreenshots,
} from "../../src/features/recognition/domain/matching.ts";
const students = [
  { id: "a", lastName: "Приклад", firstName: "Катерина" },
  { id: "b", lastName: "Умовна", firstName: "Катерина" },
  { id: "c", lastName: "Тестова", firstName: "Софія" },
];
test("transliteration and full nickname match; short ambiguous names remain red", () => {
  for (const text of [
    "Sofia Testova",
    "Софія Тестова",
    "SofiaTestova",
    "— Л SofiaTestova",
    "SofiatTestova",
  ])
    assert.equal(matchCaption(text, 95, students, []).studentId, "c");
  assert.equal(matchCaption("kate", 90, students, []).state, "review");
  assert.equal(matchCaption("Kate Pryklad", 90, students, []).studentId, "a");
  assert.equal(matchCaption("Sofia Testova", 20, students, []).state, "review");
  assert.equal(matchCaption("Victoria Prykla...", 95, students, []).state, "review");
  assert.equal(matchCaption("Sofia Testova", 95, students, [], undefined, true).state, "review");
});
test("explicit exact alias beats the default ignore, stays scoped and is reversible", () => {
  assert.equal(matchCaption("Вийти", 99, students, []).state, "ignored");
  let rules = saveOcrRule(
    [],
    { text: "  Вийти! ", type: "alias", studentId: "c" },
    students,
    "r",
    "now",
  );
  assert.equal(matchCaption("вийти", 99, students, rules).studentId, "c");
  assert.equal(matchCaption("вийти", 10, students, rules).state, "review");
  assert.equal(
    matchCaption("вийти", 10, students, rules, { type: "alias", studentId: "c" }).state,
    "matched",
  );
  assert.equal(matchCaption("Вийти зараз", 99, students, rules).studentId, undefined);
  rules = saveOcrRule(rules, { text: "ВИЙТИ", type: "ignore" }, students, "new", "later");
  assert.equal(rules.length, 1);
  assert.equal(rules[0].id, "r");
  assert.equal(matchCaption("вийти", 99, students, rules).state, "ignored");
  assert.equal(matchCaption("Sofia Testova", 99, students, rules).studentId, "c");
  assert.equal(normalizeRuleText("Sofia  Testova"), "sofia testova");
});
test("rules reject invalid references, empty text, duplicates and oversized collections", () => {
  assert.throws(() =>
    saveOcrRule([], { text: "Kate", type: "alias", studentId: "missing" }, students, "r", "now"),
  );
  assert.throws(() => saveOcrRule([], { text: " ", type: "ignore" }, students, "r", "now"));
  assert.throws(() =>
    validateOcrRules(
      [{ id: "r", key: "kate", text: "Kate", type: "alias", studentId: "missing" }],
      students,
    ),
  );
  assert.throws(() => validateOcrRules(Array(501).fill({}), students));
});
test("regions combine duplicate captions without treating ignored text as presence", () => {
  const boxes = [
    { id: "1", text: "Sofia Testova", confidence: 95, bbox: { x0: 10, y0: 10, x1: 200, y1: 30 } },
    { id: "2", text: "Sofia Testova", confidence: 90, bbox: { x0: 11, y0: 11, x1: 201, y1: 31 } },
    { id: "3", text: "Leave", confidence: 95, bbox: { x0: 300, y0: 300, x1: 350, y1: 320 } },
  ];
  const regions = buildRegions(boxes, students, [], {});
  assert.equal(regions.length, 2);
  assert.equal(regions[0].state, "matched");
  assert.equal(regions[1].state, "ignored");
});
test("overlapping garbage cannot remain as the displayed text after a reliable name is found", () => {
  const captions = [
    { id: "bad", text: "ГІ ема МИ", confidence: 99, bbox: { x0: 10, y0: 10, x1: 200, y1: 30 } },
    { id: "good", text: "SofiaTestova", confidence: 90, bbox: { x0: 11, y0: 10, x1: 201, y1: 30 } },
  ];
  const [region] = buildRegions(captions, students, [], {});
  assert.equal(region.state, "matched");
  assert.equal(region.text, "SofiaTestova");
  const [confirmed] = buildRegions(captions, students, [], {
    bad: { type: "alias", studentId: "c" },
    good: { type: "alias", studentId: "c" },
  });
  assert.equal(confirmed.text, "SofiaTestova");
});
test("a third matching caption cannot erase a conflict; aliases can resolve all copies explicitly", () => {
  const captions = ["1", "2", "3"].map((id) => ({
    id,
    text: "Sofia Testova",
    confidence: 95,
    bbox: { x0: 10, y0: 10, x1: 200, y1: 30 },
  }));
  assert.equal(
    buildRegions(captions, students, [], {
      1: { type: "alias", studentId: "c" },
      2: { type: "alias", studentId: "a" },
    })[0].state,
    "review",
  );
});
test("attendance only clears N for found students by default; other N require explicit full-roster confirmation", () => {
  const decisions = [
    { state: "matched", studentId: "c" },
    { state: "ignored" },
    { state: "review" },
  ];
  assert.deepEqual(attendanceFromScreenshots("l", students, decisions, false), [
    { lessonId: "l", studentId: "c", status: "present" },
  ]);
  const edits = attendanceFromScreenshots("l", students, decisions, true);
  assert.equal(edits.filter((e) => e.status === "absent").length, 2);
  assert.equal(edits.find((e) => e.studentId === "c").status, "present");
});
