import { validBirthday } from "./birthdays.ts";
import { deadlineFileCount, deadlineFileLimit, lessonTypes } from "./defaults.ts";
import type { Data, Entity, Kind } from "./models.ts";

export function validateDeadlineLink(value: any) {
  if (typeof value?.title !== "string" || !value.title.trim() || value.title.trim().length > 120)
    throw new Error("Укажіть назву посилання — до 120 символів");
  if (typeof value.url !== "string" || !value.url.trim() || value.url.trim().length > 2048)
    throw new Error("Укажіть коректне посилання");
  let parsed: URL;
  try {
    parsed = new URL(value.url.trim());
  } catch {
    throw new Error("Укажіть коректне посилання");
  }
  if (!["https:", "http:"].includes(parsed.protocol))
    throw new Error("Посилання має починатися з https:// або http://");
  return { title: value.title.trim(), url: value.url.trim() };
}

export function validateEntity(kind: Kind, v: Entity, data: Data) {
  const required = (key: string) => {
    if (typeof v[key] !== "string" || !v[key].trim())
      throw new Error("Заповніть обов’язкове поле: " + key);
  };
  const ref = (key: string, table: Kind) => {
    if (!data[table].some((x) => x.id === v[key]))
      throw new Error("Пов’язаний запис не знайдено: " + key);
  };
  const date = (key: string) => {
    if (
      v[key] &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(v[key]) ||
        Number.isNaN(Date.parse(v[key] + "T12:00:00Z")) ||
        new Date(v[key] + "T12:00:00Z").toISOString().slice(0, 10) !== v[key])
    )
      throw new Error("Некоректна дата");
  };
  if (kind === "subjects") {
    required("name");
    if (v.teacherId) ref("teacherId", "teachers");
    if (v.typeLinks !== undefined) {
      if (!Array.isArray(v.typeLinks) || v.typeLinks.length > lessonTypes.length)
        throw new Error("Перевірте посилання за типами занять");
      const types = new Set<string>();
      for (const entry of v.typeLinks) {
        if (!entry || !lessonTypes.includes(entry.type) || types.has(entry.type))
          throw new Error("Для кожного типу заняття має бути одне посилання");
        validateDeadlineLink({ title: entry.type, url: entry.url });
        if (
          entry.accessCode &&
          (typeof entry.accessCode !== "string" || entry.accessCode.length > 100)
        )
          throw new Error("Код конференції має містити не більше 100 символів");
        types.add(entry.type);
      }
    }
    if (v.timeLinks !== undefined) {
      if (!Array.isArray(v.timeLinks) || v.timeLinks.length > 12)
        throw new Error("Не більше 12 посилань за часом");
      const times = new Set<string>();
      for (const entry of v.timeLinks) {
        if (
          !entry ||
          !/^([01]\d|2[0-3]):[0-5]\d$/.test(entry.start) ||
          typeof entry.url !== "string" ||
          !/^https?:\/\//i.test(entry.url)
        )
          throw new Error("Перевірте час та посилання на заняття");
        if (times.has(entry.start)) throw new Error("Для одного часу має бути одне посилання");
        times.add(entry.start);
      }
    }
    if (
      v.accessCode !== undefined &&
      (typeof v.accessCode !== "string" || v.accessCode.length > 100)
    )
      throw new Error("Код конференції має містити не більше 100 символів");
  }
  if (kind === "teachers") required("name");
  if (kind === "students") {
    required("lastName");
    required("firstName");
    required("joined");
    date("joined");
    date("left");
    if (v.birthday !== undefined && v.birthday !== "" && !validBirthday(v.birthday))
      throw new Error("Перевірте день і місяць народження");
    if (v.left && v.left < v.joined) throw new Error("Дата вибуття передує даті вступу");
  }
  if (kind === "lessons") {
    required("date");
    ref("subjectId", "subjects");
    ref("semesterId", "semesters");
    date("date");
    if (v.type && !lessonTypes.includes(v.type)) throw new Error("Оберіть тип заняття");
    if (v.locationMode && !["online", "offline"].includes(v.locationMode))
      throw new Error("Оберіть формат заняття");
    if (v.locationMode === "offline") required("room");
    if (v.teacherId) ref("teacherId", "teachers");
    if (
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.start) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.end) ||
      v.start >= v.end
    )
      throw new Error("Перевірте час початку та завершення");
    const sem = data.semesters.find((s) => s.id === v.semesterId)!;
    if (v.date < sem.start || v.date > sem.end)
      throw new Error("Заняття має бути в межах семестру");
    if (
      v.status !== "cancelled" &&
      data.lessons.some(
        (l) =>
          l.id !== v.id &&
          l.date === v.date &&
          l.status !== "cancelled" &&
          l.start < v.end &&
          l.end > v.start,
      )
    )
      throw new Error("У цей час уже є інше заняття");
  }
  if (kind === "tasks") {
    required("title");
    if (v.classroomSource !== undefined) {
      const source = v.classroomSource;
      if (
        !source ||
        typeof source.account !== "string" ||
        source.account.length > 100 ||
        typeof source.courseId !== "string" ||
        !source.courseId ||
        source.courseId.length > 200 ||
        typeof source.workId !== "string" ||
        !source.workId ||
        source.workId.length > 200 ||
        typeof source.hidden !== "boolean" ||
        !Array.isArray(source.links) ||
        source.links.length > 20
      )
        throw new Error("Пошкоджене джерело Classroom");
      for (const link of source.links) {
        validateDeadlineLink(link);
        if (!link.url.startsWith("https://"))
          throw new Error("Матеріали Classroom мають використовувати HTTPS");
      }
    }
    if (v.lessonId) ref("lessonId", "lessons");
    else required("dueDate");
    if (v.subjectId) ref("subjectId", "subjects");
    date("dueDate");
    if (v.dueTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.dueTime))
      throw new Error("Некоректний час дедлайну");
    if (v.attachments !== undefined) {
      if (!Array.isArray(v.attachments) || v.attachments.length > deadlineFileCount)
        throw new Error("До дедлайну можна прикріпити до 10 файлів");
      const ids = new Set<string>();
      for (const file of v.attachments) {
        if (
          !file ||
          typeof file.id !== "string" ||
          !/^[0-9a-f-]{36}$/.test(file.id) ||
          ids.has(file.id) ||
          typeof file.name !== "string" ||
          !file.name.trim() ||
          file.name.length > 200 ||
          /[\\/\x00-\x1f\x7f]/.test(file.name) ||
          !Number.isInteger(file.size) ||
          file.size < 0 ||
          file.size > deadlineFileLimit ||
          typeof file.sha256 !== "string" ||
          !/^[0-9a-f]{64}$/.test(file.sha256)
        )
          throw new Error("Пошкоджені вкладення дедлайну");
        ids.add(file.id);
      }
    }
  }
  if (kind === "slots") {
    required("name");
    if (
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.start) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.end) ||
      v.start >= v.end
    )
      throw new Error("Перевірте часовий інтервал");
  }
  if (kind === "semesters") {
    required("name");
    required("start");
    required("end");
    date("start");
    date("end");
    if (v.start > v.end) throw new Error("Перевірте межі семестру");
  }
  for (const key of ["link", "classroom", "materials", "materialUrl"])
    if (v[key] && (typeof v[key] !== "string" || !/^https?:\/\//i.test(v[key])))
      throw new Error("Посилання має починатися з https:// або http://");
  if (v.color && !/^#[0-9a-f]{6}$/i.test(v.color)) throw new Error("Некоректний колір");
}
