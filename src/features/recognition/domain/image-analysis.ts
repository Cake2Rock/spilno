import type { OcrBox, OcrCaption } from "./matching.ts";

export type CaptionCrop = OcrBox & { truncated: boolean };
const area = (b: OcrBox) => Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0);
function intersection(a: OcrBox, b: OcrBox) {
  return (
    Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) *
    Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0))
  );
}
function sameStrip(a: OcrBox, b: OcrBox) {
  return (
    intersection(a, b) / Math.max(1, Math.min(area(a), area(b))) >= 0.7 &&
    Math.max(area(a), area(b)) / Math.max(1, Math.min(area(a), area(b))) <= 4
  );
}

/** Detect neutral dark caption pills independently of recognized letters. Input is bounded to 1920px. */
export function detectCaptionBars(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): OcrBox[] {
  const n = width * height,
    mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = data[i * 4],
      g = data[i * 4 + 1],
      b = data[i * 4 + 2],
      max = Math.max(r, g, b),
      min = Math.min(r, g, b);
    if (max - min <= 20 && min >= 25 && max <= 112) mask[i] = 1;
  }
  // Fill small horizontal glyph holes without including large bright/photo regions.
  for (let y = 0; y < height; y++) {
    let x = 0;
    const row = y * width;
    while (x < width) {
      if (mask[row + x]) {
        x++;
        continue;
      }
      const first = x;
      while (x < width && !mask[row + x]) x++;
      if (first > 0 && x < width && x - first <= 8) mask.fill(1, row + first, row + x);
    }
  }
  const queue = new Int32Array(n),
    boxes: OcrBox[] = [];
  for (let i = 0; i < n; i++) {
    if (!mask[i]) continue;
    let read = 0,
      end = 1,
      count = 0,
      x0 = width,
      y0 = height,
      x1 = 0,
      y1 = 0;
    queue[0] = i;
    mask[i] = 0;
    while (read < end) {
      const at = queue[read++],
        x = at % width,
        y = Math.floor(at / width);
      count++;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x + 1);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y + 1);
      for (const next of [
        x > 0 ? at - 1 : -1,
        x + 1 < width ? at + 1 : -1,
        y > 0 ? at - width : -1,
        y + 1 < height ? at + width : -1,
      ])
        if (next >= 0 && mask[next]) {
          mask[next] = 0;
          queue[end++] = next;
        }
    }
    const w = x1 - x0,
      h = y1 - y0;
    if (w < 35 || w > 450 || h < 8 || h > 42 || w / h < 2 || count / (w * h) < 0.5) continue;
    let white = 0;
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const at = (y * width + x) * 4;
        if (data[at] + data[at + 1] + data[at + 2] > 600) white++;
      }
    if (white / (w * h) < 0.45) boxes.push({ x0, y0, x1, y1 });
  }
  return boxes;
}
export function planCaptionCrops(
  captions: OcrCaption[],
  bars: OcrBox[],
  width: number,
  height: number,
  shouldRetry: (caption: OcrCaption) => boolean,
  isClear = (caption: OcrCaption) => !shouldRetry(caption),
): CaptionCrop[] {
  const clear = captions.filter(isClear);
  const raw = [
    ...bars.filter((b) => !clear.some((c) => sameStrip(c.bbox, b))),
    ...captions.filter(shouldRetry).map((c) => c.bbox),
  ];
  const crops: CaptionCrop[] = [];
  for (const b of raw) {
    const w = b.x1 - b.x0,
      h = b.y1 - b.y0;
    if (w < 25 || w > Math.min(800, width * 0.9) || h < 5 || h > 65 || w / h < 2) continue;
    const truncated = captions.some(
      (c) => (c.truncated || /…|\.{2,}/.test(c.text)) && sameStrip(b, c.bbox),
    );
    const duplicate = crops.find((c) => sameStrip(c, b));
    if (duplicate) {
      duplicate.x0 = Math.min(duplicate.x0, b.x0);
      duplicate.y0 = Math.min(duplicate.y0, b.y0);
      duplicate.x1 = Math.max(duplicate.x1, b.x1);
      duplicate.y1 = Math.max(duplicate.y1, b.y1);
      duplicate.truncated ||= truncated;
    } else crops.push({ ...b, truncated });
    if (crops.length >= 48) break;
  }
  // Adjacent OCR fragments from the same baseline belong in a single re-read.
  for (const box of crops)
    for (const caption of captions) {
      const b = caption.bbox,
        h = Math.min(box.y1 - box.y0, b.y1 - b.y0),
        gap = Math.max(b.x0 - box.x1, box.x0 - b.x1, 0);
      if (
        h >= 5 &&
        Math.abs((b.y0 + b.y1 - box.y0 - box.y1) / 2) <= h * 0.4 &&
        gap <= Math.max(5, h * 0.8) &&
        Math.max(box.x1, b.x1) - Math.min(box.x0, b.x0) < 600
      ) {
        box.x0 = Math.min(box.x0, b.x0);
        box.x1 = Math.max(box.x1, b.x1);
      }
    }
  return crops.map((box) => ({
    ...box,
    x0: Math.max(0, box.x0),
    y0: Math.max(0, box.y0),
    x1: Math.min(width, box.x1),
    y1: Math.min(height, box.y1),
  }));
}
