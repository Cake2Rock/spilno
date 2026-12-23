import { kyivNow, type Entity } from "../../../domain/index.ts";
import type { CourseWork } from "./types.ts";

export function classroomDue(work: CourseWork) {
  const d = work.dueDate,
    t = work.dueTime;
  if (!d?.year || !d.month || !d.day || !t) return null;
  const due = new Date(
    Date.UTC(d.year, d.month - 1, d.day, t.hours || 0, t.minutes || 0, t.seconds || 0),
  );
  if (!Number.isFinite(due.getTime())) return null;
  const local = kyivNow(due);
  return { dueDate: local.date, dueTime: local.time };
}
export function sourceTask(
  work: CourseWork,
  subjectId: string,
  accountKey: string,
  id: string,
  previous?: Entity,
) {
  const due = classroomDue(work);
  // Individually assigned work must not be published to the whole group.
  if (work.state !== "PUBLISHED" || work.assigneeMode === "INDIVIDUAL_STUDENTS" || !due)
    return null;
  const links = (work.materials || [])
    .flatMap((m) => {
      const v = m.link || m.driveFile?.driveFile || m.youtubeVideo || m.form;
      const url = v?.url || v?.alternateLink || v?.formUrl;
      return typeof url === "string" && url.startsWith("https://")
        ? [{ title: String(v?.title || "Матеріал").slice(0, 120), url: url.slice(0, 2048) }]
        : [];
    })
    .slice(0, 20);
  return {
    ...previous,
    id,
    title: String(work.title || "Завдання Classroom").slice(0, 250),
    description: String(work.description || "").slice(0, 6000),
    subjectId,
    lessonId: "",
    ...due,
    materialUrl:
      typeof work.alternateLink === "string" &&
      work.alternateLink.startsWith("https://classroom.google.com/")
        ? work.alternateLink
        : "",
    classroomSource: {
      account: accountKey,
      courseId: work.courseId,
      workId: work.id,
      updateTime: work.updateTime || "",
      hidden: false,
      links,
    },
  };
}

export function publicDeadlines(tasks: Entity[]) {
  return tasks
    .filter((task) => task.classroomSource && !task.classroomSource.hidden)
    .map(({ id, title, description, dueDate, dueTime, subjectId, materialUrl }) => ({
      id,
      title,
      description,
      dueDate,
      dueTime,
      timezone: "Europe/Kyiv",
      subjectId,
      url: materialUrl,
    }));
}
