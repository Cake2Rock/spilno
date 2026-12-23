import type { AttendanceDraft } from "../domain/attendance.ts";
import type { Data, Entity, Kind } from "../domain/models.ts";
import { resolvedLesson } from "../domain/lessons.ts";
import { fmt } from "../shared/format.ts";

type Snapshot = { data: Data; revision: number };
type Attachment = { name: string };

function taskWarning(task: Entity) {
  const title = `Видалити дедлайн «${task.title}»?`;
  const files: Attachment[] = task.attachments || [];
  if (!files.length) return title;
  return (
    title +
    "\n\nРазом із ним буде прибрано файли:\n" +
    files.map((file) => "• " + file.name).join("\n")
  );
}

function lessonWarning(lesson: Entity, data: Data, draft: AttendanceDraft) {
  const date = fmt(lesson.date, { day: "numeric", month: "long", year: "numeric" });
  const title = `Видалити пару «${resolvedLesson(lesson, data).name}»\n${date} · ${lesson.start}–${lesson.end}?`;
  const saved = data.attendance.filter((mark) => mark.lessonId === lesson.id).length;
  const unsaved = Object.values(draft).filter((mark) => mark.lessonId === lesson.id).length;
  const tasks = data.tasks.filter((task) => task.lessonId === lesson.id);
  const related: string[] = [];
  if (saved) related.push(`Відміток у журналі: ${saved}.`);
  if (tasks.length) related.push(`Домашні завдання (${tasks.length}):`);
  for (const task of tasks) {
    related.push("• " + task.title);
    for (const file of task.attachments || []) related.push("  Файл: " + file.name);
  }
  if (unsaved) related.push(`Незбережені відмітки журналу: ${unsaved}.`);
  if (!related.length) return title;
  return (
    title +
    "\n\nДо пари прикріплено:\n" +
    related.join("\n") +
    "\n\nПара та всі ці дані будуть видалені. Продовжити?"
  );
}

export function confirmRemoval(
  kind: Kind,
  record: Entity,
  { data, revision }: Snapshot,
  draft: AttendanceDraft,
) {
  if (kind === "tasks")
    return {
      type: "delete-task",
      value: { lesson: record, message: taskWarning(record), revision },
    };
  if (kind !== "lessons") return null;
  const lesson = data.lessons.find((entry) => entry.id === record.id) ?? record;
  return {
    type: "delete-lesson",
    value: { lesson, message: lessonWarning(lesson, data, draft), revision },
  };
}
