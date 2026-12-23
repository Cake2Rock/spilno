import type { Cue, Slide } from "./notes.ts";

export type Lecture = { cues: Cue[]; slides: Slide[] };

export function clock(time: number, precise = false) {
  const ms = precise ? Math.round(time * 1000) : Math.floor(time) * 1000;
  const h = Math.floor(ms / 3600000);
  const parts = [h, Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60];
  const stamp = parts.map((n) => String(n).padStart(2, "0")).join(":");
  return precise ? stamp + "," + String(ms % 1000).padStart(3, "0") : stamp;
}

export function subtitles(cues: Cue[]) {
  return cues
    .map((c, i) =>
      [i + 1, clock(c.start, true) + " --> " + clock(c.end, true), c.text, ""].join("\n"),
    )
    .join("\n");
}

function seconds(stamp: string) {
  return stamp
    .replace(",", ".")
    .split(":")
    .reduce((n, v) => 60 * n + Number(v), 0);
}
function parseSubtitles(text: string) {
  const cues: Cue[] = [];
  for (const block of text.split(/\n[ \t]*\n/)) {
    const lines = block.split("\n");
    const index = lines.findIndex((line) => line.includes("-->"));
    if (index < 0) continue;
    const times = lines[index]
      .trim()
      .match(/^((?:\d+:)?\d\d:\d\d[.,]\d{3})\s+-->\s+((?:\d+:)?\d\d:\d\d[.,]\d{3})(?:\s.*)?$/);
    if (!times) throw new Error("Перевірте час у субтитрах.");
    cues.push({
      start: seconds(times[1]),
      end: seconds(times[2]),
      text: lines
        .slice(index + 1)
        .join(" ")
        .replace(/<[^>]*>/g, "")
        .trim(),
    });
  }
  return { cues, slides: [] };
}

export function importLecture(raw: string): Lecture {
  const text = raw.trim().replace(/\r\n?/g, "\n");
  const data = text.startsWith("{") ? JSON.parse(text) : parseSubtitles(text);
  function valid(c: Cue) {
    return (
      c &&
      Number.isFinite(c.start) &&
      Number.isFinite(c.end) &&
      c.start >= 0 &&
      c.end > c.start &&
      (c.review === undefined || typeof c.review === "boolean") &&
      (c.lexicalCoverage === undefined ||
        (Number.isFinite(c.lexicalCoverage) && c.lexicalCoverage >= 0 && c.lexicalCoverage <= 1)) &&
      typeof c.text === "string" &&
      c.text.trim().length > 0
    );
  }
  const { cues, slides = [] } = data;
  if (
    !Array.isArray(cues) ||
    !Array.isArray(slides) ||
    (!cues.length && !slides.length) ||
    cues.length + slides.length > 15000 ||
    !cues.every(valid) ||
    !slides.every(
      (s: Slide) =>
        valid(s) && Number.isFinite(s.confidence) && s.confidence >= 0 && s.confidence <= 1,
    )
  )
    throw new Error("Перевірте текст та часові мітки файлу.");
  const byTime = (a: Cue, b: Cue) => a.start - b.start;
  return { cues: cues.sort(byTime), slides: slides.sort(byTime) };
}

export function download(name: string, contents: string) {
  const url = URL.createObjectURL(new Blob([contents], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
