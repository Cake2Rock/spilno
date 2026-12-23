import { cosine, textRank, tfIdf } from "./text-rank.ts";

export type Cue = {
  start: number;
  end: number;
  text: string;
  review?: boolean;
  lexicalCoverage?: number;
};
export type Slide = Cue & { confidence: number };
export type Mode = "speech" | "fixed" | "adaptive";
type Note = Cue & {
  source: "speech" | "slide";
  kind?: "assignment" | "definition";
  spokenAt?: number;
};

const sentences = new Intl.Segmenter("uk", { granularity: "sentence" });
const maxChars = 260;
const minimumOcrConfidence = 0.5;
const repeatThreshold = 0.87;
const pairThreshold = 0.12;
const fillers = new Set(
  [
    "а в для з із зі і й на ну от отже по та то тобто у це що як але або чи щоб також бо про",
    "я ми ви ти він вона воно вони його її їх мені нам вам ними мене нас вас який яка які якого",
    "так ось там тут де того тому те той ті цей ця ці цього цьому вже ще ж би б собі себе",
    "да ага е о мм є був були була було отак власне значить взагалі тож просто",
    "цих цю їхній них наш ваша ваш мій моя тобі йому їй хтось щось хто оці оце",
    "такий така таке такі таку наприклад може можуть треба бути буде будуть будемо саме",
    "будь далі ніби наскільки зараз дуже чому такої знов якийсь якось таким цієї тоді можу",
  ]
    .join(" ")
    .split(" "),
);
const qualifiers = new Set(
  [
    "не ні без немає ніколи жодного якщо коли поки доки лише тільки умови має повинен необхідно",
    "потрібно більше менше мінімум максимум понад мінус плюс если только if not unless only",
    // Speech recognition can render limits as words.
    "нуль нуля один одна одну одне одного два дві двох три трьох чотири чотирьох п'ять п'яти",
    "шість шести сім семи вісім восьми дев'ять дев'яти десять десяти сорок сто двісті триста чотириста",
  ]
    .join(" ")
    .split(" "),
);
const quantity = /[\d<>=≤≥≠%]|(?:дцят[ьи]|десят|сот)$|^(?:тисяч|мільйон)/u;

function qualifierKey(words: string[]) {
  const index = words.findIndex((word) => qualifiers.has(word) || quantity.test(word));
  if (index < 0) return "";
  const range = words[index - 1] === "від" || words[index - 1] === "до";
  const tail = words.slice(range ? index - 1 : index);
  // A changed order of limits is meaningful, but a reordered explanation is common.
  const limits = tail.filter((word) => quantity.test(word));
  return limits.join(" ") + "|" + tail.sort().join(" ");
}

function* excerpts(text: string, slide: boolean) {
  // Ignore != and soft OCR wraps when locating boundaries. Slice the original
  // so neither the transcription nor the slide contents are rewritten.
  let layout = text.replace(/!(?==)/gu, "≠");
  if (slide) {
    const wrap = /(?<=:)\r?\n(?=\p{L})|(?<=[\p{L},])\r?\n(?=(?![оo]\s)\p{Ll})/gu;
    layout = layout.replace(wrap, (match) => " ".repeat(match.length));
  }
  const boundaries = sentences.segment(layout);
  for (const { index, segment } of boundaries) {
    let part = text.slice(index, index + segment.length).trim();
    if (slide) part = part.replace(/^(?:[oо•●▪]|\d+[.)])\s+(?=\p{Lu})/u, "");
    while (part.length > maxChars) {
      const space = part.lastIndexOf(" ", maxChars);
      const end = space > 0 ? space : maxChars;
      yield part.slice(0, end);
      part = part.slice(end).trimStart();
    }
    if (part) yield part;
  }
}

function terms(text: string) {
  const normalized = text.toLowerCase().replace(/[’ʼ]/gu, "'");
  const tokens = normalized.match(/\p{L}+(?:'\p{L}+)*|[+−-]?\d+(?:[.,]\d+)*|!=|[<>=≤≥≠%]/gu);
  return tokens?.filter((word) => !fillers.has(word)) ?? [];
}

function content(words: string[]) {
  // Keep grammatical markers in the qualifier check, out of the rank graph.
  return words
    .filter(
      (word) =>
        /\d/u.test(word) ||
        (!qualifiers.has(word) && word !== "до" && word !== "від" && word.length >= 2),
    )
    .map((word) => (word.length >= 6 ? word.replace(/[аеияуоі]$/u, "") : word));
}

// Structural labels only. The excerpt always comes from the source verbatim.
function classify(text: string): Note["kind"] {
  const line = text.replace(/\s+/gu, " ");
  const assignment =
    /^(?:домашнє завдання|домашня робота|завдання (?:додому|на дім|на наступну пару)|домашнее задание|homework)\s*[:–—-]?\s+\p{L}/iu;
  if (assignment.test(line)) return "assignment";
  const definition =
    /^\p{L}[\p{L}'’ʼ ()-]{1,54}?(?:\s?[–—-] |: (?=\p{Ll})| (?:означає|називається|називають|means|is defined as) )\p{L}/u;
  if (definition.test(line) && !line.includes("?")) return "definition";
}

type Fragment = {
  note: Note;
  confidence: number;
  words: string[];
  qualifier: string;
};

type Candidate = {
  note: Note;
  confidence: number;
  vector: Map<string, number>;
  qualifier: string;
  evidence: number;
  partner?: Candidate;
  score: number;
};

function fragments(cues: Cue[], source: Note["source"], mode: Mode): Fragment[] {
  const notes: Fragment[] = [];
  for (const cue of cues) {
    const { start, end } = cue;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) continue;
    const confidence = "confidence" in cue ? Number(cue.confidence) : 1;
    if (
      mode === "adaptive" &&
      source === "slide" &&
      !(confidence >= minimumOcrConfidence && confidence <= 1)
    )
      continue;
    for (const text of excerpts(cue.text, source === "slide")) {
      const tokens = terms(text);
      const words = content(tokens);
      if (!words.length) continue;
      const note: Note = { start, end, text, source };
      const kind = classify(text);
      if (kind) note.kind = kind;
      if (cue.review) note.review = true;
      if (cue.lexicalCoverage !== undefined) note.lexicalCoverage = cue.lexicalCoverage;
      notes.push({
        note,
        confidence,
        words,
        qualifier: qualifierKey(tokens),
      });
    }
  }
  return notes;
}

function candidates(speech: Fragment[], visual: Fragment[]): Candidate[] {
  const all = [...speech, ...visual];
  // Common IDF for cross-source cosine, separate graphs so a slide outside
  // the cue interval never becomes a direct vote for a spoken sentence.
  // Repeated frames can supply timing evidence without multiplying graph votes.
  const unique = new Map<string, number>();
  const documents: string[][] = [];
  const positions = all.map(({ note, words }) => {
    const key = note.source + " " + words.join(" ");
    if (!unique.has(key)) {
      unique.set(key, documents.length);
      documents.push(words);
    }
    return unique.get(key)!;
  });
  const vectors = tfIdf(documents);
  const split = positions[speech.length] ?? vectors.length;
  const ranks = [...textRank(vectors.slice(0, split)), ...textRank(vectors.slice(split))];
  return all.map(({ note, confidence, qualifier }, i) => {
    return {
      note,
      confidence,
      vector: vectors[positions[i]],
      score: ranks[positions[i]],
      evidence: 0,
      qualifier,
    };
  });
}

function link(candidate: Candidate, other: Candidate, evidence: number) {
  if (candidate.evidence >= evidence) return;
  candidate.evidence = evidence;
  candidate.partner = other;
}

function align(speech: Candidate[], slides: Candidate[], mode: Mode) {
  for (const slide of slides) {
    let anchor = 0.35;
    for (const spoken of speech) {
      if (spoken.note.start >= slide.note.end || slide.note.start >= spoken.note.end) continue;
      const similarity = cosine(spoken.vector, slide.vector);
      if (!similarity) continue;
      let shared = 0;
      for (const word of slide.vector.keys()) {
        if (spoken.vector.has(word) && /\p{L}/u.test(word)) shared++;
      }
      const weight = mode === "adaptive" ? slide.confidence * Math.min(1, shared / 3) : 1;
      const evidence = similarity * weight;
      // A slide may stay on screen for several minutes. A matching passage
      // can provide a more precise playback target without moving the slide.
      if (shared >= 3 && slide.confidence >= 0.75 && evidence > anchor) {
        if (spoken.note.start >= slide.note.start + 2) slide.note.spokenAt = spoken.note.start;
        else delete slide.note.spokenAt;
        anchor = evidence;
      }
      link(spoken, slide, evidence);
      link(slide, spoken, evidence);
    }
  }
}

function duplicate(a: Candidate, b: Candidate) {
  // A changed condition, sign or quantity must survive even a near-perfect cosine.
  return a.qualifier === b.qualifier && cosine(a.vector, b.vector) >= repeatThreshold;
}

function clarity(item: Candidate, target: number) {
  const { text } = item.note;
  const complete = /^[«"(]?[\p{Lu}\d]/u.test(text) && /[.!?][»")]?$/u.test(text);
  const coverage = Math.min(1, item.vector.size / target);
  const tokens = text.match(/[\p{L}\d]+/gu)?.length ?? 1;
  const density = Math.min(1, (2 * item.vector.size) / tokens) ** 2;
  const short = text.length < 20 && item.vector.size < 3;
  // Clipped columns and diagrams can still have high individual word scores.
  const lines = text.split("\n");
  const narrow = lines.length > 4 && lines.every((row) => row.length < 18);
  const mixedScripts = /\p{sc=Cyrillic}/u.test(text) && /\b[ABCEHKMOPTXY][aeiopxy]\b/u.test(text);
  const broken =
    narrow ||
    mixedScripts ||
    text.includes("(") !== text.includes(")") ||
    /\s(?:і|до|в|що|у|на|за|би|та|чи|з|то|по|а|с)[.?!]*$/iu.test(text) ||
    /[.!?]\s+\p{Ll}|[,;]$|,,|\||\p{L}[.]\p{Ll}|--|^\d \p{Lu}\p{Ll}/u.test(text);
  const dialog =
    /\?$|^(?:Вони|Він|Вона|От|То|І|А|Що|Щоб|Як|Для нас|Ну|Тобто|Ось|Але|Так|Ви|Я|Ми|Те|Це),?\s|будь ласка/iu.test(
      text,
    );
  const heading = /^(?:мета|ціль|приклад|відповідь)\s*[:–—-]/iu.test(text);
  const structure =
    broken || short ? 0.12 : dialog || heading ? 0.32 : complete || item.note.kind ? 1 : 0.25;
  // Prefer passages with recognizable vocabulary. A rare term is not an
  // error by itself, so this only affects ranking and never rewrites text.
  const lexical = item.note.lexicalCoverage ?? 1;
  return coverage ** 2 * density * structure * lexical ** 5 * (item.note.review ? 0.2 : 1);
}

function pick(all: Candidate[], mode: Mode, limit: number) {
  const ranked = [...all].sort((a, b) => b.score - a.score);
  const keep = new Set<Candidate>();
  const occupied = new Set<number>();
  const first = all.reduce((min, item) => Math.min(min, item.note.start), Infinity);
  const last = all.reduce((max, item) => Math.max(max, item.note.end), 0);
  const span = Math.max(120, (last - first) / limit);
  const band = ({ note }: Candidate) => Math.floor(((note.spokenAt ?? note.start) - first) / span);
  function add(item: Candidate) {
    if (keep.size === limit) return;
    for (const kept of keep) if (duplicate(item, kept)) return;
    keep.add(item);
    occupied.add(band(item));
  }
  // Homework is often a single, short slide. Its vocabulary can be completely
  // disconnected from the lecture graph, even when OCR is excellent.
  const assignment = ranked.find((item) => item.note.kind === "assignment");
  if (assignment) add(assignment);

  // Cover distinct stretches of a long class, but do not reserve a slot for
  // a cut-off phrase or a question without context just to fill a time band.
  const floor = all.some((item) => item.note.source === "slide") ? ranked[0].score * 0.4 : 0;
  for (const item of ranked) {
    if (keep.size === limit) break;
    if (item.score < floor && all.length > 3 * limit) continue;
    if (!occupied.has(band(item))) add(item);
  }
  if (mode === "adaptive") {
    for (const item of keep) {
      const pair = item.partner;
      if (
        pair?.qualifier &&
        pair.score >= Math.max(0.1, floor) &&
        item.evidence >= pairThreshold &&
        pair.qualifier !== item.qualifier
      )
        add(pair);
    }
  }
  for (const item of ranked) {
    if (keep.size === limit) break;
    add(item);
  }
  return all
    .filter((item) => keep.has(item))
    .map(({ note }) => note)
    .sort((a, b) => (a.spokenAt ?? a.start) - (b.spokenAt ?? b.start));
}

export function extractNotes(cues: Cue[], slides: Slide[], mode: Mode, budget: number): Note[] {
  const limit = Math.floor(budget);
  if (!Number.isFinite(limit) || limit < 1) return [];
  const speech = fragments(cues, "speech", mode);
  const visual = mode === "speech" ? [] : fragments(slides, "slide", mode);
  const all = candidates(speech, visual);
  if (!all.length) return [];
  align(all.slice(0, speech.length), all.slice(speech.length), mode);
  const target = Math.min(5, Math.ceil(Math.sqrt(all.length)));
  for (const item of all) {
    // A complete definition may introduce *new* vocabulary, yielding low
    // lexical centrality. Reward explicit definitions and explanatory clauses.
    const explanation =
      /\p{L}\s(?:проявляються|проявляється|полягає|визначається|передбачає|поділяються|залежить від|складається з|характеризується|призводить до)\s/iu.test(
        item.note.text,
      );
    const term = item.note.kind === "definition" && item.note.text.includes(":");
    const condition = /^якщо [^,]+, \p{L}.{10,}[.!]$/iu.test(item.note.text);
    const structure = explanation ? 0.65 : term ? 0.54 : condition || item.note.kind ? 0.4 : 0;
    item.score = (0.06 + structure + (item.score + item.evidence) / 2) * clarity(item, target);
    if (mode === "adaptive" && item.note.source === "slide") {
      item.score *= item.confidence * (0.8 + 0.2 * item.evidence);
    }
  }
  return pick(all, mode, limit);
}
