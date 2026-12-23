"use client";
import { Download, Pencil } from "lucide-react";
import type { DashboardModel } from "../../shell/model";
type Props = { model: Pick<DashboardModel, "data" | "edit"> };
export function TeachersPage({ model }: Props) {
  const { data, edit } = model;
  return (
    <div className="teacher-directory">
      {data.teachers.map((teacher) => (
        <article key={teacher.id} className="teacher-row">
          <div>
            <h2>{teacher.name}</h2>
            {teacher.note && <p>{teacher.note}</p>}
            {teacher.email && <a href={"mailto:" + teacher.email}>{teacher.email}</a>}
          </div>
          <ul>
            {data.subjects
              .filter((subject) => subject.teacherId === teacher.id)
              .map((subject) => (
                <li key={subject.id}>{subject.name}</li>
              ))}
          </ul>
          <a
            className="teacher-export"
            href={"/api/export?teacher=" + teacher.id}
            aria-label={`Журнал викладача ${teacher.name}`}
          >
            <Download size={16} />
            Журнал
          </a>
          <button
            className="icon-btn"
            aria-label={`Редагувати викладача ${teacher.name}`}
            onClick={() => edit("teachers", teacher)}
          >
            <Pencil size={16} />
          </button>
        </article>
      ))}
      {!data.teachers.length && <p className="muted">Викладачів ще не додано.</p>}
    </div>
  );
}
