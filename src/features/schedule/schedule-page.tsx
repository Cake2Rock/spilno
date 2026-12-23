"use client";
import { useMemo } from "react";
import { buildWeekGrid } from "./schedule-query";
import { Plus } from "lucide-react";
import { fmt } from "../../shared/format.ts";
import { Button, Empty } from "../../shared/ui/primitives.tsx";
import type { DashboardModel } from "../../shell/model";
import { dayNames } from "../../shell/navigation.ts";
import { SubjectSelect, type SubjectFilter } from "../../shared/ui/subject-select";
import { LessonCard } from "./lesson-card";
import { DateNavigation } from "./date-navigation";
type Props = {
  model: SubjectFilter &
    Pick<
      DashboardModel,
      | "data"
      | "date"
      | "current"
      | "setModal"
      | "taskCountByLesson"
      | "edit"
      | "isAdmin"
      | "openJournal"
      | "weekByDay"
      | "now"
      | "setDate"
      | "setView"
      | "view"
      | "weekDays"
      | "weekLessons"
    >;
};

function DayButton({ model, index }: Props & { index: number }) {
  const { weekDays, weekByDay, date, now, setDate, view, setView } = model;
  const day = weekDays[index];
  const count = weekByDay.get(day)?.length ?? 0;
  const label = fmt(day, { weekday: "long", day: "numeric", month: "long" });
  return (
    <button
      className="schedule-day"
      aria-label={`Показати заняття: ${label}. Занять: ${count}`}
      aria-current={day === now.date ? "date" : undefined}
      aria-pressed={view === "day" ? day === date : undefined}
      onClick={() => {
        setDate(day);
        setView("day");
      }}
    >
      <span>{dayNames[index]}</span>
      <strong>{Number(day.slice(-2))}</strong>
      {view === "day" && <span className="schedule-count">{count}</span>}
    </button>
  );
}

function TimeRange({ start, end }: { start: string; end: string }) {
  return (
    <div className="schedule-time">
      <time dateTime={start}>{start}</time>
      <time dateTime={end}>{end}</time>
    </div>
  );
}

function WeekTable({ model }: Props) {
  const { data, weekDays, weekLessons, now } = model;
  const rows = useMemo(() => buildWeekGrid(data.slots, weekLessons), [data.slots, weekLessons]);
  return (
    <>
      <div
        className="schedule-scroll"
        role="region"
        aria-label="Тижневий розклад із понеділка до неділі"
        tabIndex={0}
      >
        <table className="schedule-table">
          <thead>
            <tr>
              <th scope="col">Час</th>
              {weekDays.map((day, index) => (
                <th key={day} scope="col">
                  <DayButton model={model} index={index} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ start, end, days }) => (
              <tr key={start + "|" + end}>
                <th scope="row">
                  <TimeRange start={start} end={end} />
                </th>
                {weekDays.map((day) => (
                  <td key={day} className={day === now.date ? "schedule-current" : undefined}>
                    {days.get(day)?.map((lesson) => (
                      <LessonCard key={lesson.id} model={model} lesson={lesson} />
                    ))}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="schedule-summary">Занять за тиждень: {weekLessons.length}</p>
    </>
  );
}

function DayAgenda({ model }: Props) {
  const { weekDays, weekByDay, date, edit, isAdmin } = model;
  const lessons = weekByDay.get(date) ?? [];
  return (
    <>
      <div className="schedule-strip" role="group" aria-label="Дні навчального тижня">
        {weekDays.map((day, index) => (
          <DayButton key={day} model={model} index={index} />
        ))}
      </div>
      {lessons.map((lesson) => (
        <div className="schedule-row" key={lesson.id}>
          <TimeRange start={lesson.start} end={lesson.end} />
          <LessonCard model={model} lesson={lesson} />
        </div>
      ))}
      {!lessons.length && (
        <Empty
          title="На цей день занять немає"
          action={
            isAdmin && (
              <Button onClick={() => edit("lessons", { date })}>
                <Plus size={16} aria-hidden />
                Додати пару
              </Button>
            )
          }
        />
      )}
    </>
  );
}

export function SchedulePage({ model }: Props) {
  const { view, setView } = model;
  return (
    <section className="schedule-panel">
      <div className="schedule-controls">
        <DateNavigation model={model} />
        <div className="schedule-tools">
          <SubjectSelect model={model} />
          <div className="schedule-view" role="group" aria-label="Вигляд розкладу">
            <button aria-pressed={view === "day"} onClick={() => setView("day")}>
              День
            </button>
            <button aria-pressed={view === "week"} onClick={() => setView("week")}>
              Тиждень
            </button>
          </div>
        </div>
      </div>
      {view === "week" ? <WeekTable model={model} /> : <DayAgenda model={model} />}
    </section>
  );
}
