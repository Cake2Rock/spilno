import { ChevronRight } from "lucide-react";
import type { Entity } from "../../domain/models";
import type { DashboardModel } from "../../shell/model";
import { PlannerOverview } from "./planner-overview";

// The sidebar view has always shown the entire group's day, independent of the timetable filters.
function groupWeek({ data, weekDays }: DashboardModel) {
  const days = new Map<string, Entity[]>(weekDays.map((day) => [day, []]));
  for (const lesson of data.lessons) days.get(lesson.date)?.push(lesson);
  for (const lessons of days.values()) lessons.sort((a, b) => a.start.localeCompare(b.start));
  return days;
}

export function OverviewPage({ model }: { model: DashboardModel }) {
  const { data, go, setModal, todayLessons } = model;
  const subjects = data.subjects.filter((subject) => !subject.archived);
  return (
    <>
      <PlannerOverview model={model} days={groupWeek(model)} deadlineLimit={3} />
      <p className="overview-summary">
        Сьогодні занять за розкладом — {todayLessons.length}. Час за Києвом.
      </p>
      <section className="course-index">
        <div className="planner-title">
          <h2>Предмети ({subjects.length})</h2>
          <button onClick={() => go("subjects")}>Усі предмети</button>
        </div>
        {subjects.slice(0, 3).map((subject) => (
          <button
            className="planner-row course-index-row"
            key={subject.id}
            onClick={() => setModal({ type: "subject", subject })}
          >
            <strong>{subject.name}</strong>
            <span>
              {data.teachers.find((teacher) => teacher.id === subject.teacherId)?.name ||
                "Без викладача"}
            </span>
            <ChevronRight size={16} />
          </button>
        ))}
      </section>
    </>
  );
}
