import type { Cue, Slide } from "./notes.ts";

export type Moment = {
  start: number;
  title: string;
  kind: "topic" | "assignment" | "question" | "definition";
};

type Candidate = Moment & { score: number; keys: string[] };

const maxTitle = 72;
const homework =
  /домашн(?:є завдання|я робота|ее задание|ю роботу)|завдання додому|homework|(?<!\p{L})д[./]?з(?!\p{L})/iu;
const nextClass =
  /(?:до наступної|на наступну)\s+(?:пар|лекці|зустріч)|(?:до наступного|на наступне) заняття|(?:for|before) (?:the )?next class/iu;
const homeworkQuestion =
  /(?:по|щодо|про) домашн(?:ьому|ього)|(?:чи|коли|куди|як) (?:треба |потрібно |нам |можна )?(?:здава|здати|надсил|над[іи]сл|виконати|готувати|підготувати)/iu;
const definition =
  /^([\p{L}][\p{L}\p{N}’ʼ' ()-]{2,60}?)\s*(?:[—–-]\s+|:\s+| (?:означає|називається|визначається як|means|is defined as) )\p{L}/u;
const transition =
  /^(?:а )?(?:(?:тепер|далі|зараз|сьогодні) )?(?:ми )?(?:розглянемо|поговоримо про|наша тема|тема (?:лекції|заняття)|let['’]s discuss|(?:today )?we(?:'ll| will) (?:cover|discuss|talk about))(?:\s*[:—-]?\s+(.+)|$)/iu;
const filler =
  /^(?:так|то|а|ну|от|доброго дня|добрий день|добрий вечір|будемо|ви|ми|вони|він|вона|я|це|тут|там|і|але|тобто|добре|зараз|тепер|ага|ось|дякую|давайте|дивіться|thank you|okay|um)(?:[,. ]|$)/iu;
const dangling =
  /(?:^| )(?:та|чи|і|а|й|в|про|із|до|для|на|у|з|як|що|але|якщо|коли|щоб|по|від|of|for|the|and|to|a|or|in)$/iu;

function valid(cue: Cue) {
  return (
    Number.isFinite(cue.start) && cue.start >= 0 && Number.isFinite(cue.end) && cue.end > cue.start
  );
}

function keyWords(title: string) {
  const words = title.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return [...new Set(words.filter((w) => w.length > 2 || /\d/.test(w)).map((w) => w.slice(0, 7)))];
}

function candidate(
  start: number,
  raw: string,
  kind: Moment["kind"],
  score: number,
): Candidate | undefined {
  const text = raw
    .replace(/\s+/gu, " ")
    .trim()
    .replace(/[:;.]+$/u, "");
  if (!text || text.length > maxTitle || dangling.test(text) || filler.test(text)) return;
  if (
    /^(?:мета|ціль|приклад|задача|питання|тема|завдання|етап|example|aim|goal|question)$/iu.test(
      text,
    )
  )
    return;
  if (/[,|/–—-]$|[!?]\s|\||[(][^)]*$|^[^()]*[)]/u.test(text)) return;
  const keys = keyWords(text);
  if (!keys.length || (kind === "topic" && keys.length < 2 && text.length < 7)) return;
  return { start, title: text[0].toUpperCase() + text.slice(1), kind, score, keys };
}

// Administrative instructions can appear on a short slide and be modified
// several minutes later. Keep both times without inferring a deadline.
function instruction(cue: Cue) {
  const { start } = cue;
  const text = cue.text.replace(/\s+/gu, " ");
  const assignment = homework.exec(text);
  const next = nextClass.test(text);
  if (
    homeworkQuestion.test(text) ||
    ((assignment || next) && text.includes("?") && !("confidence" in cue))
  ) {
    if (text.endsWith("?") && !cue.review && !/[.!?]\s/u.test(text)) {
      const direct = candidate(start, text, "question", 13);
      if (direct) return direct;
    }
    return candidate(start, "Питання щодо завдання", "question", 13);
  }
  if (assignment) {
    const task = text.slice(assignment.index).split(/[.!?]/u)[0];
    return (
      candidate(start, task, "assignment", 16) ??
      candidate(start, "Домашнє завдання", "assignment", 16)
    );
  }
  if (next) return candidate(start, "Уточнення до наступного заняття", "assignment", 12);
}

// A slide can stay visible for several minutes before a term is explained.
// Only move the marker to speech if several words of its title agree.
function markExplanation(item: Candidate | undefined, slide: Slide, cues: Cue[]) {
  if (!item || item.keys.length < 2) return item;
  const match = cues.find((cue) => {
    if (cue.start < slide.start || cue.start >= slide.end) return false;
    const terms = keyWords(cue.text);
    const count = item.keys.filter((w) => terms.includes(w)).length;
    return count >= Math.max(2, item.keys.length * (2 / 3));
  });
  return match ? { ...item, start: match.start, score: item.score + 2 } : item;
}

function* pageMoments(slide: Slide, cues: Cue[]) {
  if (slide.confidence < 0.7 || slide.confidence > 1 || !Number.isFinite(slide.confidence)) return;
  yield instruction(slide);
  const weight = slide.end - slide.start >= 10 ? 8 : 5;
  const first = slide.text.trim().split(/\r?\n/u, 1)[0];
  for (const [index, block] of slide.text
    .trim()
    .split(/\r?\n\s*\n/u)
    .entries()) {
    const lines = block.trim().split(/\r?\n/u);
    let heading = lines[0];
    if (heading.endsWith(":") && lines[1]) heading += " " + lines[1];
    if (index === 0 && /^\p{Lu}/u.test(heading) && !/[,.:?!]/u.test(heading)) {
      for (const line of lines.slice(1, 4)) {
        if (
          !/^\p{Ll}/u.test(line) ||
          /[.:?!]/u.test(line) ||
          heading.length + line.length >= maxTitle
        )
          break;
        heading += " " + line;
      }
      yield markExplanation(candidate(slide.start, heading, "topic", weight), slide, cues);
    }
    for (const line of lines.slice(0, 2)) {
      const term = definition.exec(line.endsWith(":") ? heading : line.trim());
      if (!term || !/^\p{Lu}/u.test(term[1]) || homework.test(term[1])) continue;
      const score = term[1] === first ? 11 : index === 0 ? 9 : 7;
      yield markExplanation(candidate(slide.start, term[1], "definition", score), slide, cues);
    }
    const subject =
      /^(\p{Lu}[^.,:!?|]{6,58}?) (?:проявляються|проявляється|поділяються|складається з|характеризується|полягає|визначається)\s/u.exec(
        block.replace(/\s+/gu, " "),
      );
    if (subject) yield markExplanation(candidate(slide.start, subject[1], "topic", 9), slide, cues);
  }
}

// Reconnect split subtitles, keeping the start of the first caption.
function* passages(cues: Cue[]) {
  // Subtitles are often timed by line length, cutting sentences in half.
  // Keep the full sentence for analysis even when it won't fit in a title.
  const punctuated = cues.filter((c) => /[.?!]$/u.test(c.text.trim())).length > cues.length * 0.12;
  let current: Cue | undefined;
  for (const cue of cues) {
    const text = cue.text.trim();
    if (!text || /^\[.+\]$/u.test(text)) continue;
    const joinSentence =
      punctuated && cue.lexicalCoverage === undefined && current?.lexicalCoverage === undefined;
    const boundary =
      transition.test(text) ||
      homework.test(text) ||
      homeworkQuestion.test(text) ||
      nextClass.test(text) ||
      (/^\p{Lu}/u.test(text) && definition.test(text));
    if (
      current &&
      !boundary &&
      !/[.?!]$/u.test(current.text) &&
      (joinSentence
        ? current.text.length < 420
        : current.text.length < 44 &&
          (current.text.length + text.length < maxTitle || current.text.length < 19)) &&
      cue.start <= current.end + 2 &&
      cue.start - current.start <= (joinSentence ? 26 : 12)
    ) {
      if (current.text.endsWith(text)) continue;
      current.text += " " + text;
      current.end = cue.end;
      current.review ||= cue.review;
      if (cue.lexicalCoverage !== undefined)
        current.lexicalCoverage = Math.min(current.lexicalCoverage ?? 1, cue.lexicalCoverage);
    } else {
      if (current) yield current;
      current = { ...cue, text };
    }
  }
  if (current) yield current;
}

function* spokenMoments(cue: Cue) {
  const { start } = cue;
  const text = cue.text
    .replace(/\s+/gu, " ")
    .replace(
      /^(?:отже|наприклад|таким чином|загалом|насправді|питання в тому|so|for example),\s+/iu,
      "",
    );
  const what = /(?:^|[ ,])((?:що таке|what is|what are) [\p{L}'’ -]{3,50})[,?.]/iu.exec(text);
  if (what && !cue.review && !/ (?:він|це|вона|воно|this|that)(?: |$)/iu.test(what[1]))
    yield candidate(start, what[1] + "?", "question", 8);
  const subject =
    /^([\p{L}'’ -]{5,55}?) (?:полягає в|складається з|має назву|(?:тут )?є (?:мірою|основою|прикладом)|consists of)\s/iu.exec(
      text,
    );
  if (subject && keyWords(subject[1]).length >= 2)
    yield candidate(start, subject[1], "definition", 7);
  const acronym = /\p{Lu}[\p{L}\d-]{1,12} (?:розшифровується як|stands for) [\p{L} -]+[.?]/u.exec(
    text,
  );
  if (acronym)
    yield candidate(start, acronym[0], acronym[0].endsWith("?") ? "question" : "definition", 7);
  if (
    /^(?:ті|ці|ця|цей|яка|яке|який|там|що|самі|вся|відповідно|ось|отже|також|якщо|кожен|щиро|у будь-якому|насправді|один з|одна з|this|these|that|which|and|it|they|but|so)\s/iu.test(
      text,
    )
  )
    return;
  const change = transition.exec(text);
  if (change?.[1]) yield candidate(start, change[1].split(/[.,!?]/u)[0], "topic", 7);
  const term = !change && definition.exec(text);
  if (term) yield candidate(start, term[1], "definition", 7);
  if (cue.review || (cue.lexicalCoverage ?? 1) < 0.9) return;
  const question =
    text.endsWith("?") && /^(?:як|чи|чому|навіщо|де|коли|які|чим|как|how|why|what)\s/iu.test(text);
  if (
    question &&
    text.length > maxTitle &&
    /, (?:просто|якщо|коли|навіть|маючи|використовуючи)/iu.test(text)
  ) {
    yield candidate(start, text.split(",")[0] + "?", "question", 6);
  }
  if ((!question && text.endsWith("?")) || /[.?!]\s|, я |підписатися|дякуємо/iu.test(text)) return;
  if (text.split(/\s+/u).length < 4 || keyWords(text).length < 3) return;
  const complete = /[.!]$/u.test(text);
  if (
    cue.lexicalCoverage !== undefined &&
    ((!complete && !question) || /,.*,|будь ласка|^(\p{L}+),? (?:\p{L}{1,3} )?\1 /iu.test(text))
  )
    return;
  yield candidate(start, text, question ? "question" : "topic", question ? 5 : complete ? 4 : 1);
}

function overlaps(a: Candidate, b: Candidate, gap: number) {
  if (Math.abs(a.start - b.start) < gap) return true;
  const common = a.keys.filter((word) => b.keys.includes(word)).length;
  return common >= 0.8 * Math.max(a.keys.length, b.keys.length);
}

export function extractMoments(cues: Cue[], slides: Slide[], limit = 10): Moment[] {
  if (!Number.isFinite(limit) || limit < 1) return [];
  const speech = cues.filter(valid).sort((a, b) => a.start - b.start);
  const pool: Candidate[] = [];
  const add = (item?: Candidate) => {
    if (item) pool.push(item);
  };
  for (const slide of slides.filter(valid)) {
    for (const item of pageMoments(slide, speech)) add(item);
  }
  for (const cue of passages(speech)) {
    add(instruction(cue));
    for (const item of spokenMoments(cue)) add(item);
  }
  if (!pool.length) return [];

  pool.sort((a, b) => b.score - a.score || a.start - b.start);
  const duration = pool.reduce((end, c) => Math.max(end, c.start), 0);
  const selected: Candidate[] = [];
  const minGap = Math.max(3, Math.min(15, duration / (2 * limit)));
  // First cover the lecture as a whole, then fill gaps with distinct topics.
  for (const gap of [duration / (limit + 1), minGap]) {
    for (const next of pool) {
      if (selected.length >= Math.floor(limit)) break;
      // Instructions and corroborated definitions can follow one another closely.
      const distance = next.score >= 11 ? minGap : Math.max(minGap, gap);
      if (selected.some((prior) => overlaps(prior, next, distance))) continue;
      selected.push(next);
    }
  }
  return selected
    .sort((a, b) => a.start - b.start)
    .map(({ start, title, kind }) => ({ start, title, kind }));
}
