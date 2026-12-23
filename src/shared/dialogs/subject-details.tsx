"use client";
import { ExternalLink, LockKeyhole, Pencil, Video } from "lucide-react";
import type { ReactNode } from "react";
import { Entity } from "../../domain/index.ts";
import type { TypeLink } from "../forms/types.ts";
import { Badge, Button } from "../ui/primitives.tsx";
import type { DialogContext, DialogDescriptor } from "./types";
export function buildSubjectDetails(
  context: Pick<DialogContext, "d" | "edit" | "isAdmin" | "m">,
): DialogDescriptor {
  const { d, edit, isAdmin, m } = context;
  let title = "";
  let content: ReactNode = null;
  const selected = m.subject;
  if (!selected) return { title: "Дані не знайдено", content: null };

  const s = d.subjects.find((s: Entity) => s.id === selected.id) || selected;
  title = s.name;
  content = (
    <>
      <div className="detail-badges">
        <Badge>{s.type}</Badge>
      </div>
      <div className="detail-section">
        <h3>Викладач</h3>
        <p>{d.teachers.find((t: Entity) => t.id === s.teacherId)?.name || "Не вказано"}</p>
      </div>
      {s.description && (
        <div className="detail-section">
          <h3>Про предмет</h3>
          <p>{s.description}</p>
        </div>
      )}
      {s.instruction && (
        <div className="detail-section">
          <h3>Постійні завдання</h3>
          <p>{s.instruction}</p>
        </div>
      )}
      {[
        ["link", "Посилання на заняття"],
        ["classroom", "Платформа курсу"],
        ["materials", "Навчальні матеріали"],
      ]
        .filter(([key]) => s[key])
        .map(([key, label]) => (
          <a
            key={key}
            className="detail-link"
            href={s[key]}
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink size={16} />
            {label}
          </a>
        ))}
      {s.typeLinks?.map((entry: TypeLink) => (
        <a
          key={entry.type}
          className="detail-link"
          href={entry.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Video size={16} />
          {entry.type}
          {entry.accessCode && " · Код: " + entry.accessCode}
        </a>
      ))}
      {Array.isArray(s.timeLinks) &&
        s.timeLinks.map((entry: { start: string; url: string }) => (
          <a
            key={entry.start}
            className="detail-link"
            href={entry.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Video size={16} />
            Пара на {entry.start}
          </a>
        ))}
      {s.accessCode && (
        <div className="meeting-code">
          <LockKeyhole size={16} />
          <span>Код конференції</span>
          <strong>{s.accessCode}</strong>
        </div>
      )}
      {isAdmin && (
        <div className="modal-actions">
          <Button primary onClick={() => edit("subjects", s)}>
            <Pencil size={15} />
            Редагувати предмет
          </Button>
        </div>
      )}
    </>
  );

  return { title, content };
}
