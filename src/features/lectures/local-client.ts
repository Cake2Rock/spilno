import type { Cue, Slide } from "./notes";
import { importLecture } from "./files";
import type { Source } from "./sources";

export const endpoint = "http://127.0.0.1:8898";
export type Stage = "upload" | "speech" | "slides" | Source["provider"];
export type Update =
  | { stage: "speech"; duration?: number; seconds: number; cues: Cue[] }
  | { stage: "slides"; seconds: number }
  | { stage: "done"; slides: Slide[]; cues?: Cue[]; warning: string };
type Event = Update | { stage: "error"; message: string };

export async function ready() {
  if (!["http://127.0.0.1:8897", "http://localhost:8897"].includes(location.origin)) return false;
  try {
    const response = await fetch(endpoint + "/health", {
      signal: AbortSignal.timeout(3000),
      cache: "no-store",
    });
    const data: unknown = await response.json();
    return (
      response.ok && !!data && typeof data === "object" && "version" in data && data.version === 1
    );
  } catch {
    return false;
  }
}

const extensions: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
  "video/x-matroska": "mkv",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/ogg": "ogg",
  "audio/flac": "flac",
  "audio/wav": "wav",
  "audio/webm": "webm",
};

export async function loadSource(source: Source, signal: AbortSignal) {
  const response = await fetch(endpoint + "/" + source.provider, {
    method: "POST",
    headers: { "X-Spilno": "1", "Content-Type": "application/json" },
    body: JSON.stringify(source),
    cache: "no-store",
    signal,
  });
  if (response.status === 409) throw new Error("Модуль зайнятий обробкою іншого запису.");
  if (response.status === 413) throw new Error("Виберіть непорожній запис до 4 ГБ.");
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    if (data && typeof data === "object" && "message" in data && typeof data.message === "string")
      throw new Error(data.message);
    throw new Error("Не вдалося відкрити посилання. Перевірте доступ до запису.");
  }
  if (source.provider === "youtube") return importLecture(await response.text());
  const blob = await response.blob();
  const extension = extensions[blob.type];
  if (!blob.size || !extension) throw new Error("Google Диск не повернув відео або аудіо.");
  return new File([blob], "Google Drive." + extension, { type: blob.type });
}

export async function transcribe(
  file: File,
  withSlides: boolean,
  signal: AbortSignal,
  onUpdate: (event: Update) => void,
) {
  const response = await fetch(endpoint + (withSlides ? "/lecture" : "/audio"), {
    method: "POST",
    body: file,
    headers: { "X-Spilno": "1", "Content-Type": "application/octet-stream" },
    signal,
  });
  if (response.status === 409)
    throw new Error("Уже обробляється інший запис. Повторіть за хвилину.");
  if (!response.ok || !response.body)
    throw new Error("Не вдалося відкрити запис у локальному модулі.");
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) throw new Error("З’єднання з локальним модулем перервано.");
      const lines = (buffer + value).split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const event: Event = JSON.parse(line);
        if (event.stage === "error") throw new Error(event.message);
        onUpdate(event);
        if (event.stage === "done") return;
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}
