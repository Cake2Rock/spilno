import { test } from "node:test";
import assert from "node:assert/strict";
import {
  detectCaptionBars,
  planCaptionCrops,
} from "../../src/features/recognition/domain/image-analysis.ts";
test("find a caption strip even when OCR missed it; reject large neutral photo patches", () => {
  const width = 300,
    height = 150,
    data = new Uint8ClampedArray(width * height * 4);
  function rectangle(x0, y0, x1, y1, v) {
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const i = (y * width + x) * 4;
        data[i] = data[i + 1] = data[i + 2] = v;
        data[i + 3] = 255;
      }
  }
  rectangle(0, 0, width, height, 18);
  rectangle(20, 100, 160, 120, 45);
  rectangle(200, 10, 290, 85, 50);
  for (let x = 30; x < 145; x += 10) rectangle(x, 104, x + 3, 115, 240);
  const bars = detectCaptionBars(data, width, height);
  assert.ok(bars.some((b) => b.x0 <= 20 && b.x1 >= 160 && b.y0 === 100 && b.y1 === 120));
  assert.ok(!bars.some((b) => b.y0 === 10));
});
test("plan is bounded, deduplicates the same bar, preserves truncation and skips clear matches", () => {
  const captions = [
    {
      id: "a",
      text: "Victoria Yakubo...",
      confidence: 90,
      bbox: { x0: 10, y0: 10, x1: 200, y1: 30 },
    },
    { id: "b", text: "Sofia Marchuk", confidence: 95, bbox: { x0: 10, y0: 50, x1: 200, y1: 70 } },
  ];
  const result = planCaptionCrops(
    captions,
    [captions[0].bbox, captions[1].bbox],
    300,
    150,
    (c) => c.id !== "b",
  );
  assert.equal(result.length, 1);
  assert.equal(result[0].truncated, true);
  const many = Array.from({ length: 150 }, (_, i) => ({
    x0: (i % 10) * 50,
    y0: Math.floor(i / 10) * 25,
    x1: (i % 10) * 50 + 45,
    y1: Math.floor(i / 10) * 25 + 15,
  }));
  assert.ok(planCaptionCrops([], many, 600, 600, () => true).length <= 48);
});
