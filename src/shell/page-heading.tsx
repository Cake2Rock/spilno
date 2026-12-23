import { Plus } from "lucide-react";
import type { Kind } from "../domain/models";
import { fmt } from "../shared/format";
import { Button } from "../shared/ui/primitives";
import { pageTitle } from "./navigation";
import type { DashboardModel } from "./model";

const creationTargets: Partial<Record<string, Kind>> = {
  schedule: "lessons",
  deadlines: "tasks",
  subjects: "subjects",
  students: "students",
  teachers: "teachers",
  slots: "slots",
  semesters: "semesters",
};

export function PageHeading({ model, planner }: { model: DashboardModel; planner: boolean }) {
  const {
    page,
    data,
    now,
    active,
    week,
    semester,
    selectedSemester,
    setSemester,
    setJournalLesson,
    isAdmin,
    edit,
    subject,
  } = model;
  const kind = creationTargets[page];
  const today = fmt(now.date, { weekday: "long", day: "numeric", month: "long" });
  const title = page === "overview" ? today : pageTitle(page);
  return (
    <div className="page-heading">
      <div className="heading-title">
        <h1>{title}</h1>
        {page === "overview" &&
          selectedSemester &&
          now.date >= selectedSemester.start &&
          now.date <= selectedSemester.end && (
            <span className="planner-week">
              {week}-й тиждень{!planner && (week % 2 === 0 ? " · Парний" : " · Непарний")}
            </span>
          )}
      </div>
      <div className="heading-actions">
        {["overview", "schedule", "attendance"].includes(page) && (
          <select
            className="semester-select"
            aria-label="Семестр"
            value={semester || active?.id || ""}
            onChange={(e) => {
              setSemester(e.target.value);
              setJournalLesson("");
            }}
          >
            {data.semesters.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
            <option value="all">Уся історія</option>
          </select>
        )}
        {isAdmin && kind && (
          <Button
            primary
            aria-label={kind === "lessons" ? "Додати пару" : "Додати"}
            onClick={() => edit(kind, kind === "tasks" ? { subjectId: subject } : {})}
          >
            <Plus size={16} />
            <span>
              Додати{kind === "lessons" && <span className="add-lesson-suffix"> пару</span>}
            </span>
          </Button>
        )}
      </div>
    </div>
  );
}
