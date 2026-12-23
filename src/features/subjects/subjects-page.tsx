"use client";
import { useMemo, useState } from "react";
import { ChevronRight, Pencil, Search } from "lucide-react";
import type { Data } from "../../domain/models.ts";
import { searchText } from "../../shared/dialogs/search-index.ts";
import { Button } from "../../shared/ui/primitives.tsx";
import type { DashboardModel } from "../../shell/model";

type Props = {
  model: Pick<DashboardModel, "data" | "edit" | "isAdmin" | "setModal">;
};

function subjectDirectory(data: Data, includeArchived: boolean) {
  const teachers = new Map(data.teachers.map((teacher) => [teacher.id, teacher.name]));
  const totals = new Map<string, number>();
  for (const { subjectId } of data.lessons) {
    totals.set(subjectId, (totals.get(subjectId) ?? 0) + 1);
  }

  return data.subjects
    .filter((subject) => includeArchived || !subject.archived)
    .map((subject) => ({
      subject,
      teacher: teachers.get(subject.teacherId) || "",
      lessons: totals.get(subject.id) ?? 0,
    }));
}

export function SubjectsPage({ model }: Props) {
  const { data, edit, isAdmin, setModal } = model;
  const [query, setQuery] = useState("");
  const directory = useMemo(() => subjectDirectory(data, isAdmin), [data, isAdmin]);
  const search = searchText(query);
  const visible = directory.filter(({ subject, teacher }) =>
    searchText(subject.name + " " + teacher).includes(search),
  );

  return (
    <section className="catalog" aria-label="Перелік предметів">
      <div className="catalog-toolbar">
        <label className="catalog-search">
          <Search size={17} aria-hidden="true" />
          <input
            type="search"
            aria-label="Пошук за предметом або викладачем"
            placeholder="Предмет або викладач"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <span role="status">
          {search ? "Знайдено" : "Активних предметів"}{" "}
          <strong>
            {search ? visible.length : directory.filter(({ subject }) => !subject.archived).length}
          </strong>
        </span>
      </div>
      {visible.length ? (
        <>
          <div className="catalog-head" aria-hidden="true">
            <span>Предмет</span>
            <span>Викладач</span>
            <span>Тип заняття</span>
            <span>Занять</span>
          </div>
          <ul className="study-list">
            {visible.map(({ subject, teacher, lessons }) => (
              <li key={subject.id} className="catalog-row">
                <button
                  className="study-entry catalog-entry"
                  onClick={() => setModal({ type: "subject", subject })}
                  aria-haspopup="dialog"
                >
                  <span className="catalog-name" style={{ borderColor: subject.color }}>
                    <strong>{subject.name}</strong>
                    {subject.description && (
                      <span className="study-summary">{subject.description}</span>
                    )}
                  </span>
                  <span className="catalog-teacher">{teacher || "Викладача не вказано"}</span>
                  <span className="catalog-kind">
                    {subject.archived ? "Архів" : subject.type || "—"}
                  </span>
                  <span className="catalog-count">
                    <span>Занять </span>
                    {lessons}
                  </span>
                  {!isAdmin && (
                    <ChevronRight className="catalog-chevron" size={17} aria-hidden="true" />
                  )}
                </button>
                {isAdmin && (
                  <button
                    className="icon-btn"
                    aria-label={"Редагувати " + subject.name}
                    onClick={() => edit("subjects", subject)}
                  >
                    <Pencil size={16} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="study-empty">
          <p>{search ? "Предметів не знайдено" : "Предметів поки немає"}</p>
          {search ? (
            <Button onClick={() => setQuery("")}>Очистити пошук</Button>
          ) : (
            isAdmin && (
              <Button primary onClick={() => edit("subjects")}>
                Додати предмет
              </Button>
            )
          )}
        </div>
      )}
    </section>
  );
}
