"use client";
import { Download, Pencil } from "lucide-react";
import { fmt } from "../../shared/format.ts";
import type { DashboardModel } from "../../shell/model";
type Props = { model: Pick<DashboardModel, "data" | "edit"> };
export function SemestersPage({ model }: Props) {
  const { data, edit } = model;
  return (
    <div className="settings-list">
      {data.semesters.map((s) => (
        <article className="setting-entry semester-row" key={s.id}>
          <div>
            <h2>{s.name}</h2>
            <p>
              {fmt(s.start, {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}{" "}
              —{" "}
              {fmt(s.end, {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </p>
            <p>
              {s.active ? "Поточний" : "Архів"} · Занять за семестр —{" "}
              {data.lessons.filter((l) => l.semesterId === s.id).length}
            </p>
          </div>
          <a className="btn" href={"/api/export?semester=" + s.id}>
            <Download size={15} />
            Журнал семестру
          </a>
          <button
            className="icon-btn"
            aria-label={`Редагувати семестр ${s.name}`}
            onClick={() => edit("semesters", s)}
          >
            <Pencil size={16} />
          </button>
        </article>
      ))}
    </div>
  );
}
