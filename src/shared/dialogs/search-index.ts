import type { Entity } from "../../domain/models.ts";
import { archivedSubjectName } from "../../domain/lessons.ts";
import type { Modal } from "../forms/types.ts";
import { fmt } from "../format.ts";

const resultLimit = 25;

export function searchText(value: string) {
  return value.trim().toLowerCase().replace(/[’ʼ‘]/g, "'").replace(/\s+/g, " ");
}

function entry(key: string, label: string, sub: string, modal: Modal, date = "") {
  const numeric = date.split("-").reverse().join(".");
  const text = searchText([label, sub, date, numeric].join(" "));
  return { key, label, sub, modal, text };
}

function dateAndTime(date: string, time: string) {
  return fmt(date, { day: "numeric", month: "long", year: "numeric" }) + " · " + time;
}

export function createSearchIndex(subjects: Entity[], tasks: Entity[], lessons: Entity[]) {
  const names = new Map(subjects.map((subject) => [subject.id, subject.name]));
  return [
    ...subjects.map((subject) =>
      entry("s" + subject.id, subject.name, "Предмет", { type: "subject", subject }),
    ),
    ...tasks.map((task) => {
      const due = task.dueDate ? " · " + dateAndTime(task.dueDate, task.dueTime || "23:59") : "";
      return entry(
        "t" + task.id,
        task.title,
        "Завдання · " + task.resolved.name + due,
        { type: "task", task },
        task.dueDate || "",
      );
    }),
    ...lessons.map((lesson) =>
      entry(
        "l" + lesson.id,
        names.get(lesson.subjectId) ?? archivedSubjectName,
        dateAndTime(lesson.date, lesson.start),
        { type: "lesson", lesson },
        lesson.date,
      ),
    ),
  ];
}

export function searchWorkspace(index: ReturnType<typeof createSearchIndex>, query: string) {
  const term = searchText(query);
  const matches = [];
  for (const row of index) {
    if (row.text.includes(term)) matches.push(row);
    if (matches.length === resultLimit) break;
  }
  return matches;
}
