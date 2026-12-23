"use client";
import {
  BookOpen,
  Copy,
  ExternalLink,
  FileText,
  Pencil,
  Plus,
  TableProperties,
  Video,
} from "lucide-react";
import type { ReactNode } from "react";
import { Entity, addDays, resolvedLesson } from "../../domain/index.ts";
import { fmt } from "../format.ts";
import { Badge, Button } from "../ui/primitives.tsx";
import type { DialogContext, DialogDescriptor } from "./types";
export function buildLessonDetails(
  context: Pick<DialogContext, "d" | "edit" | "isAdmin" | "journal" | "m" | "setModal" | "tasks">,
): DialogDescriptor {
  const { d, edit, isAdmin, journal, m, setModal, tasks } = context;
  let title = "";
  let content: ReactNode = null;
  const selected = m.lesson;
  if (!selected) return { title: "Дані не знайдено", content: null };

  const l = d.lessons.find((l: Entity) => l.id === selected.id) || selected,
    r = resolvedLesson(l, d);
  title = r.name;
  content = (
    <>
      <div className="detail-badges">
        <Badge tone="green">{r.type}</Badge>
        {l.status === "cancelled" && <Badge tone="red">Скасовано</Badge>}
        <span>{fmt(l.date, { weekday: "long", day: "numeric", month: "long" })}</span>
      </div>
      <dl className="lesson-detail-meta">
        <dt>Час заняття</dt>
        <dd>
          {l.start} – {l.end}
        </dd>
        <dt>Викладач</dt>
        <dd>{r.teacher || "Не вказано"}</dd>
        <dt>Місце</dt>
        <dd>{r.room || "Не вказано"}</dd>
        {r.accessCode && (
          <>
            <dt>Код конференції</dt>
            <dd>{r.accessCode}</dd>
          </>
        )}
      </dl>
      {r.link && l.status !== "cancelled" && (
        <a
          className="btn primary full-width"
          href={r.link}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Video size={17} />
          Приєднатися до пари
        </a>
      )}
      {l.comment && (
        <div className="detail-section">
          <h3>Коментар до пари</h3>
          <p>{l.comment}</p>
        </div>
      )}
      <div className="detail-section">
        <h3>Матеріали предмета</h3>
        <p>
          {r.subject.instruction || r.subject.description || "Постійні матеріали ще не додано."}
        </p>
        {r.subject.classroom && (
          <a
            className="detail-link"
            href={r.subject.classroom}
            target="_blank"
            rel="noopener noreferrer"
          >
            <BookOpen size={16} />
            Відкрити платформу курсу
            <ExternalLink size={14} />
          </a>
        )}
        {r.subject.materials && (
          <a
            className="detail-link"
            href={r.subject.materials}
            target="_blank"
            rel="noopener noreferrer"
          >
            <FileText size={16} />
            Навчальні матеріали
            <ExternalLink size={14} />
          </a>
        )}
      </div>
      <div className="detail-section">
        <div className="section-heading">
          <h3>Завдання до пари</h3>
          {isAdmin && (
            <button className="text-btn" onClick={() => edit("tasks", { lessonId: l.id })}>
              <Plus size={14} />
              Додати
            </button>
          )}
        </div>
        {tasks
          .filter((t: Entity) => t.lessonId === l.id)
          .map((t: Entity) => (
            <button
              className="detail-task"
              key={t.id}
              onClick={() => setModal({ type: "task", task: t })}
            >
              <FileText size={18} />
              <span>
                <strong>{t.title}</strong>
                <small>
                  {t.dueDate ? fmt(t.dueDate) + " · " + (t.dueTime || "23:59") : "Без дедлайну"}
                </small>
              </span>
            </button>
          ))}
        {!tasks.some((t: Entity) => t.lessonId === l.id) && (
          <p className="muted">Індивідуальних завдань поки немає.</p>
        )}
      </div>
      <div className="modal-actions">
        {isAdmin && (
          <Button onClick={() => journal(l)}>
            <TableProperties size={16} />
            Журнал пари
          </Button>
        )}
        {isAdmin && (
          <>
            <Button onClick={() => edit("lessons", l)}>
              <Pencil size={15} />
              Редагувати
            </Button>
            <Button
              title="Створити копію з вибором дати"
              onClick={() =>
                edit("lessons", {
                  ...l,
                  id: undefined,
                  seriesId: "",
                  date: addDays(l.date, 7),
                })
              }
            >
              <Copy size={15} />
            </Button>
          </>
        )}
      </div>
    </>
  );

  return { title, content };
}
