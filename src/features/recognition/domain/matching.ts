import { givenNames, knownNames } from "./vocabulary.ts";

export type OcrStudent = {
  id: string;
  firstName?: string;
  lastName?: string;
  middleName?: string;
  name?: string;
};
export type OcrRule = {
  id: string;
  key: string;
  text: string;
  type: "ignore" | "alias";
  studentId?: string;
  updatedAt: string;
};
export type OcrBox = { x0: number; y0: number; x1: number; y1: number };
export type OcrCaption = {
  id: string;
  text: string;
  confidence: number;
  bbox: OcrBox;
  truncated?: boolean;
};
export type OcrDecision = {
  state: "matched" | "review" | "ignored";
  studentId?: string;
  reason: string;
  candidates: { id: string; name: string; score: number }[];
};
export type OcrRegion = OcrCaption & OcrDecision & { captionIds: string[] };
export type OcrChoice =
  | { type: "ignore" }
  | { type: "alias"; studentId: string }
  | { type: "review" };
export const studentName = (s: OcrStudent) =>
  s.name || [s.lastName, s.firstName, s.middleName].filter(Boolean).join(" ");
export function normalizeRuleText(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’ʼ`]/g, "'")
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}
const letters: Record<string, string> = Object.fromEntries(
  Array.from("абвгґдеєжзиіїйклмнопрстуфхцчшщьюяыэёъ").map((c, i) => [
    c,
    [
      "a",
      "b",
      "v",
      "h",
      "g",
      "d",
      "e",
      "ie",
      "zh",
      "z",
      "y",
      "i",
      "i",
      "i",
      "k",
      "l",
      "m",
      "n",
      "o",
      "p",
      "r",
      "s",
      "t",
      "u",
      "f",
      "kh",
      "ts",
      "ch",
      "sh",
      "shch",
      "",
      "iu",
      "ia",
      "y",
      "e",
      "e",
      "",
    ][i],
  ]),
);
function fold(text: string) {
  return Array.from(text.normalize("NFKC").toLowerCase(), (c) => letters[c] ?? c)
    .join("")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/kh/g, "h")
    .replace(/y/g, "i")
    .replace(/i+/g, "i")
    .replace(/\s+/g, " ")
    .trim();
}
const vocabulary = new Set(knownNames.map(normalizeRuleText));
const controls =
  /^(в[ыь]йти|вийти|покинути|leave|exit|mute|unmute|chat|чат|звук|видео|відео|учасники|участники|participants|поделиться|поділитися|share|реакції|реакции|reactions|отреагировать|дополнительно|more|workplace|zoom workplace|stop video|start video|share screen|вимкнути мікрофон|увімкнути мікрофон|выключить микрофон|включить микрофон|вимкнути звук|увімкнути звук|выключить звук|включить звук|зупинити відео|остановить видео)$/u;
function defaultIgnore(text: string) {
  const key = normalizeRuleText(text);
  if (
    controls.test(key) ||
    /звук оригинала|звук оригіналу|zoom meeting|meeting room|original sound/u.test(key)
  )
    return "Службовий напис";
  if (vocabulary.has(key)) return "";
  const words: string[] = Array.from(key.match(/[\p{L}]+(?:['-][\p{L}]+)*/gu) || []);
  while (words.length >= 3 && words[0].length <= 2) words.shift();
  while (words.length >= 3 && words.at(-1)!.length <= 2) words.pop();
  if (words.length >= 2 && words.length <= 4 && words.every((w) => w.length >= 2)) return "";
  if (words.length === 1 && words[0].length >= 3 && /^\p{Lu}/u.test(text.trim())) return "";
  return "Не схоже на підпис учасника";
}
function ratio(a: string, b: string) {
  if (!a || !b) return 0;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 0; i < a.length; i++) {
    const next = [i + 1];
    for (let j = 0; j < b.length; j++)
      next.push(Math.min(next[j] + 1, row[j + 1] + 1, row[j] + (a[i] === b[j] ? 0 : 1)));
    row = next;
  }
  return 1 - row[b.length] / Math.max(a.length, b.length);
}
const variantCache = new Map<string, string[]>();
function variants(student: OcrStudent) {
  const name = studentName(student);
  const cached = variantCache.get(name);
  if (cached) return cached;
  const [last, first] = name.split(/\s+/);
  const surnames = [
    last,
    last.replace(/і|ї/g, "и").replace(/є/g, "е").replace(/ська$/, "ская").replace(/цька$/, "цкая"),
  ];
  const forms = [first, ...(givenNames[first] || [])].filter(Boolean);
  const result = Array.from(
    new Set(
      [name, ...surnames.flatMap((l) => forms.flatMap((f) => [`${l} ${f}`, `${f} ${l}`]))].map(
        fold,
      ),
    ),
  );
  if (variantCache.size > 1000) variantCache.clear();
  variantCache.set(name, result);
  return result;
}
function similarity(text: string, name: string) {
  return Math.max(
    ratio(text, name),
    ratio(text.split(" ").sort().join(" "), name.split(" ").sort().join(" ")),
    ratio(text.replaceAll(" ", ""), name.replaceAll(" ", "")),
    text.includes(" ") ? 0 : Math.max(...name.split(" ").map((token) => ratio(text, token))),
  );
}
function fullNameSimilarity(text: string, student: OcrStudent) {
  const compact = fold(text).replaceAll(" ", "");
  return Math.max(
    ...variants(student)
      .filter((v) => v.includes(" "))
      .map((v) => ratio(compact, v.replaceAll(" ", ""))),
    0,
  );
}
export function matchCaption(
  text: string,
  confidence: number,
  students: OcrStudent[],
  rules: OcrRule[],
  choice?: OcrChoice,
  truncated = false,
): OcrDecision {
  const exact = rules.find((rule) => rule.key === normalizeRuleText(text));
  const action = choice ?? exact;
  if (action?.type === "ignore")
    return {
      state: "ignored",
      reason: choice ? "Ігнор у цій перевірці" : "Збережене правило ігнору",
      candidates: [],
    };
  if (action?.type === "alias") {
    const student = students.find((s) => s.id === action.studentId);
    if (student) {
      if (!choice && confidence < 35)
        return {
          state: "review",
          reason: "OCR нечіткий — підтвердіть збережений нікнейм",
          candidates: [{ id: student.id, name: studentName(student), score: 1 }],
        };
      return {
        state: "matched",
        studentId: student.id,
        reason: choice ? "Підтверджено старостою" : "Збережений нікнейм",
        candidates: [],
      };
    }
  }
  let folded = fold(text);
  const tokens = folded.split(" ");
  while (tokens.length >= 3 && tokens[0].length <= 2) tokens.shift();
  while (tokens.length >= 3 && tokens.at(-1)!.length <= 2) tokens.pop();
  folded = tokens.join(" ");
  const ignore = defaultIgnore(text);
  if (
    !action &&
    (ignore === "Службовий напис" || folded.length < 3 || (ignore && tokens.length > 4))
  )
    return { state: "ignored", reason: ignore || "Не схоже на ім’я", candidates: [] };
  const candidates = students
    .map((s) => ({
      id: s.id,
      name: studentName(s),
      score: Math.max(...variants(s).map((v) => similarity(folded, v))),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  // A deliberate "review" choice overrides automatic filters for this scan.
  if (!action && ignore && (!candidates[0] || candidates[0].score < 0.86))
    return { state: "ignored", reason: ignore, candidates };
  const top = candidates[0];
  const margin = top ? top.score - (candidates[1]?.score ?? 0) : 0;
  const compactFull =
    !!top &&
    folded.replaceAll(" ", "").length >= 8 &&
    fullNameSimilarity(folded, students.find((s) => s.id === top.id)!) >= 0.92;
  const complete = (tokens.length >= 2 && tokens.every((t) => t.length >= 3)) || compactFull;
  const safe =
    top &&
    top.score >= 0.86 &&
    margin >= 0.1 &&
    confidence >= 35 &&
    complete &&
    !truncated &&
    !/…|\.{2,}/.test(text) &&
    (!ignore || compactFull);
  if (!action && safe)
    return { state: "matched", studentId: top.id, reason: "Впевнений збіг", candidates };
  const reason =
    truncated || /…|\.{2,}/.test(text)
      ? "Обрізаний підпис"
      : tokens.length === 1
        ? "Оберіть студентку за коротким ім’ям"
        : confidence < 35
          ? "Низька чіткість OCR"
          : !top || top.score < 0.86
            ? "Напис відрізняється від списку групи"
            : margin < 0.1
              ? "Є кілька схожих кандидаток"
              : "Перевірте підпис";
  return { state: "review", reason, candidates };
}
export function validateOcrRules(value: unknown, students: OcrStudent[]): OcrRule[] {
  if (!Array.isArray(value) || value.length > 500) throw new Error("Можна зберегти до 500 правил");
  const keys = new Set<string>(),
    ids = new Set<string>();
  const result = value.map((v: any) => {
    if (
      !v ||
      typeof v.id !== "string" ||
      !v.id ||
      v.id.length > 160 ||
      ids.has(v.id) ||
      typeof v.text !== "string" ||
      !v.text.trim() ||
      v.text.length > 120
    )
      throw new Error("Некоректне правило розпізнавання");
    const key = normalizeRuleText(v.text);
    if (!key || keys.has(key) || v.key !== key)
      throw new Error("Повторний або порожній напис у правилах");
    if (
      !["alias", "ignore"].includes(v.type) ||
      (v.type === "alias" && !students.some((s) => s.id === v.studentId))
    )
      throw new Error("Студентку для нікнейма не знайдено");
    if (typeof v.updatedAt !== "string" || v.updatedAt.length > 40)
      throw new Error("Некоректна дата правила");
    keys.add(key);
    ids.add(v.id);
    return {
      id: v.id,
      key,
      text: v.text.trim(),
      type: v.type,
      ...(v.type === "alias" ? { studentId: v.studentId } : {}),
      updatedAt: v.updatedAt,
    } as OcrRule;
  });
  if (new TextEncoder().encode(JSON.stringify(result)).length > 48000)
    throw new Error("Правила займають забагато місця; видаліть зайві");
  return result;
}
export function saveOcrRule(
  rules: OcrRule[],
  input: any,
  students: OcrStudent[],
  id: string,
  now: string,
) {
  if (typeof input?.text !== "string") throw new Error("Укажіть напис");
  const key = normalizeRuleText(input.text),
    old = rules.find((r) => r.key === key);
  const rule = {
    id: old?.id ?? id,
    key,
    text: input.text,
    type: input.type,
    studentId: input.studentId,
    updatedAt: now,
  };
  return validateOcrRules([...rules.filter((r) => r.key !== key), rule], students);
}
function overlaps(a: OcrBox, b: OcrBox) {
  const aa = (a.x1 - a.x0) * (a.y1 - a.y0),
    bb = (b.x1 - b.x0) * (b.y1 - b.y0);
  const intersection =
    Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) *
    Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
  return (
    aa > 0 &&
    bb > 0 &&
    intersection / Math.min(aa, bb) >= 0.7 &&
    Math.max(aa, bb) / Math.min(aa, bb) <= 3
  );
}
export function buildRegions(
  captions: OcrCaption[],
  students: OcrStudent[],
  rules: OcrRule[],
  choices: Record<string, OcrChoice>,
): OcrRegion[] {
  const groups: OcrCaption[][] = [];
  for (const caption of captions) {
    const group = groups.find((g) => g.some((c) => overlaps(c.bbox, caption.bbox)));
    if (group) group.push(caption);
    else groups.push([caption]);
  }
  return groups.map((group) => {
    const options = group.map((caption) => {
      const full = Math.max(
        ...students.map((student) => fullNameSimilarity(caption.text, student)),
        0,
      );
      const quality =
        full >= 0.86 ? 2 + full : defaultIgnore(caption.text) === "Службовий напис" ? 1 : 0;
      return {
        caption,
        quality,
        decision: matchCaption(
          caption.text,
          caption.confidence,
          students,
          rules,
          choices[caption.id],
          caption.truncated,
        ),
      };
    });
    const ids = new Set(
      options.filter((o) => o.decision.state === "matched").map((o) => o.decision.studentId),
    );
    const rank = (option: (typeof options)[number]) =>
      ({ matched: 2, review: 1, ignored: 0 })[option.decision.state];
    options.sort(
      (a, b) =>
        rank(b) - rank(a) || b.quality - a.quality || b.caption.confidence - a.caption.confidence,
    );
    const best = options[0];
    return {
      ...best.caption,
      ...best.decision,
      id: group[0].id,
      captionIds: group.map((c) => c.id),
      ...(ids.size > 1
        ? { state: "review" as const, studentId: undefined, reason: "Суперечливі імена" }
        : {}),
    };
  });
}
export function attendanceFromScreenshots(
  lessonId: string,
  students: OcrStudent[],
  decisions: Pick<OcrDecision, "state" | "studentId">[],
  allParticipants: boolean,
) {
  const present = new Set(decisions.filter((d) => d.state === "matched").map((d) => d.studentId));
  return students
    .filter((s) => allParticipants || present.has(s.id))
    .map((s) => ({
      lessonId,
      studentId: s.id,
      status: present.has(s.id) ? ("present" as const) : ("absent" as const),
    }));
}
