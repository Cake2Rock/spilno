import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const context = {};
vm.runInNewContext(
  readFileSync(new URL("../../public/ocr-ppv5/core.js", import.meta.url), "utf8"),
  context,
);
const { decode, mergeBoxes } = context.PpOcrCore;
test("CTC preserves doubled letters separated by blank and discards repeated frames", () => {
  const frames = [1, 1, 0, 1, 2, 2],
    values = new Float32Array(frames.length * 3);
  frames.forEach((x, i) => (values[i * 3 + x] = 0.95));
  const result = decode(values, [1, frames.length, 3], ["blank", "а", "б"]);
  assert.equal(result[0].text, "ааб");
  assert.ok(result[0].confidence > 94);
});
test("scale copies combine without removing adjacent independent captions", () => {
  const boxes = mergeBoxes([
    [10, 10, 110, 25],
    [9, 9, 111, 26],
    [120, 10, 220, 25],
  ]);
  assert.equal(boxes.length, 2);
  assert.equal(boxes[1][0], 120);
});
