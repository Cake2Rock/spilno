import {
  deadlineFileCount,
  deadlineFileLimit,
  lessonTypes,
  resolvedLesson,
  type Data,
  type Kind,
} from "../../domain/index.ts";
import type { Draft, FileChanges, LessonOptions, TypeLink } from "./types.ts";

export function isDirty(initial: Draft, draft: Draft, uploads: FileChanges, series: LessonOptions) {
  return (
    uploads.files.length > 0 ||
    uploads.removeFiles.length > 0 ||
    series.repeat !== "none" ||
    series.scope !== "single" ||
    Boolean(series.homework.title) ||
    JSON.stringify(initial) !== JSON.stringify(draft)
  );
}

// Polling may advance the workspace revision while this editor still holds an older record.
export function hasConflict(original: Draft, records: Draft[]) {
  if (!original.id) return false;
  const current = records.find((record) => record.id === original.id);
  return !current || (current !== original && JSON.stringify(current) !== JSON.stringify(original));
}

export function initialTypeLinks(defaultType: string, url: string): TypeLink[] {
  const type = lessonTypes.includes(defaultType) ? defaultType : "Лекція";
  return [
    { type, url },
    { type: type === "Семінар" ? "Лекція" : "Семінар", url: "" },
  ];
}

export function taskDateRequired(initial: Draft, current: Draft) {
  return !initial.id || Boolean(initial.dueDate) || !current.lessonId;
}

export function lessonChoices(data: Data, subjectId: string) {
  const matching = data.lessons
    .filter((lesson) => !subjectId || lesson.subjectId === subjectId)
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  return [
    { id: "", name: "Без прив’язки до пари" },
    ...matching.map((lesson) => ({
      id: lesson.id,
      name: [lesson.date, lesson.start, resolvedLesson(lesson, data).name].join(" · "),
    })),
  ];
}

function linkDeadline(draft: Draft, lessonId: string, data: Data): Draft {
  if (!lessonId) return { ...draft, lessonId: "" };
  const lesson = data.lessons.find((item) => item.id === lessonId);
  if (!lesson || (draft.subjectId && draft.subjectId !== lesson.subjectId)) return draft;
  return {
    ...draft,
    lessonId,
    subjectId: lesson.subjectId,
    dueDate: lesson.date,
    dueTime: lesson.start,
  };
}

export function changeField(
  kind: Kind,
  draft: Draft,
  name: string,
  value: string | boolean,
  data: Data,
): Draft {
  if (kind === "tasks" && name === "lessonId") return linkDeadline(draft, String(value), data);
  if (kind === "tasks" && name === "subjectId") {
    const linked = data.lessons.find((lesson) => lesson.id === draft.lessonId);
    return {
      ...draft,
      subjectId: value,
      lessonId: linked?.subjectId === value ? draft.lessonId : "",
    };
  }
  if (kind === "lessons" && name === "subjectId") {
    const subject = data.subjects.find((subject) => subject.id === value);
    const links: TypeLink[] = subject?.typeLinks || [];
    const type =
      links.find((entry) => entry.type === subject?.type)?.type ||
      links[0]?.type ||
      subject?.type ||
      "Заняття";
    return { ...draft, subjectId: value, type, link: "" };
  }
  if (kind === "lessons" && name === "type") return { ...draft, type: value, link: "" };
  return { ...draft, [name]: value };
}

export function previewLesson(draft: Draft, data: Data) {
  return resolvedLesson({ ...draft, id: draft.id ?? "" }, data);
}

export function prepareValue(kind: Kind, draft: Draft, data: Data): Draft {
  const value = { ...draft };
  if (kind === "tasks") {
    delete value.lesson;
    delete value.resolved;
    if (value.lessonId) delete value.subjectId;
  }
  if (kind === "lessons") {
    value.type = previewLesson(draft, data).type;
    if (value.locationMode === "online") value.room = "";
    else value.link = "";
  }
  return value;
}

export function uploadError(retained: number, uploads: Pick<File, "size">[]) {
  if (retained + uploads.length > deadlineFileCount)
    return "До дедлайну можна прикріпити до " + deadlineFileCount + " файлів";
  if (uploads.reduce((total, file) => total + file.size, 0) > deadlineFileLimit)
    return "За один раз можна завантажити до " + deadlineFileLimit / (1024 * 1024) + " МБ файлів";
  return "";
}
