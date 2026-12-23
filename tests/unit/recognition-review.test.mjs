import assert from "node:assert/strict";
import test from "node:test";
import {
  reviewSummary,
  nextUncertain,
  choiceFromValue,
  valueForRegion,
  validateScreenshots,
} from "../../src/features/recognition/domain/review.ts";

test("manual attendance overrides repeated matches across screenshots", () => {
  const match = { state: "matched", studentId: "a" };
  const photos = [
    { id: "first", regions: [match, { state: "ignored" }] },
    { id: "second", regions: [match, { state: "matched", studentId: "b" }] },
  ];
  assert.deepEqual([...reviewSummary(photos, {}).present], ["a", "b"]);
  assert.deepEqual([...reviewSummary(photos, { a: false, c: true }).present], ["b", "c"]);
});

test("review skips known captions and moves across screenshots before wrapping", () => {
  const photos = [
    { id: "first", regions: [{ id: "r1", state: "review" }, { state: "ignored" }] },
    {
      id: "second",
      regions: [
        { state: "matched", studentId: "a" },
        { id: "r2", state: "review" },
      ],
    },
  ];
  const { uncertain } = reviewSummary(photos, {});
  assert.equal(uncertain.length, 2);
  assert.equal(nextUncertain(uncertain, "").region.id, "r1");
  assert.equal(nextUncertain(uncertain, "r1").photoId, "second");
  assert.equal(nextUncertain(uncertain, "r2").region.id, "r1");
  assert.equal(nextUncertain([], "r1"), undefined);
});

test("editor keeps ignored, unresolved and matched captions distinct", () => {
  assert.deepEqual(choiceFromValue(valueForRegion({ state: "review" })), { type: "review" });
  assert.deepEqual(choiceFromValue(valueForRegion({ state: "ignored" })), { type: "ignore" });
  assert.deepEqual(choiceFromValue(valueForRegion({ state: "matched", studentId: "a" })), {
    type: "alias",
    studentId: "a",
  });
});

test("batch limits count previous screenshots and reject a bad file before processing any", () => {
  const png = { type: "image/png", size: 10 * 1024 * 1024 };
  assert.equal(validateScreenshots([png], 9), "");
  assert.match(validateScreenshots([png, png], 9), /10 скрінів/);
  assert.match(validateScreenshots([png, { ...png, size: png.size + 1 }], 0), /10 МБ/);
  assert.match(validateScreenshots([{ type: "image/gif", size: 30 }], 0), /PNG/);
});
