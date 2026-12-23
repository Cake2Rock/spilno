import {
  type Data,
  datesForSeries,
  eligible,
  type Kind,
  kinds,
  validateEntity,
} from "../../domain/index.ts";
import { HttpError } from "../http/response.ts";
import { uid } from "../security/crypto.ts";
import type { ChangeBody, ChangePlan, RecordChange } from "./types.ts";
export function planEntityChange(b: ChangeBody, data: Data): ChangePlan {
  const changes: RecordChange[] = [];
  let settings;
  const kind = b.kind as Kind;
  if (!kinds.includes(kind) || kind === "attendance") throw new HttpError("Невідомий розділ");
  if (b.action === "delete") {
    const id = b.id;
    if (!data[kind].some((v) => v.id === id)) throw new HttpError("Запис не знайдено", 404);
    const related =
      (kind === "subjects" &&
        (data.lessons.some((l) => l.subjectId === id) ||
          data.tasks.some((t) => t.subjectId === id))) ||
      (kind === "teachers" &&
        (data.subjects.some((s) => s.teacherId === id) ||
          data.lessons.some((l) => l.teacherId === id))) ||
      (kind === "semesters" && data.lessons.some((l) => l.semesterId === id)) ||
      (kind === "students" && data.attendance.some((a) => a.studentId === id));
    if (related)
      throw new HttpError(
        "Запис пов’язаний з історією. Архівуйте або скасуйте його, щоб зберегти дані.",
      );
    if (kind === "lessons") {
      const marks = data.attendance.filter((a) => a.lessonId === id);
      const tasks = data.tasks.filter((t) => t.lessonId === id);
      if ((marks.length || tasks.length) && b.deleteRelated !== true)
        throw new HttpError(
          `До пари прикріплено: відміток журналу — ${marks.length}, домашніх завдань — ${tasks.length}. Підтвердьте видалення пари разом із цими даними.`,
        );
      for (const a of marks) changes.push({ kind: "attendance", id: a.id, remove: true });
      for (const t of tasks) changes.push({ kind: "tasks", id: t.id, remove: true });
    }
    if (kind === "students" && data.settings.ocrRules)
      settings = {
        ...data.settings,
        ocrRules: data.settings.ocrRules.filter((rule: any) => rule.studentId !== id),
      };
    changes.push({ kind, id, remove: true });
  } else if (b.action === "save") {
    const value = { ...b.value, id: b.value?.id || uid() };
    if (
      kind === "tasks" &&
      JSON.stringify(value.attachments || []) !==
        JSON.stringify(data.tasks.find((t) => t.id === value.id)?.attachments || [])
    )
      throw new HttpError("Змінюйте вкладення через форму дедлайну");
    if (JSON.stringify(value).length > 20000) throw new HttpError("Запис завеликий");
    validateEntity(kind, value, data);
    if (
      kind === "semesters" &&
      data.lessons.some(
        (l) => l.semesterId === value.id && (l.date < value.start || l.date > value.end),
      )
    )
      throw new HttpError("Межі семестру не можуть виключати збережені заняття");
    if (
      kind === "students" &&
      data.attendance.some(
        (a) =>
          a.studentId === value.id &&
          !eligible(value, data.lessons.find((l) => l.id === a.lessonId)!),
      )
    )
      throw new HttpError("Ці дати виключають наявні відмітки. Історію потрібно зберегти.");
    if (
      kind === "lessons" &&
      data.attendance.some(
        (a) =>
          a.lessonId === value.id &&
          !eligible(data.students.find((s) => s.id === a.studentId)!, value),
      )
    )
      throw new HttpError("На цю дату студент з журналу ще не належав до групи");
    if (kind === "lessons" && b.repeat && b.repeat !== "none" && !b.value.id) {
      const sem = data.semesters.find((s) => s.id === value.semesterId)!;
      const end = b.repeatUntil || sem.end;
      if (end > sem.end || end < value.date)
        throw new HttpError("Перевірте дату завершення повторів");
      const dates = datesForSeries(value.date, end, b.repeat, sem.start);
      if (!dates.length)
        throw new HttpError("У вибраному періоді немає занять для цієї парності тижнів");
      const seriesId = uid();
      for (const date of dates) {
        const l = { ...value, id: uid(), date, seriesId };
        validateEntity("lessons", l, data);
        changes.push({ kind, value: l });
      }
    } else if (kind === "lessons" && b.scope === "series" && value.seriesId) {
      const original = data.lessons.find((l) => l.id === value.id)!;
      for (const l of data.lessons.filter(
        (l) => l.seriesId === value.seriesId && l.date >= original.date,
      )) {
        const v = {
          ...l,
          subjectId: value.subjectId,
          start: value.start,
          end: value.end,
          type: value.type,
          locationMode: value.locationMode,
          teacherId: value.teacherId,
          link: value.link,
          room: value.room,
          comment: value.comment,
          status: value.status,
        };
        validateEntity(kind, v, data);
        changes.push({ kind, value: v });
      }
    } else changes.push({ kind, value });
    if (kind === "semesters" && value.active)
      for (const sem of data.semesters.filter((s) => s.id !== value.id && s.active))
        changes.push({ kind, value: { ...sem, active: false } });
    if (kind === "lessons" && b.homework?.title) {
      const lesson = changes[0]?.value;
      if (!lesson) throw new HttpError("Не знайдено пару для домашнього завдання");
      const lessonId = lesson.id,
        task = { ...b.homework, id: uid(), lessonId };
      validateEntity("tasks", task, {
        ...data,
        lessons: [...data.lessons, lesson],
      });
      changes.push({ kind: "tasks", value: task });
    }
  } else throw new HttpError("Невідома дія");

  return { changes, settings };
}
