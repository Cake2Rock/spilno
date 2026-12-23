"use client";
import { Check, ChevronDown, Download, ScanText } from "lucide-react";
import { Suspense, useMemo, useState } from "react";
import { fmt } from "../../shared/format.ts";
import { Button } from "../../shared/ui/primitives.tsx";
import type { DashboardModel } from "../../shell/model";
import { ScreenshotAttendance } from "../recognition/lazy-screenshot.tsx";
import { AttendanceTable } from "./attendance-table.tsx";
import { SubjectSelect, type SubjectFilter } from "../../shared/ui/subject-select";
type Props = {
  model: SubjectFilter &
    Pick<
      DashboardModel,
      | "attendanceError"
      | "changeOcrRule"
      | "data"
      | "exportSavedAttendance"
      | "from"
      | "isAdmin"
      | "journalLesson"
      | "lessons"
      | "notify"
      | "openJournal"
      | "pendingAttendance"
      | "saveAttendance"
      | "savingAttendance"
      | "screenshotLesson"
      | "selectedSemester"
      | "discardDraft"
      | "setFrom"
      | "setJournalLesson"
      | "setScreenshotLesson"
      | "setTo"
      | "stageMarks"
      | "subject"
      | "to"
    >;
};
export function AttendancePage({ model }: Props) {
  const {
    attendanceError,
    changeOcrRule,
    data,
    exportSavedAttendance,
    from,
    isAdmin,
    journalLesson,
    lessons,
    notify,
    openJournal,
    pendingAttendance,
    saveAttendance,
    savingAttendance,
    screenshotLesson,
    selectedSemester,
    discardDraft,
    setFrom,
    setJournalLesson,
    setScreenshotLesson,
    setTo,
    stageMarks,
    subject,
    to,
  } = model;
  const [toolsOpen, setToolsOpen] = useState(false);
  const visibleLessons = useMemo(
    () =>
      lessons.filter(
        (lesson) =>
          (!journalLesson || lesson.id === journalLesson) &&
          (!from || lesson.date >= from) &&
          (!to || lesson.date <= to),
      ),
    [lessons, journalLesson, from, to],
  );
  const lessonOptions = useMemo(() => {
    const subjects = new Map(data.subjects.map((subject) => [subject.id, subject.name]));
    return lessons.map((lesson) => (
      <option key={lesson.id} value={lesson.id}>
        {fmt(lesson.date)} · {lesson.start}
        {subject ? " – " + lesson.end : " · " + (subjects.get(lesson.subjectId) ?? "")}
      </option>
    ));
  }, [lessons, data.subjects, subject]);
  return (
    <>
      <div className="journal-tools" data-expanded={toolsOpen}>
        <div className="journal-filters">
          <SubjectSelect model={model} />
          <select
            aria-label="Журнал заняття"
            value={journalLesson}
            onChange={(e) => {
              setJournalLesson(e.target.value);
              setFrom("");
              setTo("");
            }}
          >
            <option value="">Загальний журнал</option>
            {lessonOptions}
          </select>
        </div>
        <button
          type="button"
          className="journal-toggle"
          aria-expanded={toolsOpen}
          aria-controls="journal-range journal-exports"
          onClick={() => setToolsOpen((open) => !open)}
        >
          Дати й Excel <ChevronDown size={16} aria-hidden />
        </button>
        <div className="journal-range" id="journal-range">
          <label>
            <span>Від</span>
            <input
              aria-label="Від"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <span aria-hidden="true">—</span>
          <label>
            <span>До</span>
            <input aria-label="До" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
        {isAdmin && (
          <div className="journal-exports" id="journal-exports">
            <a
              className="btn"
              onClick={exportSavedAttendance}
              href={
                "/api/export?" +
                new URLSearchParams({
                  ...(journalLesson ? { lesson: journalLesson } : {}),
                  ...(subject ? { subject } : {}),
                  ...(selectedSemester ? { semester: selectedSemester.id } : {}),
                  ...(from ? { from } : {}),
                  ...(to ? { to } : {}),
                })
              }
            >
              <Download size={15} />
              Excel за фільтром
            </a>
            <a className="btn" href="/api/export" onClick={exportSavedAttendance}>
              <Download size={16} />
              Усі пропуски (.xlsx)
            </a>
          </div>
        )}
        {(from || to) && (
          <p className="journal-summary">
            {from && "Від " + fmt(from)} {to && "до " + fmt(to)}
            <button
              type="button"
              onClick={() => {
                setFrom("");
                setTo("");
              }}
            >
              Скинути дати
            </button>
          </p>
        )}
        <div className="journal-import">
          <Button
            aria-describedby="journal-scan-note"
            disabled={
              !journalLesson ||
              savingAttendance ||
              data.lessons.find((l) => l.id === journalLesson)?.status === "cancelled"
            }
            onClick={() => setScreenshotLesson(journalLesson)}
          >
            <ScanText size={18} />
            Зі скрінів
          </Button>

          <span id="journal-scan-note">
            {journalLesson
              ? "Перевірте розпізнані імена перед збереженням."
              : "Для розпізнавання оберіть заняття."}
          </span>
        </div>
      </div>
      <AttendanceTable
        data={data}
        lessons={visibleLessons}
        isAdmin={isAdmin}
        busy={savingAttendance}
        selectedLesson={journalLesson}
        toggle={(l, s, status) =>
          stageMarks([
            {
              lessonId: l.id,
              studentId: s.id,
              status,
            },
          ])
        }
        openLesson={openJournal}
      />
      {!!screenshotLesson && data.lessons.some((l) => l.id === screenshotLesson) && (
        <Suspense
          fallback={
            <div className="notice" role="status">
              Завантаження перевірки скрінів…
            </div>
          }
        >
          <ScreenshotAttendance
            data={data}
            lesson={data.lessons.find((l) => l.id === screenshotLesson)!}
            onClose={() => setScreenshotLesson("")}
            onApply={(edits) => {
              stageMarks(edits);
              notify("Перенесено у чернетку. Натисніть «Зберегти» в журналі.");
            }}
            saveRule={(value) => changeOcrRule({ operation: "save", value })}
            deleteRule={(id) => changeOcrRule({ operation: "delete", id })}
          />
        </Suspense>
      )}

      {isAdmin && (
        <div className={pendingAttendance ? "attendance-savebar" : "attendance-saved"}>
          <div aria-live="polite">
            {pendingAttendance ? (
              <strong>Незбережених відміток — {pendingAttendance}</strong>
            ) : (
              "Усі зміни збережено"
            )}
            {attendanceError && (
              <p className="attendance-save-error" role="alert">
                {attendanceError}
              </p>
            )}
          </div>
          {pendingAttendance > 0 && (
            <div className="attendance-save-actions">
              <Button disabled={savingAttendance} onClick={discardDraft}>
                Скасувати зміни
              </Button>
              <Button primary disabled={savingAttendance} onClick={saveAttendance}>
                <Check size={16} />
                {savingAttendance ? "Збереження…" : "Зберегти"}
              </Button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
