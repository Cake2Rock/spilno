import type { AttendanceStatus, Data, Entity } from "./models.ts";

export const eligible = (s: Entity, l: Entity) =>
  s.joined <= l.date && (!s.left || s.left >= l.date);

export function attendanceStatus(record?: Entity): AttendanceStatus {
  return record?.status === "absent" || record?.absent === true ? "absent" : "present";
}

export const archivedSubjectName = "Архівний предмет";

export function resolvedLesson(l: Entity, data: Data) {
  const s: Entity = data.subjects.find((s) => s.id === l.subjectId) || {
    id: "",
    name: archivedSubjectName,
    color: "#6a806c",
  };
  const t = data.teachers.find((t) => t.id === (l.teacherId || s.teacherId));
  const type = l.type || s.type || "Заняття";
  const typeLink = Array.isArray(s.typeLinks)
    ? s.typeLinks.find((entry: any) => entry.type === type)
    : undefined;
  const locationMode =
    l.locationMode || (l.room && !/онлайн|online|zoom|meet/i.test(l.room) ? "offline" : "online");
  return {
    ...l,
    subject: s,
    name: s.name,
    teacher: t?.name || "Викладача не вказано",
    locationMode,
    room: locationMode === "online" ? "Онлайн" : l.room,
    accessCode: typeLink?.accessCode || s.accessCode,
    link:
      locationMode === "offline"
        ? ""
        : l.link ||
          typeLink?.url ||
          (Array.isArray(s.timeLinks) && (!s.typeLinks?.length || !l.type)
            ? s.timeLinks.find((entry: { start: string; url: string }) => entry.start === l.start)
                ?.url
            : "") ||
          s.link,
    type,
  };
}

export function resolvedTask(task: Entity, data: Data, lessonsById?: ReadonlyMap<string, Entity>) {
  const lesson = lessonsById
    ? lessonsById.get(task.lessonId)
    : data.lessons.find((l) => l.id === task.lessonId);
  const subject = lesson ? undefined : data.subjects.find((s) => s.id === task.subjectId);
  return {
    ...task,
    lesson,
    resolved: lesson
      ? resolvedLesson(lesson, data)
      : {
          name: subject?.name || "Загальний дедлайн",
          subject: subject || { id: "", color: "#849f87" },
        },
  };
}
