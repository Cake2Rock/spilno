import { addDays, monday, weekNumber, type KyivTime } from "../../domain/calendar.ts";
import type { Data, Entity } from "../../domain/models.ts";

type ScheduleSelection = { date: string; semester: string; subject: string };

function appendLesson(days: Map<string, Entity[]>, lesson: Entity) {
  const list = days.get(lesson.date);
  if (list) list.push(lesson);
  else days.set(lesson.date, [lesson]);
}

type WeekRow = { start: string; end: string; days: Map<string, Entity[]> };

export function buildWeekGrid(slots: Data["slots"], lessons: Entity[]) {
  const rows = new Map<string, WeekRow>();
  function rowFor({ start, end }: Entity) {
    const key = start + "|" + end;
    let row = rows.get(key);
    if (!row) {
      row = { start, end, days: new Map() };
      rows.set(key, row);
    }
    return row;
  }
  slots.forEach(rowFor);
  for (const lesson of lessons) appendLesson(rowFor(lesson).days, lesson);
  return [...rows.values()].sort(
    (a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end),
  );
}

export function selectSchedule(data: Data, now: KyivTime, selection: ScheduleSelection) {
  const active = data.semesters.find((semester) => semester.active) ?? data.semesters[0];
  const selectedSemester =
    selection.semester === "all"
      ? null
      : (data.semesters.find((semester) => semester.id === selection.semester) ?? active);
  const chronological = [...data.lessons].sort((a, b) =>
    (a.date + a.start).localeCompare(b.date + b.start),
  );
  const lessons = chronological.filter(
    (lesson) =>
      (!selectedSemester || lesson.semesterId === selectedSemester.id) &&
      (!selection.subject || lesson.subjectId === selection.subject),
  );
  const start = monday(selection.date);
  const weekDays = Array.from({ length: 7 }, (_, offset) => addDays(start, offset));
  const weekLessons = lessons.filter(
    (lesson) => lesson.date >= start && lesson.date <= weekDays[6],
  );
  const weekByDay = new Map<string, Entity[]>();
  for (const lesson of weekLessons) appendLesson(weekByDay, lesson);
  const week = selectedSemester ? weekNumber(now.date, selectedSemester.start) : 1;

  // The live class follows the Kyiv clock even when browsing an archived semester.
  const scheduled = chronological.filter((lesson) => lesson.status !== "cancelled");
  const todayLessons = scheduled.filter((lesson) => lesson.date === now.date);
  const current = todayLessons.find((lesson) => lesson.start <= now.time && lesson.end > now.time);
  const next = scheduled.find((lesson) => lesson.date + lesson.start > now.date + now.time);
  return {
    active,
    selectedSemester,
    week,
    weekDays,
    weekLessons,
    weekByDay,
    lessons,
    todayLessons,
    current,
    next,
    focus: current ?? next,
  };
}
