import type { CSSProperties } from "react";
import { FileText } from "lucide-react";
import { resolvedLesson, type Entity } from "../../domain/index";
import type { DashboardModel } from "../../shell/model";

type Props = {
  lesson: Entity;
  model: Pick<
    DashboardModel,
    "current" | "data" | "taskCountByLesson" | "isAdmin" | "setModal" | "openJournal"
  >;
};

export function LessonCard({ lesson, model }: Props) {
  const { data, taskCountByLesson, current, isAdmin, setModal, openJournal } = model;
  const info = resolvedLesson(lesson, data);
  const count = taskCountByLesson.get(lesson.id) ?? 0;
  const cancelled = lesson.status === "cancelled";
  const live = lesson.id === current?.id;
  return (
    <div className="schedule-lesson" style={{ "--subject": info.subject.color } as CSSProperties}>
      <button className="schedule-details" onClick={() => setModal({ type: "lesson", lesson })}>
        <span className="schedule-subject">
          <strong>{cancelled ? <s>{info.name}</s> : info.name}</strong>
          <span>{info.type}</span>
          {cancelled && <span className="schedule-cancelled">Скасовано</span>}
          {live && <span className="schedule-live">Зараз</span>}
        </span>
        <span>{info.teacher}</span>
        <span className="schedule-place">
          {info.room || "Місце не вказано"}
          {count > 0 && (
            <span aria-label={`Завдань: ${count}`} title={`Завдань: ${count}`}>
              <FileText size={14} aria-hidden />
              {count}
            </span>
          )}
        </span>
      </button>
      {isAdmin && (
        <button
          className="schedule-journal"
          aria-label={`Журнал пари: ${info.name}, ${lesson.start}`}
          onClick={() => openJournal(lesson)}
        >
          Журнал пари
        </button>
      )}
    </div>
  );
}
