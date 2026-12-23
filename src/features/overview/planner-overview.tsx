import { ChevronLeft, ChevronRight, Clock3, MapPin, TableProperties, Video } from "lucide-react";
import { addDays, resolvedLesson } from "../../domain/index";
import { fmt, minutes } from "../../shared/format";
import type { DashboardModel } from "../../shell/model";
import { dayNames } from "../../shell/navigation";

type Props = { model: DashboardModel };

function NextClass({ model }: Props) {
  const { data, current, focus, now, go, isAdmin, openJournal, setModal } = model;
  const info = focus && resolvedLesson(focus, data);
  const minutesLeft = current ? minutes(current.end) - minutes(now.time) : 0;
  function describeStart() {
    if (!focus) return "";
    if (current) return `Ще ${minutesLeft} хв`;
    if (focus.date === now.date) return `Через ${minutes(focus.start) - minutes(now.time)} хв`;
    return focus.date === addDays(now.date, 1) ? "Завтра" : fmt(focus.date);
  }
  return (
    <section
      className="planner-cover"
      data-journal={isAdmin && !!focus}
      aria-label="Найближче заняття"
    >
      <img src="/campus.svg" alt="" width="360" height="224" />
      <div className="cover-copy">
        {focus && info ? (
          <>
            <div className="cover-label">
              <span>{current ? "Зараз триває" : "Найближча пара"}</span> {describeStart()}
            </div>
            <h2>{info.name}</h2>
            <p>
              {info.type}
              {info.teacher && " · " + info.teacher}
            </p>
            <div className="cover-info">
              <span>
                <Clock3 size={17} /> {focus.start} – {focus.end}
              </span>
              {info.room && (
                <span>
                  {info.locationMode === "offline" ? <MapPin size={17} /> : <Video size={17} />}
                  {info.room}
                </span>
              )}
            </div>
            <div className="cover-actions">
              <button onClick={() => setModal({ type: "lesson", lesson: focus })}>
                Деталі пари
              </button>
              {isAdmin && (
                <button onClick={() => openJournal(focus)}>
                  <TableProperties size={17} />
                  Журнал пари
                </button>
              )}
            </div>
            {current && (
              <div
                className="class-progress"
                aria-hidden="true"
                style={{
                  width: `${100 - (minutesLeft * 100) / (minutes(current.end) - minutes(current.start))}%`,
                }}
              />
            )}
          </>
        ) : (
          <>
            <h2>Вільний час</h2>
            <p>Наступну пару ще не заплановано.</p>
            <div className="cover-actions">
              <button onClick={() => go("schedule")}>До розкладу</button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

type DayProps = Props & { days?: DashboardModel["weekByDay"] };
function DayPlan({ model, days: weekByDay = model.weekByDay }: DayProps) {
  const { data, date, now, setDate, weekDays, current, setModal, go } = model;
  const lessons = weekByDay.get(date) ?? [];
  const sameWeek = weekDays.includes(now.date);
  return (
    <section className="planner-agenda">
      <div className="planner-title">
        <h2>Розклад</h2>
        <button onClick={() => go("schedule")}>Весь розклад</button>
      </div>
      <div className="planner-days" role="group" aria-label="День тижня">
        <button aria-label="Попередній тиждень" onClick={() => setDate(addDays(date, -7))}>
          <ChevronLeft size={18} />
        </button>
        {weekDays.map((day, index) => (
          <button
            key={day}
            aria-label={fmt(day)}
            aria-pressed={date === day}
            aria-current={day === now.date ? "date" : undefined}
            onClick={() => setDate(day)}
          >
            <span>{dayNames[index]}</span>
            <strong>{Number(day.slice(-2))}</strong>
            <i
              className={
                weekByDay.get(day)?.some((l) => l.status !== "cancelled") ? "has-classes" : ""
              }
            />
          </button>
        ))}
        <button aria-label="Наступний тиждень" onClick={() => setDate(addDays(date, 7))}>
          <ChevronRight size={18} />
        </button>
      </div>
      {!sameWeek && (
        <button className="planner-today" onClick={() => setDate(now.date)}>
          {fmt(date)} · До сьогодні
        </button>
      )}
      {lessons.map((lesson) => {
        const info = resolvedLesson(lesson, data);
        return (
          <button
            className="planner-row class-entry"
            key={lesson.id}
            onClick={() => setModal({ type: "lesson", lesson })}
          >
            <span className="entry-time">
              <strong>{lesson.start}</strong>
              <small>{lesson.end}</small>
            </span>
            <span className="entry-label" style={{ borderColor: info.subject.color }}>
              <strong>{info.name}</strong>
              <small>
                {info.type}
                {info.teacher && " · " + info.teacher}
                {model.taskCountByLesson.has(lesson.id) && " · Є завдання"}
              </small>
            </span>
            <span className="entry-room">
              {lesson.status === "cancelled"
                ? "Скасовано"
                : current?.id === lesson.id
                  ? "Триває"
                  : info.room && (
                      <>
                        {info.locationMode === "offline" ? (
                          <MapPin size={15} />
                        ) : (
                          <Video size={15} />
                        )}
                        {info.room}
                      </>
                    )}
            </span>
            <ChevronRight size={16} />
          </button>
        );
      })}
      {!lessons.length && <p className="planner-empty">{fmt(date)} пар немає.</p>}
    </section>
  );
}

function DueDates({ model, limit }: Props & { limit: number }) {
  const { upcoming, setModal, go, now } = model;
  return (
    <section className="planner-due">
      <div className="planner-title">
        <h2>Дедлайни</h2>
        <button onClick={() => go("deadlines")} aria-label="Усі дедлайни">
          Усі
        </button>
      </div>
      {upcoming.slice(0, limit).map((task) => (
        <button
          key={task.id}
          className="planner-row due-entry"
          onClick={() => setModal({ type: "task", task })}
        >
          <time
            dateTime={task.dueDate}
            className={task.dueDate <= addDays(now.date, 1) ? "near" : ""}
          >
            <strong>{Number(task.dueDate.slice(-2))}</strong>
            {fmt(task.dueDate, { month: "short" }).replace(".", "")}
          </time>
          <span className="entry-label">
            <strong>{task.title}</strong>
            <small>{task.resolved.name}</small>
            <small className="due-time">
              {task.dueDate <= addDays(now.date, 1) && model.taskStatus(task).name + " "}до{" "}
              {task.dueTime || "23:59"}
            </small>
          </span>
          <ChevronRight size={16} />
        </button>
      ))}
      {!upcoming.length && <p className="planner-empty">Найближчих дедлайнів немає.</p>}
    </section>
  );
}

export function PlannerOverview({
  model,
  days,
  deadlineLimit = 4,
}: DayProps & { deadlineLimit?: number }) {
  return (
    <div className="planner-columns">
      <div className="planner-day">
        <NextClass model={model} />
        <DayPlan model={model} days={days} />
      </div>
      <DueDates model={model} limit={deadlineLimit} />
    </div>
  );
}
