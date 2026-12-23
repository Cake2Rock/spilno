import { importLecture, type Lecture } from "./files.ts";
import type { Cue } from "./notes.ts";

export type Source =
  | { provider: "youtube"; id: string }
  | { provider: "drive"; id: string; resourceKey: string };

function youtubeId(url: URL) {
  if (url.hostname === "youtu.be") return url.pathname.slice(1);
  if (
    ["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"].includes(url.hostname)
  ) {
    if (url.pathname === "/watch") return url.searchParams.get("v");
    return url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)\/?$/)?.[1];
  }
}

export function parseSource(value: string): Source {
  const invalid = new Error("Вставте посилання на відео YouTube або файл Google Диска.");
  const address = value.trim();
  const input = address.includes("://") ? address : "https://" + address;
  if (!URL.canParse(input)) throw invalid;
  const url = new URL(input);
  if (!/^https?:$/.test(url.protocol) || url.port || url.username || url.password) throw invalid;
  const id = youtubeId(url);
  if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) return { provider: "youtube", id };
  if (url.hostname !== "drive.google.com") throw invalid;

  const file = url.pathname.match(/^\/file\/(?:u\/\d+\/)?d\/([^/]+)(?:\/|$)/)?.[1];
  const driveId =
    file ?? (["/open", "/uc"].includes(url.pathname) ? url.searchParams.get("id") : null);
  const resourceKey = url.searchParams.get("resourcekey") ?? "";
  if (!driveId || !/^[\w-]{10,200}$/.test(driveId) || !/^[\w-]{0,200}$/.test(resourceKey))
    throw new Error("Потрібне посилання на один файл Google Диска.");
  return { provider: "drive", id: driveId, resourceKey };
}

// A copied transcript may put the timestamp above the text or on the same line.
export function pastedCaptions(raw: string): Lecture {
  if (raw.includes("-->")) return importLecture(raw);
  const cues: Cue[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const match = line.trim().match(/^\[?((?:\d{1,2}:)?\d{1,2}:[0-5]\d)\]?(?:\s+|$)(.*)$/);
    const previous = cues.at(-1);
    if (!match) {
      if (previous && line.trim()) previous.text += " " + line.trim();
      continue;
    }
    const start = match[1].split(":").reduce((value, part) => value * 60 + Number(part), 0);
    if (previous && start < previous.start) throw new Error("Перевірте послідовність міток часу.");
    if (previous && start === previous.start) previous.text += " " + match[2];
    else {
      if (previous) previous.end = Math.min(start, previous.start + 10);
      cues.push({ start, end: start + 5, text: match[2] });
    }
  }
  for (const cue of cues) cue.text = cue.text.trim();
  const rows = cues.filter((cue) => cue.text);
  if (!rows.length || rows.length > 15000)
    throw new Error("Вставте текст із мітками часу, наприклад «0:15 Вступ».");
  return { cues: rows, slides: [] };
}
