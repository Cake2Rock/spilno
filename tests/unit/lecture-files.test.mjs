import { test } from "node:test";
import assert from "node:assert/strict";
import { importLecture, subtitles, clock } from "../../src/features/lectures/files.ts";
import { parseSource, pastedCaptions } from "../../src/features/lectures/sources.ts";

test("lecture links use provider IDs and timestamps survive a pasted transcript", () => {
  for (const link of [
    "https://youtu.be/AbCdEfg_123?feature=share",
    "https://www.youtube.com/watch?v=AbCdEfg_123&t=123",
    "https://m.youtube.com/live/AbCdEfg_123",
  ])
    assert.deepEqual(parseSource(link), { provider: "youtube", id: "AbCdEfg_123" });
  assert.deepEqual(
    parseSource("https://drive.google.com/file/d/abcDEF12345678_9/view?resourcekey=0-xyz"),
    { provider: "drive", id: "abcDEF12345678_9", resourceKey: "0-xyz" },
  );
  for (const link of [
    "https://www.youtube.com.evil.example/watch?v=AbCdEfg_123",
    "https://drive.google.com/drive/folders/abcDEF12345678_9",
    "https://drive.google.com/open?id=..%2Fother",
    "https://example.org",
  ])
    assert.throws(() => parseSource(link));
  const pasted = pastedCaptions("0:02\nПерша теза\n01:03 Друга теза\n1:01:02\nВисновок");
  assert.deepEqual(
    pasted.cues.map((row) => row.start),
    [2, 63, 3662],
  );
  assert.equal(pasted.cues[0].text, "Перша теза");
  assert.throws(() => pastedCaptions("Без міток"));
});
const cue = { start: 62.5, end: 67.003, text: "Умова прикладу" };
test("SRT, WebVTT and JSON preserve lecture timestamps", () => {
  const file = subtitles([cue]);
  assert.deepEqual(importLecture(file).cues, [cue]);
  assert.deepEqual(
    importLecture("\ufeffWEBVTT\r\n\r\n01:02.500 --> 01:07.003 align:left\r\nУмова прикладу").cues,
    [cue],
  );
  const lecture = { cues: [cue], slides: [{ ...cue, confidence: 0.91 }] };
  assert.deepEqual(importLecture(JSON.stringify(lecture)), lecture);
  assert.equal(clock(3599.9999, true), "01:00:00,000");
});
test("invalid, backwards or empty subtitle data is rejected", () => {
  for (const data of [
    "",
    "no captions",
    "1\n00:01.000 --> 00:00.900\nbad",
    '{"cues":[]}',
    JSON.stringify({ cues: [{ ...cue, start: -10 }] }),
    JSON.stringify({ cues: [cue], slides: [{ ...cue, confidence: 2 }] }),
  ])
    assert.throws(() => importLecture(data));
});
