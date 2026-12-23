"use client";
import { Pencil, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { indexAbsences } from "../../domain/attendance.ts";
import { birthdayLabel } from "../../domain/index.ts";
import { fmt, fullName } from "../../shared/format.ts";
import { Button } from "../../shared/ui/primitives.tsx";
import type { DashboardModel } from "../../shell/model";
type Props = {
  model: Pick<DashboardModel, "birthdayStudents" | "data" | "edit">;
};
export function StudentsPage({ model }: Props) {
  const { birthdayStudents, data, edit } = model;
  const [query, setQuery] = useState("");
  const absences = useMemo(() => indexAbsences(data.attendance), [data.attendance]);
  const search = query.toLowerCase();
  const students = data.students
    .filter((s) => fullName(s).toLowerCase().includes(search))
    .sort((a, b) => Number(a.order) - Number(b.order));
  return (
    <>
      <div className="roster-tools">
        <div className="roster-search">
          <Search size={17} />
          <input
            type="search"
            aria-label="Пошук за ПІБ"
            placeholder="Пошук за ПІБ"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <span className="muted">У групі — {data.students.filter((s) => !s.left).length}</span>
      </div>
      <div className="table-scroll record-list">
        <table className="records-table roster" aria-label="Студенти групи">
          <thead>
            <tr>
              <th>№</th>
              <th>ПІБ студента</th>
              <th>День народження</th>
              <th>У групі з</th>
              <th>Статус</th>
              <th>Пропуски</th>
              <th aria-label="Дії" />
            </tr>
          </thead>
          <tbody>
            {students.map((s) => (
              <tr key={s.id}>
                <td>{s.order}</td>
                <td>
                  <details className="roster-student">
                    <summary title="Ідентифікатор студента">
                      <strong>{fullName(s)}</strong>
                      {s.isMonitor && <span className="roster-role">Староста</span>}
                    </summary>
                    <small className="record-id">
                      ID · <span>{s.id}</span>
                    </small>
                  </details>
                </td>
                <td data-label="День народження">
                  <span className="student-birthday">
                    {birthdayLabel(s.birthday)}
                    {birthdayStudents.some((person) => person.id === s.id) && (
                      <span className="roster-role">Сьогодні</span>
                    )}
                  </span>
                </td>
                <td data-label="У групі з">
                  {fmt(s.joined, {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </td>
                <td data-label="Статус">{s.left ? "Архів" : "Навчається"}</td>
                <td data-label="Пропуски">{absences.get(s.id)?.size ?? 0}</td>
                <td>
                  <button
                    className="icon-btn"
                    aria-label={`Редагувати студента ${fullName(s)}`}
                    onClick={() => edit("students", s)}
                  >
                    <Pencil size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data.students.length && (
          <div className="empty-roster">
            <p>Студентів ще не додано.</p>
            <Button primary onClick={() => edit("students")}>
              Додати студента
            </Button>
          </div>
        )}
        {!!data.students.length && !students.length && (
          <p className="empty-roster" role="status">
            За цим запитом студентів не знайдено.
          </p>
        )}
      </div>
    </>
  );
}
