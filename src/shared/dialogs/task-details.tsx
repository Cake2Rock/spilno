"use client";
import { CalendarDays, Download, ExternalLink, FileText, Flag, Pencil } from "lucide-react";
import type { ReactNode } from "react";
import { Entity, resolvedTask } from "../../domain/index.ts";
import { deadlineFileUrl, fileSize, fmt } from "../format.ts";
import { Badge, Button } from "../ui/primitives.tsx";
import type { DialogContext, DialogDescriptor } from "./types";
export function buildTaskDetails(
  context: Pick<DialogContext, "d" | "edit" | "isAdmin" | "m" | "setModal" | "taskStatus">,
): DialogDescriptor {
  const { d, edit, isAdmin, m, setModal, taskStatus } = context;
  let title = "";
  let content: ReactNode = null;
  const selected = m.task;
  if (!selected) return { title: "Дані не знайдено", content: null };

  const t = d.tasks.find((t: Entity) => t.id === selected.id) || selected,
    { lesson: l, resolved: r } = resolvedTask(t, d),
    status = taskStatus(t);
  title = t.title;
  content = (
    <>
      <div className="detail-badges">
        <Badge tone={status.tone}>{status.name}</Badge>
        <span>{r?.name}</span>
      </div>
      {t.dueDate && (
        <div className="deadline-callout">
          <Flag size={22} />
          <div>
            <small>Здати до</small>
            <strong>
              {fmt(t.dueDate)} · {t.dueTime || "23:59"}
            </strong>
          </div>
        </div>
      )}
      <div className="detail-section">
        <h3>Що потрібно зробити</h3>
        <p>{t.description || "Опис ще не додано."}</p>
      </div>
      {t.comment && (
        <div className="detail-section">
          <h3>Коментар</h3>
          <p>{t.comment}</p>
        </div>
      )}
      {t.materialUrl && (
        <a className="detail-link" href={t.materialUrl} target="_blank" rel="noopener noreferrer">
          <FileText size={17} />
          Матеріали завдання
          <ExternalLink size={15} />
        </a>
      )}
      {t.attachments?.length > 0 && (
        <div className="detail-section">
          <h3>Файли</h3>
          {t.attachments.map((file: any) => (
            <a className="detail-link" key={file.id} href={deadlineFileUrl(t.id, file.id)} download>
              <Download size={17} />
              <span>
                {file.name} · {fileSize(file.size)}
              </span>
            </a>
          ))}
        </div>
      )}
      {t.classroomSource && (
        <div className="detail-section">
          <h3>Google Classroom</h3>
          <p className="muted">
            Імпортовано з Classroom. Зміни викладача оновлюються під час синхронізації.
          </p>
          {(t.classroomSource.links || []).map((link: any, index: number) => (
            <a
              className="detail-link"
              key={index}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              <FileText size={17} />
              {link.title}
              <ExternalLink size={15} />
            </a>
          ))}
        </div>
      )}
      <div className="modal-actions">
        {l && (
          <Button onClick={() => setModal({ type: "lesson", lesson: l })}>
            <CalendarDays size={15} />
            До заняття
          </Button>
        )}
        {isAdmin && (
          <Button primary onClick={() => edit("tasks", t)}>
            <Pencil size={15} />
            Редагувати
          </Button>
        )}
      </div>
    </>
  );

  return { title, content };
}
