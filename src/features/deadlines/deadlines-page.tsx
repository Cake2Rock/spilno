"use client";
import { ExternalLink, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import { fmt } from "../../shared/format.ts";
import { Button } from "../../shared/ui/primitives.tsx";
import type { DashboardModel } from "../../shell/model";
import { SubjectSelect, type SubjectFilter } from "../../shared/ui/subject-select";
import { deadlineView } from "./deadline-query";
type Props = {
  model: SubjectFilter &
    Pick<
      DashboardModel,
      | "busy"
      | "change"
      | "data"
      | "from"
      | "isAdmin"
      | "period"
      | "setFrom"
      | "setModal"
      | "setPeriod"
      | "setTo"
      | "now"
      | "taskStatus"
      | "tasks"
      | "to"
      | "upcoming"
    >;
};

type Resource = { id: string; title: string; url: string };

function DeadlineResources({ model }: Props) {
  const { busy, change, data, isAdmin, setModal } = model;
  const { deadlineLinks } = data.settings;
  const links: Resource[] = Array.isArray(deadlineLinks) ? deadlineLinks : [];
  if (!isAdmin && !links.length) return null;

  async function removeLink(link: Resource) {
    if (!window.confirm("Прибрати посилання «" + link.title + "» зі сторінки дедлайнів?")) return;
    await change({ action: "deadline-link", operation: "delete", id: link.id });
  }

  return (
    <section className="due-resources" aria-label="Корисні посилання">
      <div className="due-resource-heading">
        <h2>Корисні посилання</h2>
        {isAdmin && (
          <Button onClick={() => setModal({ type: "deadline-link", value: {} })}>
            <Plus size={15} aria-hidden="true" />
            Додати посилання
          </Button>
        )}
      </div>
      {links.map((link) => (
        <div className="due-resource" key={link.id}>
          <a href={link.url} target="_blank" rel="noopener noreferrer">
            {link.title}
            <ExternalLink size={16} aria-hidden="true" />
          </a>
          {isAdmin && (
            <>
              <button
                className="icon-btn"
                aria-label={"Редагувати посилання " + link.title}
                onClick={() => setModal({ type: "deadline-link", value: link })}
              >
                <Pencil size={16} />
              </button>
              <button
                className="icon-btn"
                disabled={busy}
                aria-label={"Прибрати посилання " + link.title}
                onClick={() => removeLink(link)}
              >
                <Trash2 size={16} />
              </button>
            </>
          )}
        </div>
      ))}
    </section>
  );
}

function DeadlineFilters({ model, upcomingCount }: Props & { upcomingCount: number }) {
  const { period, setPeriod, from, setFrom, to, setTo } = model;

  return (
    <div className="due-filters">
      <div className="due-period" role="group" aria-label="За терміном здачі">
        <button aria-pressed={period === "upcoming"} onClick={() => setPeriod("upcoming")}>
          Актуальні <span>{upcomingCount}</span>
        </button>
        <button aria-pressed={period === "past"} onClick={() => setPeriod("past")}>
          Минулі
        </button>
        <button aria-pressed={period === "all"} onClick={() => setPeriod("all")}>
          Усі
        </button>
      </div>
      <SubjectSelect model={model} />
      <div className="due-dates">
        <label>
          <span>Від</span>
          <input
            aria-label="Початок періоду"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <span aria-hidden="true">—</span>
        <label>
          <span>До</span>
          <input
            aria-label="Кінець періоду"
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
      </div>
    </div>
  );
}

type Deadline = Props["model"]["tasks"][number];

function DeadlineRow({ model, task }: Props & { task: Deadline }) {
  const { now, period, setModal, taskStatus } = model;
  const status = taskStatus(task);
  const label =
    status.tone === "amber" || (status.tone === "red" && period === "all") ? status.name : "";
  const date =
    task.dueDate.slice(0, 4) === now.date.slice(0, 4)
      ? fmt(task.dueDate)
      : fmt(task.dueDate, { day: "numeric", month: "short", year: "numeric" });
  const time = task.dueTime || "23:59";

  return (
    <li>
      <button
        className="study-entry deadline-entry"
        aria-haspopup="dialog"
        onClick={() => setModal({ type: "task", task })}
      >
        <time className="due-time" dateTime={task.dueDate + "T" + time}>
          <span>{date}</span>
          <span>до {time}</span>
          {label && (
            <span className="due-status" data-tone={status.tone}>
              {label}
            </span>
          )}
        </time>
        <span className="due-task">
          <strong>{task.title}</strong>
          {task.description && <span className="study-summary">{task.description}</span>}
        </span>
        <span className="due-subject">
          <span aria-hidden="true" style={{ backgroundColor: task.resolved.subject.color }} />
          {task.resolved.name}
        </span>
        <ChevronRight size={17} aria-hidden="true" />
      </button>
    </li>
  );
}

export function DeadlinesPage({ model }: Props) {
  const { visible, filtered, invalidRange, upcomingCount } = deadlineView(model);
  const emptyText = invalidRange
    ? "Кінець періоду не може бути раніше за початок."
    : filtered
      ? "За цими фільтрами дедлайнів немає"
      : "Дедлайнів немає";

  function clearFilters() {
    model.setSubject("");
    model.setJournalLesson("");
    model.setFrom("");
    model.setTo("");
  }

  return (
    <div className="due-page">
      <DeadlineFilters model={model} upcomingCount={upcomingCount} />
      {visible.length ? (
        <ul className="study-list" aria-label="Дедлайни">
          {visible.map((task) => (
            <DeadlineRow key={task.id} task={task} model={model} />
          ))}
        </ul>
      ) : (
        <div className="study-empty">
          <p role="status">{emptyText}</p>
          {filtered && <Button onClick={clearFilters}>Скинути фільтри</Button>}
        </div>
      )}
      <DeadlineResources model={model} />
    </div>
  );
}
