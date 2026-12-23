import { addDays, type KyivTime } from "../../domain/calendar.ts";
import { resolvedTask } from "../../domain/lessons.ts";
import type { Data, Entity } from "../../domain/models.ts";
import { fmt } from "../../shared/format.ts";

export type Period = "upcoming" | "past" | "all";
type Filters = { period: Period; subject?: string; from?: string; to?: string };
type Task = Entity & ReturnType<typeof resolvedTask>;
const dueAt = (task: Entity) => task.dueDate + (task.dueTime || "23:59");
const isPast = (task: Entity, now: KyivTime) => dueAt(task) < now.date + now.time;

function inRange(task: Task, { subject, from, to }: Filters) {
  if (!task.dueDate || (subject && task.resolved.subject.id !== subject)) return false;
  if (from && task.dueDate < from) return false;
  if (to && task.dueDate > to) return false;
  return true;
}

export function filterDeadlines(tasks: Task[], now: KyivTime, filters: Filters) {
  const { period } = filters;
  return tasks
    .filter((task) => {
      if (!inRange(task, filters)) return false;
      return period === "all" || isPast(task, now) === (period === "past");
    })
    .sort((a, b) => dueAt(a).localeCompare(dueAt(b)));
}

export function deadlineView(model: Filters & { tasks: Task[]; upcoming: Task[]; now: KyivTime }) {
  const { period, subject, from, to, tasks, upcoming, now } = model;
  const filtered = Boolean(subject || from || to);
  const invalidRange = Boolean(from && to && from > to);
  const current = filtered ? upcoming.filter((task) => inRange(task, model)) : upcoming;
  const visible = period === "upcoming" ? current : filterDeadlines(tasks, now, model);
  return { visible, filtered, invalidRange, upcomingCount: current.length };
}

function deadlineStatus(task: Entity, now: KyivTime) {
  if (!task.dueDate) return { name: "Без дедлайну", tone: "neutral" };
  if (isPast(task, now)) return { name: "Термін минув", tone: "red" };
  if (task.dueDate === now.date) return { name: "Сьогодні", tone: "amber" };
  if (task.dueDate === addDays(now.date, 1)) return { name: "Завтра", tone: "amber" };
  return { name: fmt(task.dueDate, { day: "numeric", month: "short" }), tone: "neutral" };
}

export function selectDeadlines(data: Data, now: KyivTime) {
  const lessonsById = new Map(data.lessons.map((lesson) => [lesson.id, lesson]));
  const taskCountByLesson = new Map<string, number>();
  const tasks: Task[] = [];
  for (const task of data.tasks) {
    if (task.classroomSource?.hidden) continue;
    const entry = resolvedTask(task, data, lessonsById);
    tasks.push(entry);
    if (entry.lesson) {
      const id = entry.lesson.id;
      taskCountByLesson.set(id, (taskCountByLesson.get(id) ?? 0) + 1);
    }
  }
  const upcoming = filterDeadlines(tasks, now, { period: "upcoming" });
  return {
    tasks,
    upcoming,
    taskCountByLesson,
    taskStatus: (task: Entity) => deadlineStatus(task, now),
  };
}
