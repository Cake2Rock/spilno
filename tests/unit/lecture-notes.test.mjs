import { test } from "node:test";
import assert from "node:assert/strict";
import { extractNotes } from "../../src/features/lectures/notes.ts";
import { extractMoments } from "../../src/features/lectures/moments.ts";

const cue = (start, text) => ({ start, end: start + 5, text });
const slide = (start, text, confidence = 1) => ({ ...cue(start, text), confidence });

test("speech uses original words and timestamps, with no slide or input changes", () => {
  const first = cue(1, "Спершу сортуємо масив.");
  const last = cue(9, "Далі шукаємо елемент.");
  const cues = Object.freeze([Object.freeze(last), Object.freeze(first)]);
  assert.deepEqual(extractNotes(cues, [slide(1, "Слайд")], "speech", 5), [
    { ...first, source: "speech" },
    { ...last, source: "speech" },
  ]);
});

test("empty, invalid and non-positive budgets return no notes", () => {
  for (const budget of [0, -1, Number.NaN, Infinity]) {
    assert.deepEqual(extractNotes([cue(0, "Дані")], [], "speech", budget), []);
  }
  const invalid = [
    cue(-1, "Дані"),
    cue(NaN, "Текст"),
    cue(2, " … "),
    { start: 4, end: 1, text: "А" },
  ];
  assert.deepEqual(extractNotes(invalid, [], "adaptive", 10), []);
  assert.deepEqual(extractNotes([], [slide(0, "Ключ", 0)], "adaptive", 2), []);
});

test("the most connected statement outranks isolated and peripheral ones", () => {
  const center = cue(20, "Граф складається з вершин та ребер.");
  const cues = [
    cue(0, "Розклад занять."),
    cue(10, "Побудуємо граф."),
    center,
    cue(30, "Нумерація вершин."),
    cue(40, "Ваги ребер."),
  ];
  assert.deepEqual(extractNotes(cues, [], "speech", 1), [{ ...center, source: "speech" }]);
});

test("one occurrence of repeated text, including OCR punctuation and filler variants", () => {
  const text = "Метод двійкового пошуку потребує впорядкованого масиву";
  const duplicate = [cue(2, text + "."), cue(12, "Отже, " + text), cue(15, text.toUpperCase())];
  for (const mode of ["speech", "fixed", "adaptive"]) {
    const notes = extractNotes(duplicate, [slide(2, text)], mode, 10);
    assert.equal(notes.length, 1);
    assert.equal(notes[0].text, text + ".");
    assert.equal(notes[0].source, "speech");
  }
});

test("changed values, inequalities, negations and conditions are not duplicates", () => {
  const base = "Для послідовного обчислення всіх елементів цього масиву цикл";
  const endings = [
    "працює.",
    "не працює.",
    "працює, якщо x > 10.",
    "працює, якщо x < 10.",
    "працює, якщо x < 12.",
    "працює, якщо масив порожній.",
    "працює, якщо масив впорядкований.",
  ];
  const cues = endings.map((end, i) => cue(i * 5, base + " " + end));
  assert.deepEqual(
    extractNotes(cues, [], "adaptive", 8).map((n) => n.text),
    cues.map((n) => n.text),
  );
});

test("adaptive ranking considers both slide timing and OCR quality", () => {
  const a = cue(0, "Розклад занять другого семестру.");
  const b = cue(10, "Пошук елемента у масиві.");
  const key = "Пошук елемента";
  const best = (mode, start, confidence) =>
    extractNotes([a, b], [slide(start, key, confidence)], mode, 1)[0].text;
  assert.equal(best("adaptive", 10, 0.95), b.text);
  assert.equal(best("adaptive", 10, 0.02), a.text);
  assert.equal(best("adaptive", 5, 1), a.text);
  assert.equal(best("fixed", 10, 0.02), b.text);
  const uncertain = { ...a, lexicalCoverage: 0.25 };
  assert.equal(extractNotes([uncertain, b], [], "speech", 1)[0].text, b.text);
  const definition = { ...slide(0, "Вектор — упорядкований набір чисел."), end: 200 };
  const explanation = cue(75, "Коли потрібен упорядкований набір чисел?");
  const [note] = extractNotes([explanation], [definition], "adaptive", 1);
  assert.equal(note.start, 0);
  assert.equal(note.spokenAt, 75);
  assert.equal(
    extractNotes([explanation], [slide(100, definition.text)], "adaptive", 1)[0].spokenAt,
    undefined,
  );
});

test("spoken numbers, range direction and mathematical signs survive repetition filtering", () => {
  const prefix =
    "Викладач рекомендує повторювати цю довгу послідовність операцій обробки та перевірки окремих елементів масиву";
  for (const [a, b] of [
    ["десять разів", "двадцять разів"],
    ["від 12 разів", "до 12 разів"],
    ["x = 12", "x != 12"],
  ]) {
    const cues = [cue(1, prefix + " " + a), cue(11, prefix + " " + b)];
    assert.deepEqual(
      extractNotes(cues, [], "speech", 2).map((n) => n.text),
      cues.map((n) => n.text),
    );
  }
});

test("matching only the number in an unrelated slide is not lexical support", () => {
  const first = cue(1, "Початок обговорення.");
  const last = cue(9, "Прочитайте сторінку 23.");
  const notes = extractNotes([first, last], [slide(9, "23 студенти")], "adaptive", 1);
  assert.equal(notes[0].text, first.text);
});

test("standalone slides and unusually long unspaced input produce bounded, verbatim excerpts", () => {
  const title = slide(3, "Символ".repeat(70));
  const notes = extractNotes([], [title], "adaptive", 1);
  assert.equal(notes[0].source, "slide");
  assert.ok(title.text.includes(notes[0].text) && notes[0].text.length <= 260);
});

test("adaptive mode keeps the slide thesis with the spoken condition on a tight budget", () => {
  const thesis = slide(10, "Двійковий пошук знаходить елемент масиву.");
  const detail = cue(11, "Двійковий пошук працює, лише якщо масив впорядкований.");
  const notes = extractNotes([cue(0, "Тема лекції."), detail], [thesis], "adaptive", 2);
  assert.deepEqual(notes, [
    { ...cue(thesis.start, thesis.text), source: "slide" },
    { ...detail, source: "speech" },
  ]);
});

test("long cues split into short verbatim extracts with the cue's original timing", () => {
  const speech = cue(20, "Поріг становить 1.5 %. Перевіряємо результат. " + "Слово ".repeat(90));
  const notes = extractNotes([speech], [], "speech", 10);
  assert.equal(notes[0].text, "Поріг становить 1.5 %.");
  assert.equal(notes[1].text, "Перевіряємо результат.");
  for (const note of notes) {
    assert.equal(note.start, speech.start);
    assert.equal(note.end, speech.end);
    assert.ok(speech.text.includes(note.text) && note.text.length <= 280);
  }
});

test("a long lecture stays within budget, ordered and deterministic", () => {
  const cues = Array.from({ length: 600 }, (_, i) =>
    cue(i * 6, "Вправа " + i + " на тему " + (i % 30)),
  );
  const notes = extractNotes(cues, [], "adaptive", 12.8);
  assert.equal(notes.length, 12);
  assert.ok(notes.every((note, i) => !i || notes[i - 1].start < note.start));
  assert.deepEqual(notes, extractNotes(cues, [], "adaptive", 12.8));
});

test("discourse-only replies cannot displace substantive statements", () => {
  const answers = ["Ну, але", "А ви", "Тобто", "вони", "Так.", "тут, там", "ми"];
  const statement = cue(60, "Матриця містить коефіцієнти системи рівнянь.");
  const speech = [...answers.map((s, i) => cue(i * 5, s)), statement];
  assert.deepEqual(extractNotes(speech, [], "speech", 6), [{ ...statement, source: "speech" }]);
});

test("OCR line wraps preserve the complete statement and its source text", () => {
  const text = "Значення параметра впливає на\nшвидкість збіжності методу.";
  const [note] = extractNotes([], [slide(60, text)], "adaptive", 1);
  assert.equal(note.text, text);
});

test("numbers at the beginning of a slide sentence are retained", () => {
  const line = "12 ГБ пам’яті потрібно для обробки зображення.";
  assert.equal(extractNotes([], [slide(5, line)], "adaptive", 1)[0].text, line);
});

test("a complete statement wins against a cluster of clipped phrases", () => {
  const thesis = cue(40, "Розв’язок системи залежить від визначника матриці.");
  const bursts = ["Далі зразок.", "Розглянемо зразок", "Ще зразок.", "Новий зразок."];
  const input = [...bursts.map((text, i) => cue(i * 6, text)), thesis];
  assert.equal(extractNotes(input, [], "speech", 1)[0].text, thesis.text);
});

test("repeated slides and reordered spoken questions count once, while real changes survive", () => {
  const text = "Якщо система нестійка, як раніше вимірювали амплітуду?";
  const slides = Array.from({ length: 6 }, (_, i) => slide(i * 6, text));
  const spoken = cue(2, "А якщо система нестійка, то як ви вимірювали амплітуду раніше?");
  const change = cue(9, "Якщо система нестійка, як вимірювали амплітуду раніше за 15 секунд?");
  const notes = extractNotes([spoken, change], slides, "adaptive", 8);
  assert.equal(notes.length, 2);
  assert.equal(notes[1].text, change.text);
});

test("a repeated theme near the end cannot monopolize a whole lecture", () => {
  const speech = [
    cue(0, "Щільність речовини залежить від температури."),
    cue(600, "Випаровування прискорюється під час нагрівання."),
    cue(1200, "Зміна тиску впливає на точку кипіння."),
    ...Array.from({ length: 30 }, (_, i) =>
      cue(1800 + i * 5, "Етап " + i + " моделювання взаємодії атомів."),
    ),
  ];
  for (const mode of ["speech", "fixed", "adaptive"]) {
    const notes = extractNotes(speech, [], mode, 4);
    assert.deepEqual(
      notes.slice(0, 3).map((x) => x.start),
      [0, 600, 1200],
    );
    assert.ok(notes[3].start >= 1800);
  }
});

test("definitions and assignments survive a budget dominated by repeated discussion", () => {
  const discussion = Array.from({ length: 45 }, (_, i) =>
    cue(10 * i, "Чому змінилася швидкість руху тіла у досліді " + i + "?"),
  );
  const definition = slide(45, "Інерція — властивість тіла зберігати стан руху.");
  const work = slide(400, "Домашнє завдання:\nПобудувати графік залежності сили від часу.");
  const notes = extractNotes(discussion, [definition, work], "adaptive", 2);
  assert.deepEqual(
    notes.map((n) => n.kind),
    ["definition", "assignment"],
  );
  assert.deepEqual(
    notes.map((n) => n.text),
    [definition.text, work.text],
  );
});

test("chapters merge recurring headings but retain homework and its later clarification", () => {
  const pages = [
    slide(1, "Рух тіла\nРух тіла — зміна положення тіла у просторі."),
    slide(3, "Рух тіла"),
    slide(400, "Домашнє завдання:\nПобудувати графік шляху."),
  ];
  const talk = [cue(451, "Чи треба здати графік до наступної пари?")];
  const moments = extractMoments(talk, pages);
  assert.deepEqual(
    moments.map((m) => m.start),
    [1, 400, 451],
  );
  assert.deepEqual(
    moments.map((m) => m.kind),
    ["definition", "assignment", "question"],
  );
  assert.equal(extractMoments(talk, pages, 1)[0].start, 400);
});

test("short subtitles produce a concise chapter at the beginning of each explanation", () => {
  const [topic] = extractMoments([cue(0, "Тема заняття — робоча пам’ять.")], []);
  assert.equal(topic.title, "Робоча пам’ять");
  const captions = [
    cue(10, "Закон збереження"),
    cue(15, "енергії — це закон, за яким"),
    cue(20, "енергія не зникає."),
    cue(90, "Як виміряти швидкість руху?"),
  ];
  const moments = extractMoments(captions, []);
  assert.deepEqual(moments[0], {
    start: 10,
    title: "Закон збереження енергії",
    kind: "definition",
  });
  assert.equal(moments[1].start, 90);
  assert.deepEqual(extractMoments([cue(1, "М-м."), cue(35, "Так, так.")], []), []);
});
