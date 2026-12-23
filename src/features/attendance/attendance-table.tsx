"use client";
import { Users } from "lucide-react";
import { useMemo } from "react";
import { indexAbsences } from "../../domain/attendance.ts";
import {
  type Data,
  eligible,
  type Entity,
  resolvedLesson,
  type AttendanceStatus,
} from "../../domain/index.ts";
import { fmt, fullName } from "../../shared/format.ts";
import { Empty } from "../../shared/ui/primitives.tsx";

export function AttendanceTable({
  data,
  lessons,
  isAdmin,
  busy,
  toggle,
  openLesson,
  selectedLesson,
}: {
  data: Data;
  lessons: Entity[];
  isAdmin: boolean;
  busy: boolean;
  toggle: (l: Entity, s: Entity, a: AttendanceStatus) => void;
  openLesson: (l: Entity) => void;
  selectedLesson: string;
}) {
  const students = useMemo(
    () =>
      data.students
        .filter((s) => (!lessons.length ? !s.left : lessons.some((l) => eligible(s, l))))
        .sort((a, b) => Number(a.order) - Number(b.order)),
    [data.students, lessons],
  );
  const absences = useMemo(
    () => indexAbsences(data.attendance, lessons),
    [data.attendance, lessons],
  );
  const selected = lessons.find((l) => l.id === selectedLesson);
  if (selected) {
    const r = resolvedLesson(selected, data);
    return (
      <div className="attendance-panel lesson-register">
        <div className="journal-heading">
          <div>
            <h2>{r.name}</h2>
            <p>
              {fmt(selected.date)} · {selected.start}–{selected.end} · {r.type}
            </p>
            {r.teacher && <p>{r.teacher}</p>}
          </div>
          <p>{isAdmin ? "Позначте лише відсутніх." : "Лише перегляд"}</p>
        </div>
        {selected.status === "cancelled" && (
          <div className="notice">Заняття скасовано. Журнал доступний для перегляду.</div>
        )}
        <div className="table-scroll">
          <table className="presence-table" aria-label={`Журнал заняття ${r.name}`}>
            <thead>
              <tr>
                <th>№</th>
                <th>Студент</th>
                <th>Н</th>
              </tr>
            </thead>
            <tbody>
              {students.map((s, i) => {
                const absent = absences.get(s.id)?.has(selected.id) ?? false;
                return (
                  <tr key={s.id}>
                    <td>{s.order || i + 1}</td>
                    <td>{fullName(s)}</td>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={fullName(s) + " — Н"}
                        checked={absent}
                        disabled={!isAdmin || busy || selected.status === "cancelled"}
                        onChange={() => toggle(selected, s, absent ? "present" : "absent")}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!students.length && <Empty icon={Users} title="У групі ще немає студентів" />}
      </div>
    );
  }
  return (
    <div className="attendance-panel">
      <div className="journal-heading">
        <div>
          <h2>Загальний журнал</h2>
          <p>
            Занять — {lessons.length} · Студентів — {students.length}
          </p>
        </div>
        <p>
          {!isAdmin && "Лише перегляд · "}
          <strong>Н</strong> — відсутність, порожня клітинка — присутність.
        </p>
      </div>
      <div className="table-scroll">
        <table className="attendance-table" aria-label="Журнал відвідуваності">
          <thead>
            <tr>
              <th>№</th>
              <th className="sticky-name">ПІБ студента</th>
              {lessons.map((l) => (
                <th key={l.id}>
                  <button title="Відкрити журнал пари" onClick={() => openLesson(l)}>
                    <strong>{fmt(l.date, { day: "2-digit", month: "2-digit" })}</strong>
                    <span>
                      {l.start}–{l.end}
                    </span>
                    <small>{resolvedLesson(l, data).name}</small>
                    {l.status === "cancelled" && <small>Скасовано</small>}
                  </button>
                </th>
              ))}
              <th>Усього Н</th>
            </tr>
          </thead>
          <tbody>
            {students.map((s, i) => {
              const missed = absences.get(s.id);
              const name = fullName(s);
              return (
                <tr key={s.id}>
                  <td>{s.order || i + 1}</td>
                  <td className="sticky-name">
                    {name}
                    {s.left && <small className="muted">Архів</small>}
                  </td>
                  {lessons.map((l) => {
                    const absent = missed?.has(l.id) ?? false;
                    return (
                      <td key={l.id} className={absent ? "absent" : ""}>
                        {eligible(s, l) ? (
                          <button
                            disabled={!isAdmin || busy || l.status === "cancelled"}
                            aria-label={`${name}, ${l.date} ${l.start}: ${absent ? "зняти Н" : "поставити Н"}`}
                            aria-pressed={absent}
                            onClick={() => toggle(l, s, absent ? "present" : "absent")}
                          >
                            {absent ? "Н" : ""}
                          </button>
                        ) : (
                          <span title="Не належав до групи на дату заняття">—</span>
                        )}
                      </td>
                    );
                  })}
                  <td className="total-cell">{missed?.size ?? 0}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!students.length && (
        <Empty
          icon={Users}
          title="Студентів ще не додано"
          text="Староста додає список групи в розділі «Студенти»."
        />
      )}
      {!lessons.length && students.length > 0 && (
        <Empty title="Занять за цим фільтром немає" text="Виберіть інший предмет або семестр." />
      )}
    </div>
  );
}
